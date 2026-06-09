import fs from 'fs'
import path from 'path'
import { app, dialog, ipcMain, shell } from 'electron'
import { ipcError, ipcSuccess } from '@shared/ipc-result'
import type {
  DbConnectionConfig,
  ImportConfirmation,
  ImportPlan
} from '@shared/types'
import { getArchiveBatch, ensureArchiveTable, listArchiveBatches } from '../db/archive'
import { testDbConnection } from '../db/connection'
import { getExistingLoadSummary, getQuestionsTableInfo } from '../db/queries'
import { getDefaultDbConfig, getDefaultEpisodeRoot, loadEnv } from '../env'
import { executeImport } from '../importer/execute'
import { buildExtractionPlan } from '../importer/extraction-plan'
import { buildImportPlan } from '../importer/plan'
import { logger } from '../logging/logger'
import { safeExtractZip, verifyExtractedPackage } from '../zip/extract'
import { inspectZipPackage } from '../zip/inspect'

export function registerIpcHandlers(): void {
  loadEnv()
  logger.info('App IPC handlers registering')

  ipcMain.handle('app:getVersion', async () => {
    return ipcSuccess({
      version: app.getVersion(),
      logDirectory: logger.getLogDirectory()
    })
  })

  ipcMain.handle('app:ping', async () => {
    return ipcSuccess({ message: 'pong' })
  })

  ipcMain.handle('app:getLogDirectory', async () => {
    return ipcSuccess({ path: logger.getLogDirectory() })
  })

  ipcMain.handle('app:openLogsFolder', async () => {
    try {
      const dir = logger.getLogDirectory()
      await shell.openPath(dir)
      return ipcSuccess(undefined)
    } catch (err) {
      return ipcError('Failed to open logs folder', err)
    }
  })

  ipcMain.handle('zip:selectPackage', async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Select Producer Episode Zip',
        properties: ['openFile'],
        filters: [{ name: 'Zip Archives', extensions: ['zip'] }]
      })
      if (result.canceled || result.filePaths.length === 0) {
        return ipcError('No zip file selected')
      }
      const zipPath = result.filePaths[0]
      logger.info('Zip selected', { zipPath })
      return ipcSuccess({ zipPath })
    } catch (err) {
      logger.error('Zip selection failed', err)
      return ipcError(err instanceof Error ? err.message : 'Failed to select zip')
    }
  })

  ipcMain.handle('zip:inspectPackage', async (_event, zipPath: string) => {
    try {
      if (!zipPath || !fs.existsSync(zipPath)) {
        return ipcError('Zip file does not exist')
      }
      const inspection = inspectZipPackage(zipPath)
      logger.info('Package inspected', {
        zipPath,
        isValid: inspection.validation.isValid,
        errors: inspection.validation.errors.length
      })
      return ipcSuccess(inspection.validation)
    } catch (err) {
      logger.error('Package inspection failed', err)
      return ipcError(err instanceof Error ? err.message : 'Inspection failed')
    }
  })

  ipcMain.handle('filesystem:chooseEpisodeRoot', async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: 'Choose Episode Root Folder',
        properties: ['openDirectory', 'createDirectory']
      })
      if (result.canceled || result.filePaths.length === 0) {
        return ipcError('No folder selected')
      }
      return ipcSuccess({ episodeRoot: result.filePaths[0] })
    } catch (err) {
      return ipcError(err instanceof Error ? err.message : 'Failed to choose folder')
    }
  })

  ipcMain.handle(
    'importer:getExtractionPlan',
    async (_event, zipPath: string, preferredRoot: string) => {
      try {
        const inspection = inspectZipPackage(zipPath)
        const plan = buildExtractionPlan(
          zipPath,
          preferredRoot || getDefaultEpisodeRoot(),
          inspection.manifest
        )
        return ipcSuccess(plan)
      } catch (err) {
        return ipcError(err instanceof Error ? err.message : 'Failed to build extraction plan')
      }
    }
  )

  ipcMain.handle(
    'importer:prepareExtraction',
    async (
      _event,
      zipPath: string,
      preferredRoot: string,
      allowOverwrite: boolean
    ) => {
      try {
        const inspection = inspectZipPackage(zipPath)
        if (!inspection.validation.isValid) {
          return ipcError('Package validation failed', inspection.validation.errors)
        }

        const plan = buildExtractionPlan(
          zipPath,
          preferredRoot || getDefaultEpisodeRoot(),
          inspection.manifest
        )

        logger.info('Extraction starting', { extractionPath: plan.extractionPath })
        const result = safeExtractZip(zipPath, plan.extractionPath, allowOverwrite)
        verifyExtractedPackage(plan.extractionPath, inspection.questions)
        result.verified = true
        logger.info('Extraction complete', result)
        return ipcSuccess(result)
      } catch (err) {
        logger.error('Extraction failed', err)
        return ipcError(err instanceof Error ? err.message : 'Extraction failed')
      }
    }
  )

  ipcMain.handle(
    'importer:buildImportPlan',
    async (
      _event,
      params: {
        extractionPath: string
        zipPath: string
        archiveNote: string
        dbConfig: DbConnectionConfig
      }
    ) => {
      try {
        const inspection = inspectZipPackage(params.zipPath)
        if (!inspection.validation.isValid) {
          return ipcError('Package validation failed')
        }

        const extractionPlan = buildExtractionPlan(
          params.zipPath,
          path.dirname(params.extractionPath),
          inspection.manifest
        )

        const plan = await buildImportPlan({
          extractionPath: params.extractionPath,
          manifest: inspection.manifest,
          questions: inspection.questions,
          episodeSlug: extractionPlan.episodeSlug,
          archiveNote: params.archiveNote,
          dbConfig: params.dbConfig
        })

        logger.info('Import plan built', {
          archiveBatchId: plan.archiveBatchId,
          incomingQuestionCount: plan.incomingQuestionCount
        })
        return ipcSuccess(plan)
      } catch (err) {
        logger.error('Import plan failed', err)
        return ipcError(err instanceof Error ? err.message : 'Failed to build import plan')
      }
    }
  )

  ipcMain.handle(
    'importer:executeImport',
    async (
      _event,
      config: DbConnectionConfig,
      importPlan: ImportPlan,
      confirmation: ImportConfirmation
    ) => {
      try {
        logger.info('Import starting', { archiveBatchId: importPlan.archiveBatchId })
        const result = await executeImport(config, importPlan, confirmation)
        logger.info('Import succeeded', result)
        return ipcSuccess(result)
      } catch (err) {
        logger.error('Import failed — rolled back if transaction was open', err)
        return ipcError(err instanceof Error ? err.message : 'Import failed')
      }
    }
  )

  ipcMain.handle('db:getDefaultConfig', async () => {
    return ipcSuccess(getDefaultDbConfig())
  })

  ipcMain.handle('db:testConnection', async (_event, config: DbConnectionConfig) => {
    try {
      await testDbConnection(config)
      logger.info('DB connection test succeeded', {
        host: config.host,
        database: config.database
      })
      return ipcSuccess({ message: 'Connection successful' })
    } catch (err) {
      logger.error('DB connection test failed', {
        host: config.host,
        database: config.database,
        error: err instanceof Error ? err.message : err
      })
      return ipcError(err instanceof Error ? err.message : 'Connection failed')
    }
  })

  ipcMain.handle('db:getQuestionsTableInfo', async (_event, config: DbConnectionConfig) => {
    try {
      const info = await getQuestionsTableInfo(config)
      return ipcSuccess(info)
    } catch (err) {
      return ipcError(err instanceof Error ? err.message : 'Failed to get table info')
    }
  })

  ipcMain.handle('db:getExistingLoadSummary', async (_event, config: DbConnectionConfig) => {
    try {
      const summary = await getExistingLoadSummary(config)
      logger.info('Existing DB load summary', { totalRows: summary.totalRows })
      return ipcSuccess(summary)
    } catch (err) {
      return ipcError(err instanceof Error ? err.message : 'Failed to load DB summary')
    }
  })

  ipcMain.handle('db:ensureArchiveTable', async (_event, config: DbConnectionConfig) => {
    try {
      await ensureArchiveTable(config)
      logger.info('Archive table ensured')
      return ipcSuccess({ message: 'Archive table ready' })
    } catch (err) {
      return ipcError(err instanceof Error ? err.message : 'Failed to ensure archive table')
    }
  })

  ipcMain.handle('db:listArchiveBatches', async (_event, config: DbConnectionConfig) => {
    try {
      const batches = await listArchiveBatches(config)
      return ipcSuccess(batches)
    } catch (err) {
      return ipcError(err instanceof Error ? err.message : 'Failed to list archives')
    }
  })

  ipcMain.handle(
    'db:getArchiveBatch',
    async (_event, config: DbConnectionConfig, archiveBatchId: string) => {
      try {
        const batch = await getArchiveBatch(config, archiveBatchId)
        return ipcSuccess(batch)
      } catch (err) {
        return ipcError(err instanceof Error ? err.message : 'Failed to get archive batch')
      }
    }
  )

  ipcMain.handle(
    'db:exportArchiveBatchJson',
    async (_event, config: DbConnectionConfig, archiveBatchId: string) => {
      try {
        const batch = await getArchiveBatch(config, archiveBatchId)
        const json = JSON.stringify(batch, null, 2)
        return ipcSuccess({
          json,
          suggestedFilename: `${archiveBatchId}.json`
        })
      } catch (err) {
        return ipcError(err instanceof Error ? err.message : 'Failed to export archive')
      }
    }
  )
}
