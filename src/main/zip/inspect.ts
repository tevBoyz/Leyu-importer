import AdmZip from 'adm-zip'
import type { LegacyQuestionRow, Manifest, PackageValidationResult } from '@shared/types'
import { normalizeZipEntryPath } from '@shared/path-utils'
import {
  buildManifestSummary,
  validateQuestionsJson,
  validateZipStructure
} from '@shared/validation'

export interface ZipInspectionData {
  manifest: Manifest
  questions: LegacyQuestionRow[]
  validation: PackageValidationResult
}

export function getZipEntryPaths(zip: AdmZip): Set<string> {
  const paths = new Set<string>()
  for (const entry of zip.getEntries()) {
    if (!entry.isDirectory) {
      paths.add(normalizeZipEntryPath(entry.entryName))
    }
  }
  return paths
}

export function inspectZipPackage(zipPath: string): ZipInspectionData {
  const zip = new AdmZip(zipPath)
  const entryPaths = getZipEntryPaths(zip)

  const hasManifest = entryPaths.has('manifest.json')
  const hasQuestionsJson = entryPaths.has('db/questions.json')

  const structureErrors = validateZipStructure(hasManifest, hasQuestionsJson)
  if (structureErrors.length > 0) {
    return {
      manifest: {},
      questions: [],
      validation: {
        isValid: false,
        errors: structureErrors,
        warnings: [],
        manifestSummary: null,
        questionSummary: null,
        mediaSummary: null,
        zipPath
      }
    }
  }

  let manifest: Manifest = {}
  try {
    const manifestEntry = zip.getEntry('manifest.json')
    if (!manifestEntry) throw new Error('manifest.json not found')
    manifest = JSON.parse(manifestEntry.getData().toString('utf8')) as Manifest
  } catch (err) {
    return {
      manifest: {},
      questions: [],
      validation: {
        isValid: false,
        errors: [`Failed to parse manifest.json: ${err instanceof Error ? err.message : String(err)}`],
        warnings: [],
        manifestSummary: null,
        questionSummary: null,
        mediaSummary: null,
        zipPath
      }
    }
  }

  let questions: LegacyQuestionRow[] = []
  try {
    const questionsEntry = zip.getEntry('db/questions.json')
    if (!questionsEntry) throw new Error('db/questions.json not found')
    questions = JSON.parse(questionsEntry.getData().toString('utf8')) as LegacyQuestionRow[]
  } catch (err) {
    return {
      manifest,
      questions: [],
      validation: {
        isValid: false,
        errors: [`Failed to parse db/questions.json: ${err instanceof Error ? err.message : String(err)}`],
        warnings: [],
        manifestSummary: buildManifestSummary(manifest),
        questionSummary: null,
        mediaSummary: null,
        zipPath
      }
    }
  }

  const validation = validateQuestionsJson(questions, entryPaths)
  validation.manifestSummary = buildManifestSummary(manifest)
  validation.zipPath = zipPath

  return { manifest, questions, validation }
}
