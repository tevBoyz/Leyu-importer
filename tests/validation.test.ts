import { describe, expect, it } from 'vitest'
import {
  buildManifestSummary,
  validateQuestionsJson,
  validateZipStructure,
  isZipSlipEntry
} from '../src/shared/validation'
import type { LegacyQuestionRow } from '../src/shared/types'
import {
  generateArchiveBatchId,
  hasPathTraversal,
  isAbsoluteMediaPath,
  resolveMediaPath
} from '../src/shared/path-utils'
import { validateImportConfirmation } from '../src/main/importer/execute'
import { rewriteMediaPaths } from '../src/main/importer/plan'
import { buildArchiveInsertSql, buildClearQuestionsSql, buildImportInsertSql } from '../src/main/db/queries'

function makeRow(overrides: Partial<LegacyQuestionRow> = {}): LegacyQuestionRow {
  return {
    Id: 1,
    question_no: 1,
    Stage_No: 1,
    choice_one: 'A',
    choice_two: 'B',
    choice_three: 'C',
    choice_four: 'D',
    actual_answer: 'A',
    asked_flag: 0,
    point: 10,
    url_question: 'music/questions/stage1_q001.mp3',
    url_answer: 'music/answers/stage1_q001_answer.mp3',
    category: 'test',
    url_picture: 'images/stage1_q001.jpg',
    ...overrides
  }
}

describe('validateZipStructure', () => {
  it('rejects missing manifest', () => {
    expect(validateZipStructure(false, true)).toContain('Zip is missing manifest.json')
  })

  it('rejects missing questions.json', () => {
    expect(validateZipStructure(true, false)).toContain('Zip is missing db/questions.json')
  })
})

describe('validateQuestionsJson', () => {
  const zipPaths = new Set([
    'music/questions/stage1_q001.mp3',
    'music/answers/stage1_q001_answer.mp3',
    'images/stage1_q001.jpg'
  ])

  it('rejects absolute paths', () => {
    const result = validateQuestionsJson(
      [makeRow({ url_question: 'C:\\evil\\file.mp3' })],
      zipPaths
    )
    expect(result.isValid).toBe(false)
    expect(result.errors.some((e) => e.includes('absolute'))).toBe(true)
  })

  it('rejects path traversal', () => {
    const result = validateQuestionsJson(
      [makeRow({ url_answer: '../secret.mp3' })],
      zipPaths
    )
    expect(result.isValid).toBe(false)
    expect(result.errors.some((e) => e.includes('traversal'))).toBe(true)
  })

  it('rejects duplicate question_no within stage', () => {
    const result = validateQuestionsJson(
      [makeRow({ question_no: 1 }), makeRow({ Id: 2, question_no: 1 })],
      zipPaths
    )
    expect(result.isValid).toBe(false)
    expect(result.errors.some((e) => e.includes('duplicate'))).toBe(true)
  })

  it('rejects missing media file', () => {
    const result = validateQuestionsJson([makeRow()], new Set())
    expect(result.isValid).toBe(false)
    expect(result.errors.some((e) => e.includes('missing in zip'))).toBe(true)
  })

  it('rejects non-zero asked_flag', () => {
    const result = validateQuestionsJson([makeRow({ asked_flag: 1 })], zipPaths)
    expect(result.isValid).toBe(false)
  })
})

describe('path utilities', () => {
  it('detects absolute Windows paths', () => {
    expect(isAbsoluteMediaPath('C:\\foo\\bar.mp3')).toBe(true)
  })

  it('detects path traversal', () => {
    expect(hasPathTraversal('music/../secret.mp3')).toBe(true)
  })

  it('rewrites relative to absolute', () => {
    const abs = resolveMediaPath('C:\\LeyuTune\\Episodes\\ep1', 'music/questions/a.mp3')
    expect(abs).toBe('C:\\LeyuTune\\Episodes\\ep1\\music\\questions\\a.mp3')
  })

  it('rejects paths outside extraction root', () => {
    expect(() =>
      resolveMediaPath('C:\\LeyuTune\\Episodes\\ep1', '../../../windows/system32/evil.mp3')
    ).toThrow()
  })

  it('generates archive batch id', () => {
    const id = generateArchiveBatchId('my-episode', new Date('2026-06-07T15:30:12'))
    expect(id).toBe('archive_2026-06-07_153012_my-episode')
  })
})

describe('rewriteMediaPaths', () => {
  it('omits Id and forces asked_flag to 0', () => {
    const rows = rewriteMediaPaths([makeRow({ asked_flag: 1 })], 'C:\\Episodes\\ep1')
    expect(rows[0]).not.toHaveProperty('Id')
    expect(rows[0].asked_flag).toBe(0)
  })
})

describe('import confirmation', () => {
  it('rejects missing confirmation', () => {
    expect(
      validateImportConfirmation({
        confirmed: false,
        userAcceptedArchiveAndClear: false,
        archiveNote: ''
      })
    ).toBe('Import not confirmed')
  })

  it('rejects false userAcceptedArchiveAndClear', () => {
    expect(
      validateImportConfirmation({
        confirmed: true,
        userAcceptedArchiveAndClear: false,
        archiveNote: ''
      })
    ).toContain('accept archive')
  })
})

describe('SQL builders', () => {
  it('archive insert uses correct columns', () => {
    const { sql } = buildArchiveInsertSql('batch_1', 'note')
    expect(sql).toContain('questions_archive')
    expect(sql).toContain('original_Id')
    expect(sql).not.toContain('TRUNCATE')
  })

  it('clear uses DELETE not TRUNCATE', () => {
    const sql = buildClearQuestionsSql()
    expect(sql).toContain('DELETE FROM')
    expect(sql).not.toContain('TRUNCATE')
    expect(sql).not.toContain('DROP')
  })

  it('import insert excludes Id', () => {
    const sql = buildImportInsertSql(1)
    expect(sql).toContain('question_no')
    expect(sql).not.toContain('`Id`')
  })
})

describe('zip slip', () => {
  it('rejects zip entries with ../', () => {
    expect(isZipSlipEntry('../outside.txt', 'C:\\target')).toBe(true)
  })
})

describe('buildManifestSummary', () => {
  it('parses episode slug', () => {
    const summary = buildManifestSummary({
      episode: { slug: 'episode-12', title: 'Ep 12' },
      totals: { questions: 50 }
    })
    expect(summary.episodeSlug).toBe('episode-12')
    expect(summary.totalQuestions).toBe(50)
  })
})
