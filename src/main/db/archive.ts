import type { RowDataPacket } from 'mysql2/promise'
import { ARCHIVE_TABLE_NAME } from '@shared/constants'
import type {
  ArchiveBatchDetail,
  ArchiveBatchSummary,
  ArchivedQuestionRow,
  DbConnectionConfig
} from '@shared/types'
import { withConnection } from './connection'

const CREATE_ARCHIVE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS ${ARCHIVE_TABLE_NAME} (
  archive_id INT AUTO_INCREMENT PRIMARY KEY,
  archive_batch_id VARCHAR(128) NOT NULL,
  archived_at DATETIME NOT NULL,
  source_table VARCHAR(64) NOT NULL DEFAULT 'questions',
  original_Id INT NULL,
  question_no INT,
  Stage_No INT,
  choice_one TEXT,
  choice_two TEXT,
  choice_three TEXT,
  choice_four TEXT,
  actual_answer TEXT,
  asked_flag INT,
  point INT,
  url_question TEXT,
  url_answer TEXT,
  category TEXT,
  url_picture TEXT,
  archive_note TEXT NULL,
  INDEX idx_archive_batch_id (archive_batch_id),
  INDEX idx_archived_at (archived_at)
);
`

export async function ensureArchiveTable(config: DbConnectionConfig): Promise<void> {
  await withConnection(config, async (conn) => {
    await conn.query(CREATE_ARCHIVE_TABLE_SQL)
  })
}

export async function listArchiveBatches(
  config: DbConnectionConfig
): Promise<ArchiveBatchSummary[]> {
  return withConnection(config, async (conn) => {
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT archive_batch_id, MIN(archived_at) as archived_at, COUNT(*) as rowCount,
              MAX(archive_note) as archive_note
       FROM \`${ARCHIVE_TABLE_NAME}\`
       GROUP BY archive_batch_id
       ORDER BY archived_at DESC
       LIMIT 50`
    )
    return rows.map((r) => ({
      archiveBatchId: String(r.archive_batch_id),
      archivedAt: String(r.archived_at),
      rowCount: Number(r.rowCount),
      archiveNote: r.archive_note != null ? String(r.archive_note) : null
    }))
  })
}

export async function getArchiveBatch(
  config: DbConnectionConfig,
  archiveBatchId: string
): Promise<ArchiveBatchDetail> {
  return withConnection(config, async (conn) => {
    const [summaryRows] = await conn.query<RowDataPacket[]>(
      `SELECT archive_batch_id, MIN(archived_at) as archived_at, COUNT(*) as rowCount,
              MAX(archive_note) as archive_note
       FROM \`${ARCHIVE_TABLE_NAME}\`
       WHERE archive_batch_id = ?
       GROUP BY archive_batch_id`,
      [archiveBatchId]
    )
    if (summaryRows.length === 0) {
      throw new Error(`Archive batch not found: ${archiveBatchId}`)
    }
    const summary = summaryRows[0]
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT * FROM \`${ARCHIVE_TABLE_NAME}\` WHERE archive_batch_id = ? ORDER BY Stage_No, question_no`,
      [archiveBatchId]
    )
    return {
      archiveBatchId: String(summary.archive_batch_id),
      archivedAt: String(summary.archived_at),
      rowCount: Number(summary.rowCount),
      archiveNote: summary.archive_note != null ? String(summary.archive_note) : null,
      rows: rows as unknown as ArchivedQuestionRow[]
    }
  })
}
