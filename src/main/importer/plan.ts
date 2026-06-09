import fs from 'fs'
import path from 'path'
import type {
  DbConnectionConfig,
  ExistingDbLoadSummary,
  ImportPlan,
  ImportQuestionRow,
  LegacyQuestionRow,
  Manifest
} from '@shared/types'
import { generateArchiveBatchId, resolveMediaPath } from '@shared/path-utils'
import { buildStageBreakdown } from '@shared/validation'
import { getExistingLoadSummary } from '../db/queries'

export function rewriteMediaPaths(
  rows: LegacyQuestionRow[],
  extractionPath: string
): ImportQuestionRow[] {
  return rows.map((row) => {
    const { Id: _id, asked_flag: _flag, ...rest } = row
    const rewritten: ImportQuestionRow = {
      ...rest,
      asked_flag: 0,
      url_question: row.url_question
        ? resolveMediaPath(extractionPath, row.url_question)
        : row.url_question,
      url_answer: row.url_answer
        ? resolveMediaPath(extractionPath, row.url_answer)
        : row.url_answer,
      url_picture: row.url_picture
        ? resolveMediaPath(extractionPath, row.url_picture)
        : row.url_picture
    }
    return rewritten
  })
}

export function validateRewrittenRows(
  rows: ImportQuestionRow[],
  extractionPath: string
): string[] {
  const errors: string[] = []
  const rootResolved = path.resolve(extractionPath)

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    for (const field of ['url_question', 'url_answer', 'url_picture'] as const) {
      const value = row[field]
      if (!value || !value.trim()) continue
      const resolved = path.resolve(value)
      if (!resolved.startsWith(rootResolved)) {
        errors.push(`Row ${i + 1}: ${field} escapes extraction folder`)
      }
      if (!fs.existsSync(resolved)) {
        errors.push(`Row ${i + 1}: ${field} file missing on disk (${value})`)
      }
    }
  }
  return errors
}

export async function buildImportPlan(params: {
  extractionPath: string
  manifest: Manifest
  questions: LegacyQuestionRow[]
  episodeSlug: string
  archiveNote: string
  dbConfig: DbConnectionConfig
}): Promise<ImportPlan> {
  const { extractionPath, manifest, questions, episodeSlug, archiveNote, dbConfig } = params

  const slug =
    episodeSlug ||
    manifest.episode?.slug ||
    path.basename(extractionPath)

  const archiveBatchId = generateArchiveBatchId(slug)
  const allImportRows = rewriteMediaPaths(questions, extractionPath)
  const rewriteErrors = validateRewrittenRows(allImportRows, extractionPath)
  if (rewriteErrors.length > 0) {
    throw new Error(rewriteErrors.join('; '))
  }

  const existingDbLoadSummary: ExistingDbLoadSummary = await getExistingLoadSummary(dbConfig)

  return {
    archiveBatchId,
    archiveNote,
    episodeSlug: slug,
    extractionPath,
    incomingQuestionCount: allImportRows.length,
    incomingStageBreakdown: buildStageBreakdown(allImportRows),
    existingDbLoadSummary,
    rewrittenRowsPreview: allImportRows.slice(0, 10),
    allImportRows
  }
}
