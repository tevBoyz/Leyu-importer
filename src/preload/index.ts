import { contextBridge, ipcRenderer } from 'electron'
import type { StudioImporterApi } from '@shared/types'

const api: StudioImporterApi = {
  app: {
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
    ping: () => ipcRenderer.invoke('app:ping'),
    getLogDirectory: () => ipcRenderer.invoke('app:getLogDirectory'),
    openLogsFolder: () => ipcRenderer.invoke('app:openLogsFolder')
  },
  zip: {
    selectPackage: () => ipcRenderer.invoke('zip:selectPackage'),
    inspectPackage: (zipPath) => ipcRenderer.invoke('zip:inspectPackage', zipPath)
  },
  filesystem: {
    chooseEpisodeRoot: () => ipcRenderer.invoke('filesystem:chooseEpisodeRoot')
  },
  importer: {
    getExtractionPlan: (zipPath, preferredRoot) =>
      ipcRenderer.invoke('importer:getExtractionPlan', zipPath, preferredRoot),
    prepareExtraction: (zipPath, preferredRoot, allowOverwrite) =>
      ipcRenderer.invoke('importer:prepareExtraction', zipPath, preferredRoot, allowOverwrite),
    buildImportPlan: (params) => ipcRenderer.invoke('importer:buildImportPlan', params),
    executeImport: (config, importPlan, confirmation) =>
      ipcRenderer.invoke('importer:executeImport', config, importPlan, confirmation)
  },
  db: {
    getDefaultConfig: () => ipcRenderer.invoke('db:getDefaultConfig'),
    testConnection: (config) => ipcRenderer.invoke('db:testConnection', config),
    getQuestionsTableInfo: (config) => ipcRenderer.invoke('db:getQuestionsTableInfo', config),
    getExistingLoadSummary: (config) => ipcRenderer.invoke('db:getExistingLoadSummary', config),
    ensureArchiveTable: (config) => ipcRenderer.invoke('db:ensureArchiveTable', config),
    listArchiveBatches: (config) => ipcRenderer.invoke('db:listArchiveBatches', config),
    getArchiveBatch: (config, archiveBatchId) =>
      ipcRenderer.invoke('db:getArchiveBatch', config, archiveBatchId),
    exportArchiveBatchJson: (config, archiveBatchId) =>
      ipcRenderer.invoke('db:exportArchiveBatchJson', config, archiveBatchId)
  }
}

contextBridge.exposeInMainWorld('studioImporterApi', api)
