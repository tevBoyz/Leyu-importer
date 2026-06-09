export interface IpcResult<T = void> {
  success: boolean
  data?: T
  error?: string
  details?: unknown
}

export interface Manifest {
  exportVersion?: string
  appVersion?: string
  createdAt?: string
  episode?: {
    slug?: string
    title?: string
    [key: string]: unknown
  }
  stageCounts?: Record<string, number> | number[]
  questionTypes?: string[] | Record<string, unknown>
  mediaFiles?: {
    questions?: number
    answers?: number
    images?: number
    [key: string]: unknown
  }
  legacyCompatibility?: boolean | Record<string, unknown>
  totals?: {
    questions?: number
    stages?: number
    [key: string]: unknown
  }
  [key: string]: unknown
}

export interface LegacyQuestionRow {
  Id: number
  question_no: number
  Stage_No: number
  choice_one: string
  choice_two: string
  choice_three: string
  choice_four: string
  actual_answer: string
  asked_flag: number
  point: number
  url_question: string
  url_answer: string
  category: string
  url_picture: string
}

export type ImportQuestionRow = Omit<LegacyQuestionRow, 'Id'>

export interface ManifestSummary {
  exportVersion?: string
  appVersion?: string
  createdAt?: string
  episodeSlug?: string
  episodeTitle?: string
  totalQuestions?: number
  stageCounts?: Record<string, number>
  mediaFileCount?: number
}

export interface QuestionSummary {
  totalQuestions: number
  stageBreakdown: StageCount[]
}

export interface MediaSummary {
  questionAudio: number
  answerAudio: number
  images: number
  total: number
}

export interface StageCount {
  Stage_No: number
  count: number
}

export interface PackageValidationResult {
  isValid: boolean
  errors: string[]
  warnings: string[]
  manifestSummary: ManifestSummary | null
  questionSummary: QuestionSummary | null
  mediaSummary: MediaSummary | null
  zipPath?: string
}

export interface DbConnectionConfig {
  host: string
  port: number
  user: string
  password: string
  database: string
}

export interface QuestionsTableInfo {
  exists: boolean
  rowCount: number
  columnNames: string[]
  missingColumns: string[]
}

export interface ExistingDbLoadSummary {
  totalRows: number
  stageBreakdown: StageCount[]
  sampleRows: LegacyQuestionRow[]
  warnings: string[]
}

export interface ImportPlan {
  archiveBatchId: string
  archiveNote: string
  episodeSlug: string
  extractionPath: string
  incomingQuestionCount: number
  incomingStageBreakdown: StageCount[]
  existingDbLoadSummary: ExistingDbLoadSummary
  rewrittenRowsPreview: ImportQuestionRow[]
  allImportRows: ImportQuestionRow[]
}

export interface ImportConfirmation {
  confirmed: boolean
  userAcceptedArchiveAndClear: boolean
  archiveNote: string
}

export interface ImportResult {
  archiveBatchId: string
  existingRowsArchived: number
  rowsDeleted: number
  rowsInserted: number
  extractionPath: string
  database: string
  table: string
  startedAt: string
  finishedAt: string
}

export interface ArchiveBatchSummary {
  archiveBatchId: string
  archivedAt: string
  rowCount: number
  archiveNote: string | null
}

export interface ArchiveBatchDetail extends ArchiveBatchSummary {
  rows: ArchivedQuestionRow[]
}

export interface ArchivedQuestionRow {
  archive_id: number
  archive_batch_id: string
  archived_at: string
  source_table: string
  original_Id: number | null
  question_no: number | null
  Stage_No: number | null
  choice_one: string | null
  choice_two: string | null
  choice_three: string | null
  choice_four: string | null
  actual_answer: string | null
  asked_flag: number | null
  point: number | null
  url_question: string | null
  url_answer: string | null
  category: string | null
  url_picture: string | null
  archive_note: string | null
}

export interface ExtractionPlan {
  episodeSlug: string
  episodeRoot: string
  extractionPath: string
  folderExists: boolean
  folderNotEmpty: boolean
}

export interface ExtractionResult {
  extractionPath: string
  episodeSlug: string
  filesExtracted: number
  verified: boolean
}

export interface AppInfo {
  version: string
  logDirectory: string
}

export interface StudioImporterApi {
  app: {
    getVersion: () => Promise<IpcResult<AppInfo>>
    ping: () => Promise<IpcResult<{ message: string }>>
    getLogDirectory: () => Promise<IpcResult<{ path: string }>>
    openLogsFolder: () => Promise<IpcResult<void>>
  }
  zip: {
    selectPackage: () => Promise<IpcResult<{ zipPath: string }>>
    inspectPackage: (zipPath: string) => Promise<IpcResult<PackageValidationResult>>
  }
  filesystem: {
    chooseEpisodeRoot: () => Promise<IpcResult<{ episodeRoot: string }>>
  }
  importer: {
    prepareExtraction: (
      zipPath: string,
      preferredRoot: string,
      allowOverwrite: boolean
    ) => Promise<IpcResult<ExtractionResult>>
    buildImportPlan: (params: {
      extractionPath: string
      zipPath: string
      archiveNote: string
      dbConfig: DbConnectionConfig
    }) => Promise<IpcResult<ImportPlan>>
    getExtractionPlan: (
      zipPath: string,
      preferredRoot: string
    ) => Promise<IpcResult<ExtractionPlan>>
    executeImport: (
      config: DbConnectionConfig,
      importPlan: ImportPlan,
      confirmation: ImportConfirmation
    ) => Promise<IpcResult<ImportResult>>
  }
  db: {
    getDefaultConfig: () => Promise<IpcResult<DbConnectionConfig>>
    testConnection: (config: DbConnectionConfig) => Promise<IpcResult<{ message: string }>>
    getQuestionsTableInfo: (config: DbConnectionConfig) => Promise<IpcResult<QuestionsTableInfo>>
    getExistingLoadSummary: (config: DbConnectionConfig) => Promise<IpcResult<ExistingDbLoadSummary>>
    ensureArchiveTable: (config: DbConnectionConfig) => Promise<IpcResult<{ message: string }>>
    listArchiveBatches: (config: DbConnectionConfig) => Promise<IpcResult<ArchiveBatchSummary[]>>
    getArchiveBatch: (
      config: DbConnectionConfig,
      archiveBatchId: string
    ) => Promise<IpcResult<ArchiveBatchDetail>>
    exportArchiveBatchJson: (
      config: DbConnectionConfig,
      archiveBatchId: string
    ) => Promise<IpcResult<{ json: string; suggestedFilename: string }>>
  }
}

declare global {
  interface Window {
    studioImporterApi: StudioImporterApi
  }
}

export {}
