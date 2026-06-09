import fs from 'fs'
import type { PoolConnection } from 'mysql2/promise'
import { QUESTIONS_TABLE_NAME } from '@shared/constants'
import type {
  DbConnectionConfig,
  ImportConfirmation,
  ImportPlan,
  ImportResult
} from '@shared/types'
import { ensureArchiveTable } from '../db/archive'
import { createPool } from '../db/connection'
import { getQuestionsTableInfo } from '../db/queries'
import {
  buildArchiveInsertSql,
  buildClearQuestionsSql,
  buildImportInsertSql,
  countQuestions,
  flattenImportRow
} from '../db/queries'

const BATCH_SIZE = 50

export function validateImportConfirmation(confirmation: ImportConfirmation): string | null {
  if (!confirmation.confirmed) return 'Import not confirmed'
  if (!confirmation.userAcceptedArchiveAndClear) {
    return 'User must accept archive and clear before import'
  }
  return null
}

export async function executeImport(
  config: DbConnectionConfig,
  importPlan: ImportPlan,
  confirmation: ImportConfirmation
): Promise<ImportResult> {
  const confirmError = validateImportConfirmation(confirmation)
  if (confirmError) {
    throw new Error(confirmError)
  }

  const tableInfo = await getQuestionsTableInfo(config)
  if (!tableInfo.exists) {
    throw new Error(`Table ${QUESTIONS_TABLE_NAME} does not exist`)
  }
  if (tableInfo.missingColumns.length > 0) {
    throw new Error(`Missing required columns: ${tableInfo.missingColumns.join(', ')}`)
  }

  await ensureArchiveTable(config)

  for (const row of importPlan.allImportRows) {
    for (const field of ['url_question', 'url_answer', 'url_picture'] as const) {
      const value = row[field]
      if (value && !fs.existsSync(value)) {
        throw new Error(`Media file missing before import: ${value}`)
      }
    }
  }

  const startedAt = new Date().toISOString()
  const pool = createPool(config)
  const conn = await pool.getConnection()

  try {
    await conn.beginTransaction()

    const existingCount = await countQuestions(conn)

    const archiveNote = confirmation.archiveNote || importPlan.archiveNote
    const { sql: archiveSql, params: archiveParams } = buildArchiveInsertSql(
      importPlan.archiveBatchId,
      archiveNote
    )
    const [archiveResult] = await conn.query(archiveSql, archiveParams)
    const existingRowsArchived =
      (archiveResult as { affectedRows?: number }).affectedRows ?? existingCount

    await conn.query(buildClearQuestionsSql())

    const rows = importPlan.allImportRows
    let rowsInserted = 0
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = rows.slice(i, i + BATCH_SIZE)
      const sql = buildImportInsertSql(batch.length)
      const params = batch.flatMap((row) => flattenImportRow(row))
      const [insertResult] = await conn.query(sql, params)
      rowsInserted += (insertResult as { affectedRows?: number }).affectedRows ?? batch.length
    }

    await conn.commit()

    const finishedAt = new Date().toISOString()
    return {
      archiveBatchId: importPlan.archiveBatchId,
      existingRowsArchived,
      rowsDeleted: existingCount,
      rowsInserted,
      extractionPath: importPlan.extractionPath,
      database: config.database,
      table: QUESTIONS_TABLE_NAME,
      startedAt,
      finishedAt
    }
  } catch (err) {
    await rollbackSafe(conn)
    throw err
  } finally {
    conn.release()
    await pool.end()
  }
}

async function rollbackSafe(conn: PoolConnection): Promise<void> {
  try {
    await conn.rollback()
  } catch {
    // connection may already be broken
  }
}
