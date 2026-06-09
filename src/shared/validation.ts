import path from 'path'
import {
  MEDIA_PATH_FIELDS,
  REQUIRED_LEGACY_COLUMNS,
  SUPPORTED_AUDIO_EXTENSIONS,
  SUPPORTED_IMAGE_EXTENSIONS
} from './constants'
import { hasPathTraversal, isAbsoluteMediaPath, normalizeZipEntryPath } from './path-utils'
import type {
  LegacyQuestionRow,
  Manifest,
  ManifestSummary,
  MediaSummary,
  PackageValidationResult,
  QuestionSummary,
  StageCount
} from './types'

export function buildStageBreakdown(rows: Pick<LegacyQuestionRow, 'Stage_No'>[]): StageCount[] {
  const counts = new Map<number, number>()
  for (const row of rows) {
    const stage = Number(row.Stage_No)
    counts.set(stage, (counts.get(stage) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([Stage_No, count]) => ({ Stage_No, count }))
    .sort((a, b) => a.Stage_No - b.Stage_No)
}

export function buildManifestSummary(manifest: Manifest): ManifestSummary {
  const stageCounts: Record<string, number> = {}
  if (Array.isArray(manifest.stageCounts)) {
    manifest.stageCounts.forEach((count, i) => {
      stageCounts[String(i + 1)] = Number(count)
    })
  } else if (manifest.stageCounts && typeof manifest.stageCounts === 'object') {
    for (const [k, v] of Object.entries(manifest.stageCounts)) {
      stageCounts[k] = Number(v)
    }
  }

  const mediaFileCount =
    (manifest.mediaFiles?.questions ?? 0) +
    (manifest.mediaFiles?.answers ?? 0) +
    (manifest.mediaFiles?.images ?? 0)

  return {
    exportVersion: manifest.exportVersion,
    appVersion: manifest.appVersion,
    createdAt: manifest.createdAt,
    episodeSlug: manifest.episode?.slug,
    episodeTitle: manifest.episode?.title,
    totalQuestions: manifest.totals?.questions,
    stageCounts,
    mediaFileCount: mediaFileCount || undefined
  }
}

export function validateRelativeMediaPath(
  fieldName: string,
  value: unknown,
  rowIndex: number
): string[] {
  const errors: string[] = []
  if (typeof value !== 'string' || !value.trim()) {
    errors.push(`Row ${rowIndex + 1}: ${fieldName} must be a non-empty string`)
    return errors
  }
  if (isAbsoluteMediaPath(value)) {
    errors.push(`Row ${rowIndex + 1}: ${fieldName} must be relative, not absolute (${value})`)
  }
  if (hasPathTraversal(value)) {
    errors.push(`Row ${rowIndex + 1}: ${fieldName} contains path traversal (${value})`)
  }
  return errors
}

export function validateQuestionsJson(
  questions: unknown,
  zipEntryPaths: Set<string>
): PackageValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  if (!Array.isArray(questions)) {
    return {
      isValid: false,
      errors: ['db/questions.json must be a JSON array'],
      warnings: [],
      manifestSummary: null,
      questionSummary: null,
      mediaSummary: null
    }
  }

  if (questions.length === 0) {
    errors.push('db/questions.json must contain at least one question')
  }

  const stageQuestionKeys = new Set<string>()
  let questionAudio = 0
  let answerAudio = 0
  let images = 0

  const typedRows: LegacyQuestionRow[] = []

  questions.forEach((raw, index) => {
    if (!raw || typeof raw !== 'object') {
      errors.push(`Row ${index + 1}: must be an object`)
      return
    }

    const row = raw as Record<string, unknown>

    for (const col of REQUIRED_LEGACY_COLUMNS) {
      if (!(col in row)) {
        errors.push(`Row ${index + 1}: missing required column "${col}"`)
      }
    }

    const stageNo = Number(row.Stage_No)
    const questionNo = Number(row.question_no)
    if (!Number.isNaN(stageNo) && !Number.isNaN(questionNo)) {
      const key = `${stageNo}:${questionNo}`
      if (stageQuestionKeys.has(key)) {
        errors.push(
          `Row ${index + 1}: duplicate question_no ${questionNo} in Stage_No ${stageNo}`
        )
      }
      stageQuestionKeys.add(key)
    }

    const askedFlag = Number(row.asked_flag)
    if (!Number.isNaN(askedFlag) && askedFlag !== 0) {
      errors.push(`Row ${index + 1}: asked_flag must be 0 for import (found ${askedFlag})`)
    }

    for (const field of MEDIA_PATH_FIELDS) {
      errors.push(...validateRelativeMediaPath(field, row[field], index))

      const mediaPath = typeof row[field] === 'string' ? row[field].trim() : ''
      if (mediaPath) {
        const normalized = normalizeZipEntryPath(mediaPath)
        if (!zipEntryPaths.has(normalized)) {
          errors.push(`Row ${index + 1}: referenced media file missing in zip: ${mediaPath}`)
        } else {
          const ext = mediaPath.slice(mediaPath.lastIndexOf('.')).toLowerCase()
          if (field === 'url_question' && SUPPORTED_AUDIO_EXTENSIONS.includes(ext as never)) {
            questionAudio++
          } else if (field === 'url_answer' && SUPPORTED_AUDIO_EXTENSIONS.includes(ext as never)) {
            answerAudio++
          } else if (field === 'url_picture' && SUPPORTED_IMAGE_EXTENSIONS.includes(ext as never)) {
            images++
          }
        }
      }
    }

    typedRows.push(row as unknown as LegacyQuestionRow)
  })

  const questionSummary: QuestionSummary = {
    totalQuestions: typedRows.length,
    stageBreakdown: buildStageBreakdown(typedRows)
  }

  const mediaSummary: MediaSummary = {
    questionAudio,
    answerAudio,
    images,
    total: questionAudio + answerAudio + images
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    manifestSummary: null,
    questionSummary,
    mediaSummary
  }
}

export function validateZipStructure(
  hasManifest: boolean,
  hasQuestionsJson: boolean
): string[] {
  const errors: string[] = []
  if (!hasManifest) errors.push('Zip is missing manifest.json')
  if (!hasQuestionsJson) errors.push('Zip is missing db/questions.json')
  return errors
}

export function isZipSlipEntry(entryName: string, targetDir: string): boolean {
  const normalized = normalizeZipEntryPath(entryName)
  if (!normalized || normalized.endsWith('/')) return false
  const resolved = path.resolve(targetDir, ...normalized.split('/'))
  const rootResolved = path.resolve(targetDir)
  return !resolved.startsWith(rootResolved)
}
