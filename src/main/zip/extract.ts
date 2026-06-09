import fs from 'fs'
import path from 'path'
import AdmZip from 'adm-zip'
import { isZipSlipEntry } from '@shared/validation'
import { normalizeZipEntryPath } from '@shared/path-utils'
import type { ExtractionResult, LegacyQuestionRow } from '@shared/types'

export function isFolderNotEmpty(dirPath: string): boolean {
  if (!fs.existsSync(dirPath)) return false
  const entries = fs.readdirSync(dirPath)
  return entries.length > 0
}

export function safeExtractZip(
  zipPath: string,
  targetDir: string,
  allowOverwrite: boolean
): ExtractionResult {
  if (fs.existsSync(targetDir) && isFolderNotEmpty(targetDir) && !allowOverwrite) {
    throw new Error(
      'Target folder exists and is not empty. Confirm overwrite before extracting.'
    )
  }

  fs.mkdirSync(targetDir, { recursive: true })

  const zip = new AdmZip(zipPath)
  let filesExtracted = 0

  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue

    const entryName = entry.entryName
    if (isZipSlipEntry(entryName, targetDir)) {
      throw new Error(`Zip slip detected: ${entryName}`)
    }

    const normalized = normalizeZipEntryPath(entryName)
    if (normalized.startsWith('/') || path.isAbsolute(normalized)) {
      throw new Error(`Absolute zip entry name rejected: ${entryName}`)
    }

    const destPath = path.join(targetDir, ...normalized.split('/'))
    fs.mkdirSync(path.dirname(destPath), { recursive: true })
    fs.writeFileSync(destPath, entry.getData())
    filesExtracted++
  }

  return {
    extractionPath: targetDir,
    episodeSlug: path.basename(targetDir),
    filesExtracted,
    verified: false
  }
}

export function verifyExtractedPackage(
  extractionPath: string,
  questions: LegacyQuestionRow[]
): void {
  const manifestPath = path.join(extractionPath, 'manifest.json')
  const questionsPath = path.join(extractionPath, 'db', 'questions.json')

  if (!fs.existsSync(manifestPath)) {
    throw new Error('manifest.json missing after extraction')
  }
  if (!fs.existsSync(questionsPath)) {
    throw new Error('db/questions.json missing after extraction')
  }

  for (const row of questions) {
    for (const field of ['url_question', 'url_answer', 'url_picture'] as const) {
      const rel = row[field]
      if (rel && rel.trim()) {
        const abs = path.join(extractionPath, ...rel.replace(/\\/g, '/').split('/'))
        if (!fs.existsSync(abs)) {
          throw new Error(`Referenced media file missing on disk: ${rel}`)
        }
      }
    }
  }
}
