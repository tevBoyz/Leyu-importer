import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import { QUESTIONS_TABLE_NAME, REQUIRED_LEGACY_COLUMNS } from '@shared/constants'
import type {
  DbConnectionConfig,
  ExistingDbLoadSummary,
  LegacyQuestionRow,
  QuestionsTableInfo
} from '@shared/types'
import { withConnection } from './connection'

export async function getQuestionsTableInfo(config: DbConnectionConfig): Promise<QuestionsTableInfo> {
  return withConnection(config, async (conn) => {
    const [tables] = await conn.query<RowDataPacket[]>(
      `SHOW TABLES LIKE ?`,
      [QUESTIONS_TABLE_NAME]
    )
    const exists = tables.length > 0
    if (!exists) {
      return { exists: false, rowCount: 0, columnNames: [], missingColumns: [...REQUIRED_LEGACY_COLUMNS] }
    }

    const [columns] = await conn.query<RowDataPacket[]>(`SHOW COLUMNS FROM \`${QUESTIONS_TABLE_NAME}\``)
    const columnNames = columns.map((c) => String(c.Field))
    const missingColumns = REQUIRED_LEGACY_COLUMNS.filter((c) => !columnNames.includes(c))

    const [countRows] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) as cnt FROM \`${QUESTIONS_TABLE_NAME}\``
    )
    const rowCount = Number(countRows[0]?.cnt ?? 0)

    return { exists: true, rowCount, columnNames, missingColumns }
  })
}

export async function getExistingLoadSummary(
  config: DbConnectionConfig
): Promise<ExistingDbLoadSummary> {
  return withConnection(config, async (conn) => {
    const [countRows] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) as cnt FROM \`${QUESTIONS_TABLE_NAME}\``
    )
    const totalRows = Number(countRows[0]?.cnt ?? 0)

    const [stageRows] = await conn.query<RowDataPacket[]>(
      `SELECT Stage_No, COUNT(*) as count FROM \`${QUESTIONS_TABLE_NAME}\` GROUP BY Stage_No ORDER BY Stage_No`
    )
    const stageBreakdown = stageRows.map((r) => ({
      Stage_No: Number(r.Stage_No),
      count: Number(r.count)
    }))

    const [sampleRows] = await conn.query<RowDataPacket[]>(
      `SELECT * FROM \`${QUESTIONS_TABLE_NAME}\` ORDER BY Stage_No, question_no LIMIT 10`
    )

    const warnings: string[] = []

    const [dupRows] = await conn.query<RowDataPacket[]>(
      `SELECT Stage_No, question_no, COUNT(*) as cnt
       FROM \`${QUESTIONS_TABLE_NAME}\`
       GROUP BY Stage_No, question_no
       HAVING cnt > 1`
    )
    if (dupRows.length > 0) {
      warnings.push(`Found ${dupRows.length} duplicate question_no within Stage_No combinations`)
    }

    const [badFlags] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) as cnt FROM \`${QUESTIONS_TABLE_NAME}\` WHERE asked_flag NOT IN (0, 1)`
    )
    const badFlagCount = Number(badFlags[0]?.cnt ?? 0)
    if (badFlagCount > 0) {
      warnings.push(`Found ${badFlagCount} rows with asked_flag not equal to 0 or 1`)
    }

    const [nullChecks] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) as cnt FROM \`${QUESTIONS_TABLE_NAME}\`
       WHERE question_no IS NULL OR Stage_No IS NULL OR actual_answer IS NULL`
    )
    const nullCount = Number(nullChecks[0]?.cnt ?? 0)
    if (nullCount > 0) {
      warnings.push(`Found ${nullCount} rows with NULL question_no, Stage_No, or actual_answer`)
    }

    return {
      totalRows,
      stageBreakdown,
      sampleRows: sampleRows as unknown as LegacyQuestionRow[],
      warnings
    }
  })
}

export function buildArchiveInsertSql(
  archiveBatchId: string,
  archiveNote: string
): { sql: string; params: unknown[] } {
  const sql = `
    INSERT INTO questions_archive (
      archive_batch_id, archived_at, source_table, original_Id,
      question_no, Stage_No, choice_one, choice_two, choice_three, choice_four,
      actual_answer, asked_flag, point, url_question, url_answer, category, url_picture, archive_note
    )
    SELECT ?, NOW(), 'questions', Id,
      question_no, Stage_No, choice_one, choice_two, choice_three, choice_four,
      actual_answer, asked_flag, point, url_question, url_answer, category, url_picture, ?
    FROM \`${QUESTIONS_TABLE_NAME}\`
  `
  return { sql, params: [archiveBatchId, archiveNote] }
}

export function buildClearQuestionsSql(): string {
  return `DELETE FROM \`${QUESTIONS_TABLE_NAME}\``
}

export function buildImportInsertSql(rowCount: number): string {
  const placeholders = Array(rowCount)
    .fill(
      '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .join(', ')
  return `
    INSERT INTO \`${QUESTIONS_TABLE_NAME}\` (
      question_no, Stage_No, choice_one, choice_two, choice_three, choice_four,
      actual_answer, asked_flag, point, url_question, url_answer, category, url_picture
    ) VALUES ${placeholders}
  `
}

export function flattenImportRow(row: Omit<LegacyQuestionRow, 'Id'>): unknown[] {
  return [
    row.question_no,
    row.Stage_No,
    row.choice_one,
    row.choice_two,
    row.choice_three,
    row.choice_four,
    row.actual_answer,
    0,
    row.point,
    row.url_question,
    row.url_answer,
    row.category,
    row.url_picture
  ]
}

export async function countQuestions(conn: PoolConnection): Promise<number> {
  const [rows] = await conn.query<RowDataPacket[]>(
    `SELECT COUNT(*) as cnt FROM \`${QUESTIONS_TABLE_NAME}\``
  )
  return Number(rows[0]?.cnt ?? 0)
}
