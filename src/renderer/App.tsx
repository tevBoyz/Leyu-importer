import { useCallback, useEffect, useMemo, useState } from 'react'
import { APP_STEPS, type StepId, type StepStatus } from '@shared/constants'
import type {
  ArchiveBatchDetail,
  ArchiveBatchSummary,
  DbConnectionConfig,
  ExtractionPlan,
  ExtractionResult,
  ExistingDbLoadSummary,
  ImportPlan,
  ImportResult,
  PackageValidationResult,
  QuestionsTableInfo
} from '@shared/types'

type View = 'workflow' | 'archive-history' | 'help'

function statusClass(status: StepStatus, active: boolean): string {
  const base = 'step-pill'
  if (active) return `${base} active`
  if (status === 'complete') return `${base} complete`
  if (status === 'error') return `${base} error`
  return base
}

export default function App() {
  const [view, setView] = useState<View>('workflow')
  const [activeStep, setActiveStep] = useState<StepId>('select-zip')
  const [stepStatus, setStepStatus] = useState<Record<StepId, StepStatus>>(
    () =>
      Object.fromEntries(APP_STEPS.map((s) => [s.id, 'pending'])) as Record<StepId, StepStatus>
  )

  const [zipPath, setZipPath] = useState('')
  const [validation, setValidation] = useState<PackageValidationResult | null>(null)
  const [episodeRoot, setEpisodeRoot] = useState('')
  const [extractionPlan, setExtractionPlan] = useState<ExtractionPlan | null>(null)
  const [extractionResult, setExtractionResult] = useState<ExtractionResult | null>(null)
  const [allowOverwrite, setAllowOverwrite] = useState(false)

  const [dbConfig, setDbConfig] = useState<DbConnectionConfig>({
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: '',
    database: 'questions'
  })
  const [tableInfo, setTableInfo] = useState<QuestionsTableInfo | null>(null)
  const [dbConnected, setDbConnected] = useState(false)
  const [dbLoad, setDbLoad] = useState<ExistingDbLoadSummary | null>(null)
  const [importPlan, setImportPlan] = useState<ImportPlan | null>(null)
  const [archiveNote, setArchiveNote] = useState('')
  const [confirmChecked, setConfirmChecked] = useState(false)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)

  const [archiveBatches, setArchiveBatches] = useState<ArchiveBatchSummary[]>([])
  const [selectedBatch, setSelectedBatch] = useState<ArchiveBatchDetail | null>(null)
  const [logPath, setLogPath] = useState('')
  const [appVersion, setAppVersion] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const setStep = useCallback((id: StepId, status: StepStatus) => {
    setStepStatus((prev) => ({ ...prev, [id]: status }))
  }, [])

  useEffect(() => {
    void (async () => {
      const ver = await window.studioImporterApi.app.getVersion()
      if (ver.success && ver.data) {
        setAppVersion(ver.data.version)
        setLogPath(ver.data.logDirectory)
      }
      const cfg = await window.studioImporterApi.db.getDefaultConfig()
      if (cfg.success && cfg.data) setDbConfig(cfg.data)
    })()
  }, [])

  const canExtract = validation?.isValid === true
  const canConnectDb = !!extractionResult?.verified
  const canLoadDb = dbConnected
  const canPreview = !!dbLoad && !!extractionResult
  const canImport =
    canPreview &&
    importPlan != null &&
    confirmChecked &&
    stepStatus.mysql === 'complete' &&
    stepStatus['db-load'] === 'complete'

  const checklist = useMemo(
    () => [
      { label: 'Package valid', done: validation?.isValid === true },
      { label: 'Extraction folder ready', done: extractionResult?.verified === true },
      { label: 'DB connection tested', done: dbConnected },
      { label: 'Existing rows summarized', done: dbLoad != null },
      { label: 'Archive table ready', done: dbConnected },
      { label: 'User confirmed archive and clear', done: confirmChecked }
    ],
    [validation, extractionResult, dbConnected, dbLoad, confirmChecked]
  )

  async function handleSelectZip() {
    setError('')
    setLoading(true)
    try {
      const sel = await window.studioImporterApi.zip.selectPackage()
      if (!sel.success || !sel.data) {
        setError(sel.error ?? 'Selection cancelled')
        return
      }
      setZipPath(sel.data.zipPath)
      setValidation(null)
      setExtractionResult(null)
      setImportPlan(null)
      setImportResult(null)
      setConfirmChecked(false)
      setStep('select-zip', 'complete')
      setActiveStep('validate')
    } finally {
      setLoading(false)
    }
  }

  async function handleValidate() {
    if (!zipPath) return
    setError('')
    setLoading(true)
    try {
      const res = await window.studioImporterApi.zip.inspectPackage(zipPath)
      if (!res.success || !res.data) {
        setError(res.error ?? 'Validation failed')
        setStep('validate', 'error')
        return
      }
      setValidation(res.data)
      setStep('validate', res.data.isValid ? 'complete' : 'error')
      if (res.data.isValid) {
        const planRes = await window.studioImporterApi.importer.getExtractionPlan(
          zipPath,
          episodeRoot
        )
        if (planRes.success && planRes.data) {
          setExtractionPlan(planRes.data)
          if (!episodeRoot) setEpisodeRoot(planRes.data.episodeRoot)
        }
        setActiveStep('extract')
      }
    } finally {
      setLoading(false)
    }
  }

  async function handleChooseRoot() {
    const res = await window.studioImporterApi.filesystem.chooseEpisodeRoot()
    if (res.success && res.data) {
      setEpisodeRoot(res.data.episodeRoot)
      if (zipPath) {
        const planRes = await window.studioImporterApi.importer.getExtractionPlan(
          zipPath,
          res.data.episodeRoot
        )
        if (planRes.success && planRes.data) setExtractionPlan(planRes.data)
      }
    }
  }

  async function handleExtract() {
    if (!zipPath) return
    setError('')
    setLoading(true)
    try {
      const res = await window.studioImporterApi.importer.prepareExtraction(
        zipPath,
        episodeRoot,
        allowOverwrite
      )
      if (!res.success || !res.data) {
        setError(res.error ?? 'Extraction failed')
        setStep('extract', 'error')
        return
      }
      setExtractionResult(res.data)
      setStep('extract', 'complete')
      setActiveStep('mysql')
    } finally {
      setLoading(false)
    }
  }

  async function handleTestConnection() {
    setError('')
    setLoading(true)
    try {
      const test = await window.studioImporterApi.db.testConnection(dbConfig)
      if (!test.success) {
        setError(test.error ?? 'Connection failed')
        setDbConnected(false)
        setStep('mysql', 'error')
        return
      }
      const info = await window.studioImporterApi.db.getQuestionsTableInfo(dbConfig)
      if (!info.success || !info.data) {
        setError(info.error ?? 'Failed to read table info')
        setStep('mysql', 'error')
        return
      }
      setTableInfo(info.data)
      if (info.data.missingColumns.length > 0) {
        setError(`Missing columns: ${info.data.missingColumns.join(', ')}`)
        setStep('mysql', 'error')
        return
      }
      await window.studioImporterApi.db.ensureArchiveTable(dbConfig)
      setDbConnected(true)
      setStep('mysql', 'complete')
      setActiveStep('db-load')
    } finally {
      setLoading(false)
    }
  }

  async function handleLoadDb() {
    setError('')
    setLoading(true)
    try {
      const res = await window.studioImporterApi.db.getExistingLoadSummary(dbConfig)
      if (!res.success || !res.data) {
        setError(res.error ?? 'Failed to load DB summary')
        setStep('db-load', 'error')
        return
      }
      setDbLoad(res.data)
      setStep('db-load', 'complete')
      setActiveStep('preview')
      await handleBuildImportPlan(res.data)
    } finally {
      setLoading(false)
    }
  }

  async function handleBuildImportPlan(existing?: ExistingDbLoadSummary) {
    if (!extractionResult) return
    setError('')
    const res = await window.studioImporterApi.importer.buildImportPlan({
      extractionPath: extractionResult.extractionPath,
      zipPath,
      archiveNote,
      dbConfig
    })
    if (!res.success || !res.data) {
      setError(res.error ?? 'Failed to build import plan')
      setStep('preview', 'error')
      return
    }
    if (existing) res.data.existingDbLoadSummary = existing
    setImportPlan(res.data)
    setStep('preview', 'complete')
  }

  async function handleImport() {
    if (!importPlan || !confirmChecked) return
    setError('')
    setLoading(true)
    try {
      const res = await window.studioImporterApi.importer.executeImport(dbConfig, importPlan, {
        confirmed: true,
        userAcceptedArchiveAndClear: true,
        archiveNote
      })
      if (!res.success || !res.data) {
        setError(res.error ?? 'Import failed')
        setStep('confirm', 'error')
        return
      }
      setImportResult(res.data)
      setStep('confirm', 'complete')
      setStep('result', 'complete')
      setActiveStep('result')
    } finally {
      setLoading(false)
    }
  }

  async function loadArchiveHistory() {
    setError('')
    setLoading(true)
    try {
      const res = await window.studioImporterApi.db.listArchiveBatches(dbConfig)
      if (!res.success) {
        setError(res.error ?? 'Failed to load archives')
        return
      }
      setArchiveBatches(res.data ?? [])
      setSelectedBatch(null)
    } finally {
      setLoading(false)
    }
  }

  async function viewBatch(batchId: string) {
    const res = await window.studioImporterApi.db.getArchiveBatch(dbConfig, batchId)
    if (res.success && res.data) setSelectedBatch(res.data)
    else setError(res.error ?? 'Failed to load batch')
  }

  async function exportBatch(batchId: string) {
    const res = await window.studioImporterApi.db.exportArchiveBatchJson(dbConfig, batchId)
    if (res.success && res.data) {
      const blob = new Blob([res.data.json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = res.data.suggestedFilename
      a.click()
      URL.revokeObjectURL(url)
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>LeyuTune Studio Importer</h1>
        <p>
          Import Producer episode exports into the live MySQL database
          {appVersion ? ` · v${appVersion}` : ''}
        </p>
      </header>

      <nav className="nav-tabs">
        <button
          type="button"
          className={`nav-tab ${view === 'workflow' ? 'active' : ''}`}
          onClick={() => setView('workflow')}
        >
          Import Workflow
        </button>
        <button
          type="button"
          className={`nav-tab ${view === 'archive-history' ? 'active' : ''}`}
          onClick={() => {
            setView('archive-history')
            void loadArchiveHistory()
          }}
        >
          Archive History
        </button>
        <button
          type="button"
          className={`nav-tab ${view === 'help' ? 'active' : ''}`}
          onClick={() => setView('help')}
        >
          Help / Settings
        </button>
      </nav>

      {error && <div className="alert error">{error}</div>}

      {view === 'workflow' && (
        <>
          <div className="step-nav">
            {APP_STEPS.filter((s) => s.id !== 'archive-history').map((step) => (
              <span
                key={step.id}
                className={statusClass(stepStatus[step.id], activeStep === step.id)}
              >
                {step.label}
              </span>
            ))}
          </div>

          {activeStep === 'select-zip' && (
            <section className="panel">
              <h2>Step 1: Select Zip</h2>
              <p>Choose a Producer export zip file to import.</p>
              <button type="button" onClick={() => void handleSelectZip()} disabled={loading}>
                Select Zip File
              </button>
              {zipPath && (
                <p className="mono">
                  Selected: {zipPath}
                </p>
              )}
              {zipPath && (
                <button type="button" className="secondary" onClick={() => setActiveStep('validate')}>
                  Continue to Validate
                </button>
              )}
            </section>
          )}

          {activeStep === 'validate' && (
            <section className="panel">
              <h2>Step 2: Validate Package</h2>
              {zipPath && <p className="mono">{zipPath}</p>}
              <button type="button" onClick={() => void handleValidate()} disabled={loading || !zipPath}>
                Validate Package
              </button>
              {validation && (
                <>
                  <div className={`alert ${validation.isValid ? 'success' : 'error'}`}>
                    {validation.isValid ? 'Package is valid' : 'Package validation failed'}
                  </div>
                  {validation.errors.length > 0 && (
                    <ul>
                      {validation.errors.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                  )}
                  {validation.warnings.length > 0 && (
                    <ul>
                      {validation.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  )}
                  {validation.manifestSummary && (
                    <div>
                      <h3>Manifest</h3>
                      <p>Episode: {validation.manifestSummary.episodeSlug ?? '—'}</p>
                      <p>Export version: {validation.manifestSummary.exportVersion ?? '—'}</p>
                    </div>
                  )}
                  {validation.questionSummary && (
                    <div>
                      <h3>Questions</h3>
                      <p>Total: {validation.questionSummary.totalQuestions}</p>
                      <table>
                        <thead>
                          <tr>
                            <th>Stage</th>
                            <th>Count</th>
                          </tr>
                        </thead>
                        <tbody>
                          {validation.questionSummary.stageBreakdown.map((s) => (
                            <tr key={s.Stage_No}>
                              <td>{s.Stage_No}</td>
                              <td>{s.count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {activeStep === 'extract' && (
            <section className="panel">
              <h2>Step 3: Choose Extraction Folder</h2>
              {!canExtract && (
                <div className="alert warning">Complete package validation before extracting.</div>
              )}
              <label htmlFor="episodeRoot">Episode root folder</label>
              <input
                id="episodeRoot"
                type="text"
                value={episodeRoot}
                onChange={(e) => setEpisodeRoot(e.target.value)}
              />
              <button type="button" className="secondary" onClick={() => void handleChooseRoot()}>
                Browse...
              </button>
              {extractionPlan && (
                <>
                  <p>
                    <strong>Episode slug:</strong> {extractionPlan.episodeSlug}
                  </p>
                  <p className="mono">
                    <strong>Extraction path:</strong> {extractionPlan.extractionPath}
                  </p>
                  {extractionPlan.folderExists && extractionPlan.folderNotEmpty && (
                    <div className="alert warning">
                      Target folder exists and is not empty. Check the box below to allow overwrite.
                    </div>
                  )}
                  {extractionPlan.folderExists && extractionPlan.folderNotEmpty && (
                    <label>
                      <input
                        type="checkbox"
                        checked={allowOverwrite}
                        onChange={(e) => setAllowOverwrite(e.target.checked)}
                      />{' '}
                      I understand existing files in this folder may be overwritten
                    </label>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => void handleExtract()}
                disabled={
                  loading ||
                  !canExtract ||
                  (extractionPlan?.folderNotEmpty && !allowOverwrite)
                }
              >
                Extract Package
              </button>
              {extractionResult && (
                <div className="alert success">
                  Extracted {extractionResult.filesExtracted} files to {extractionResult.extractionPath}
                </div>
              )}
            </section>
          )}

          {activeStep === 'mysql' && (
            <section className="panel">
              <h2>Step 4: MySQL Connection</h2>
              {!canConnectDb && (
                <div className="alert warning">Extract the package before connecting to MySQL.</div>
              )}
              <div className="grid-2">
                <div>
                  <label htmlFor="host">Host</label>
                  <input
                    id="host"
                    type="text"
                    value={dbConfig.host}
                    onChange={(e) => setDbConfig({ ...dbConfig, host: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="port">Port</label>
                  <input
                    id="port"
                    type="number"
                    value={dbConfig.port}
                    onChange={(e) => setDbConfig({ ...dbConfig, port: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label htmlFor="user">User</label>
                  <input
                    id="user"
                    type="text"
                    value={dbConfig.user}
                    onChange={(e) => setDbConfig({ ...dbConfig, user: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="password">Password</label>
                  <input
                    id="password"
                    type="password"
                    value={dbConfig.password}
                    onChange={(e) => setDbConfig({ ...dbConfig, password: e.target.value })}
                  />
                </div>
              </div>
              <label htmlFor="database">Database</label>
              <input
                id="database"
                type="text"
                value={dbConfig.database}
                onChange={(e) => setDbConfig({ ...dbConfig, database: e.target.value })}
              />
              <button
                type="button"
                onClick={() => void handleTestConnection()}
                disabled={loading || !canConnectDb}
              >
                Test Connection
              </button>
              {tableInfo && (
                <div className="alert success">
                  Table &quot;questions&quot; found with {tableInfo.rowCount} rows
                </div>
              )}
            </section>
          )}

          {activeStep === 'db-load' && (
            <section className="panel">
              <h2>Step 5: Existing DB Load</h2>
              {!canLoadDb && (
                <div className="alert warning">Test the database connection first.</div>
              )}
              <button
                type="button"
                onClick={() => void handleLoadDb()}
                disabled={loading || !canLoadDb}
              >
                Load Current DB Summary
              </button>
              {dbLoad && (
                <>
                  <p>
                    <strong>Total rows:</strong> {dbLoad.totalRows}
                  </p>
                  {dbLoad.totalRows > 0 ? (
                    <div className="alert warning">
                      Current DB load will be archived and cleared before import. Close the live
                      dashboard before importing.
                    </div>
                  ) : (
                    <div className="alert info">No existing questions found.</div>
                  )}
                  <table>
                    <thead>
                      <tr>
                        <th>Stage</th>
                        <th>Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dbLoad.stageBreakdown.map((s) => (
                        <tr key={s.Stage_No}>
                          <td>{s.Stage_No}</td>
                          <td>{s.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {dbLoad.warnings.map((w) => (
                    <div key={w} className="alert warning">
                      {w}
                    </div>
                  ))}
                </>
              )}
            </section>
          )}

          {activeStep === 'preview' && (
            <section className="panel">
              <h2>Step 6: Import Preview</h2>
              {!canPreview && (
                <div className="alert warning">Complete previous steps before previewing import.</div>
              )}
              <label htmlFor="archiveNote">Archive note (optional)</label>
              <input
                id="archiveNote"
                type="text"
                value={archiveNote}
                onChange={(e) => setArchiveNote(e.target.value)}
                placeholder="e.g. Replaced with Episode 12"
              />
              <button
                type="button"
                className="secondary"
                onClick={() => void handleBuildImportPlan()}
                disabled={!canPreview}
              >
                Refresh Preview
              </button>
              {importPlan && (
                <>
                  <div className="alert info">Database is not changed until you confirm import.</div>
                  <p>
                    <strong>Archive batch ID:</strong> <span className="mono">{importPlan.archiveBatchId}</span>
                  </p>
                  <p>
                    <strong>Incoming questions:</strong> {importPlan.incomingQuestionCount}
                  </p>
                  <p className="mono">
                    <strong>Extraction path:</strong> {importPlan.extractionPath}
                  </p>
                  <h3>First 10 rewritten rows</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Stage</th>
                        <th>Q#</th>
                        <th>url_question</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importPlan.rewrittenRowsPreview.map((r, i) => (
                        <tr key={i}>
                          <td>{r.Stage_No}</td>
                          <td>{r.question_no}</td>
                          <td className="mono">{r.url_question}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button type="button" onClick={() => setActiveStep('confirm')}>
                    Continue to Confirm
                  </button>
                </>
              )}
            </section>
          )}

          {activeStep === 'confirm' && (
            <section className="panel">
              <h2>Step 7: Confirm Archive + Clear + Import</h2>
              <div className="alert warning">
                The current questions table will be archived and cleared before importing this
                episode. Prefer closing the live dashboard during import.
              </div>
              <ul className="checklist">
                {checklist.map((item) => (
                  <li key={item.label} className={item.done ? 'done' : ''}>
                    {item.label}
                  </li>
                ))}
              </ul>
              {importPlan && (
                <>
                  <p>
                    Existing rows to archive: {importPlan.existingDbLoadSummary.totalRows}
                  </p>
                  <p>New rows to import: {importPlan.incomingQuestionCount}</p>
                  <p className="mono">Archive batch: {importPlan.archiveBatchId}</p>
                </>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                />{' '}
                I understand the current questions table will be archived and cleared before
                importing this episode.
              </label>
              <br />
              <button
                type="button"
                className="danger"
                onClick={() => void handleImport()}
                disabled={loading || !canImport}
              >
                Archive current DB load and import new episode
              </button>
            </section>
          )}

          {activeStep === 'result' && importResult && (
            <section className="panel">
              <h2>Step 8: Result</h2>
              <div className="alert success">Import completed successfully</div>
              <p>Rows archived: {importResult.existingRowsArchived}</p>
              <p>Rows deleted: {importResult.rowsDeleted}</p>
              <p>Rows inserted: {importResult.rowsInserted}</p>
              <p>
                Database: {importResult.database} / {importResult.table}
              </p>
              <p className="mono">Archive batch: {importResult.archiveBatchId}</p>
              <p className="mono">Extraction: {importResult.extractionPath}</p>
              <p>
                Started: {importResult.startedAt} · Finished: {importResult.finishedAt}
              </p>
            </section>
          )}

          <section className="panel">
            <h3>Quick navigation</h3>
            {APP_STEPS.filter((s) => s.id !== 'archive-history' && s.id !== 'result').map(
              (step) => (
                <button
                  key={step.id}
                  type="button"
                  className="secondary"
                  onClick={() => setActiveStep(step.id)}
                  disabled={
                    (step.id === 'validate' && !zipPath) ||
                    (step.id === 'extract' && !canExtract) ||
                    (step.id === 'mysql' && !canConnectDb) ||
                    (step.id === 'db-load' && !canLoadDb) ||
                    (step.id === 'preview' && !canPreview) ||
                    (step.id === 'confirm' && !importPlan)
                  }
                >
                  {step.label}
                </button>
              )
            )}
          </section>
        </>
      )}

      {view === 'archive-history' && (
        <section className="panel">
          <h2>Archive History</h2>
          {!dbConnected && (
            <div className="alert warning">
              Connect to MySQL in the workflow first, or test connection here.
            </div>
          )}
          <button type="button" onClick={() => void loadArchiveHistory()} disabled={loading}>
            Refresh
          </button>
          {archiveBatches.length === 0 ? (
            <p>No archive batches found.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>Archived At</th>
                  <th>Rows</th>
                  <th>Note</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {archiveBatches.map((b) => (
                  <tr key={b.archiveBatchId}>
                    <td className="mono">{b.archiveBatchId}</td>
                    <td>{b.archivedAt}</td>
                    <td>{b.rowCount}</td>
                    <td>{b.archiveNote ?? '—'}</td>
                    <td>
                      <button type="button" className="secondary" onClick={() => void viewBatch(b.archiveBatchId)}>
                        View
                      </button>
                      <button type="button" className="secondary" onClick={() => void exportBatch(b.archiveBatchId)}>
                        Export JSON
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {selectedBatch && (
            <div>
              <h3>Batch detail: {selectedBatch.archiveBatchId}</h3>
              <p>{selectedBatch.rowCount} rows</p>
            </div>
          )}
        </section>
      )}

      {view === 'help' && (
        <section className="panel">
          <h2>Help / Settings</h2>
          <p>Logs are written to:</p>
          <p className="mono">{logPath || 'Loading...'}</p>
          <button
            type="button"
            onClick={() => void window.studioImporterApi.app.openLogsFolder()}
          >
            Open Logs Folder
          </button>
          <h3>Safety reminder</h3>
          <ul>
            <li>Never import without reviewing existing DB load</li>
            <li>Archive is created before any clear operation</li>
            <li>Close the live dashboard before importing</li>
            <li>Configure `.env` with MySQL credentials (not committed to git)</li>
          </ul>
        </section>
      )}
    </div>
  )
}
