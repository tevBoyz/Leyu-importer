# LeyuTune Studio Importer App — Cursor Build Prompts and Test Milestones

## Purpose

Build a separate Windows desktop app called **LeyuTune Studio Importer**.

This app runs on the studio/show computer and imports a Producer App episode export zip into the existing live MySQL database used by the LeyuTune / Gameshow v1 dashboard.

The importer app should be separate from both:

1. The Producer App.
2. The existing Studio / Live Dashboard App.

The existing live dashboard should continue reading questions from MySQL exactly as it does today.

---

## Existing Live App Context

The live app already exists.

Runtime and DB context:

- Runtime: Node 22 + npm
- Existing live app uses Electron, Socket.IO, mysql2, Prisma, and MySQL
- Main MySQL database name: `questions`
- Main table name: `questions`

The live app expects the `questions` table columns:

```text
Id
question_no
Stage_No
choice_one
choice_two
choice_three
choice_four
actual_answer
asked_flag
point
url_question
url_answer
category
url_picture
```

The importer should assume this database and table already exist.

The importer should not modify the live app code.

---

## Producer Export Zip Structure

The Producer App creates a portable zip like this:

```text
LeyuTune_Episode_<episode-slug>.zip
  manifest.json
  db/
    questions.json
  music/
    questions/
      stage1_q001.mp3
    answers/
      stage1_q001_answer.mp3
  images/
    stage1_q001.jpg
```

The exported `questions.json` stores relative media paths only:

```text
music/questions/stage1_q001.mp3
music/answers/stage1_q001_answer.mp3
images/stage1_q001.jpg
```

The Studio Importer must rewrite these to absolute local paths on the studio PC before inserting rows into MySQL.

Example rewrite:

```text
music/questions/stage1_q001.mp3
```

becomes:

```text
C:\LeyuTune\Episodes\episode-slug\music\questions\stage1_q001.mp3
```

---

## Recommended Stack

Use:

```text
Electron
React
TypeScript
Vite
Node 22
npm
mysql2
adm-zip or unzipper
dotenv
```

Do not use Prisma unless specifically needed.

Keep the importer small and focused.

---

## Critical Safety Rule

The importer must never overwrite, delete, truncate, or replace existing database rows without explicit confirmation.

Before changing the database, the importer must:

1. Connect to MySQL.
2. Read existing rows from `questions`.
3. Show current row count and stage breakdown.
4. Show incoming episode summary.
5. Create or verify an archive table.
6. Ask the user for explicit confirmation.
7. Archive existing rows.
8. Clear existing rows.
9. Import new rows.
10. Commit the transaction.

No database write should happen before confirmation, except safe creation/verification of the archive table when needed.

---

## Archive Table Requirement

Create this archive table if it does not exist:

```sql
CREATE TABLE IF NOT EXISTS questions_archive (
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
```

Archive behavior:

- Generate a unique `archive_batch_id`.
- Copy all existing rows from `questions` into `questions_archive`.
- Preserve the original `Id` as `original_Id`.
- Preserve all legacy question columns.
- Add `archived_at`.
- Add optional `archive_note`.

Example archive batch id:

```text
archive_2026-06-07_153012_episode-slug
```

Use a transaction for archive, clear, and import:

```sql
START TRANSACTION;

INSERT INTO questions_archive (...)
SELECT ... FROM questions;

DELETE FROM questions;

INSERT INTO questions (...) VALUES (...);

COMMIT;
```

If anything fails:

```sql
ROLLBACK;
```

Prefer `DELETE FROM questions` instead of `TRUNCATE TABLE questions` because `DELETE` can participate safely in transactions depending on the DB setup.

---

## Environment Configuration

Use an `.env` file for DB settings.

Create this file:

```text
.env.example
```

With:

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=
MYSQL_DATABASE=questions

DEFAULT_EPISODE_ROOT=C:\LeyuTune\Episodes
IMPORTER_LOG_LEVEL=info
```

The real `.env` should not be committed.

The user will add real database login credentials in `.env`.

---

## Global Cursor Rule

For every phase:

- Make small, reviewable changes.
- Do not modify the live dashboard app.
- Keep Electron main process separate from React renderer.
- Use safe preload IPC.
- Do not expose `fs`, `path`, `mysql2`, or zip libraries directly to the renderer.
- Add defensive error handling.
- Add readable UI messages.
- Add tests for pure validation/import logic.
- After each phase, summarize changed files and commands to run.

---

# Phase 0 — Project Ground Rules Prompt

Paste this into Cursor first.

```text
You are building a separate Windows desktop app called LeyuTune Studio Importer.

Purpose:
This app runs on the studio/show computer and imports a Producer App episode export zip into the existing live MySQL database used by the LeyuTune / Gameshow v1 dashboard.

Do not modify the existing live dashboard/operator app.
Do not modify the Producer App.

Existing live app context:
- Runtime: Node 22 + npm
- Existing live app uses Electron, Socket.IO, mysql2, Prisma, and MySQL
- Main MySQL database name: questions
- Main table name: questions

The live app expects the questions table columns:
- Id
- question_no
- Stage_No
- choice_one
- choice_two
- choice_three
- choice_four
- actual_answer
- asked_flag
- point
- url_question
- url_answer
- category
- url_picture

The database and table already exist.
Assume I will put DB credentials into an .env file based on your .env.example.

Producer export zip structure:
LeyuTune_Episode_<episode-slug>.zip
  manifest.json
  db/
    questions.json
  music/
    questions/
      stage1_q001.mp3
    answers/
      stage1_q001_answer.mp3
  images/
    stage1_q001.jpg

Important:
The exported questions.json contains relative media paths like:
- music/questions/stage1_q001.mp3
- music/answers/stage1_q001_answer.mp3
- images/stage1_q001.jpg

The Studio Importer must rewrite these to absolute paths valid on the studio PC before inserting into MySQL.

Critical safety rule:
Never overwrite, delete, truncate, or replace existing database rows without first showing the current DB load and receiving explicit user confirmation.

Before importing:
1. Read current rows from questions.
2. Show current row count and stage breakdown.
3. Show incoming episode summary.
4. Create or verify questions_archive.
5. Ask for explicit confirmation.
6. Archive current rows.
7. Clear current rows.
8. Insert new rows.
9. Use a transaction and rollback on failure.

Recommended stack:
- Electron
- React
- TypeScript
- Vite
- Node 22
- npm
- mysql2
- adm-zip or unzipper
- dotenv

Please proceed phase by phase only. For this phase, only confirm the architecture and create/update a README with the intended workflow and safety rules. Do not write app code yet.
```

## Phase 0 Test Milestone

Pass criteria:

- README exists.
- README says this is a separate Studio Importer App.
- README says live app is not modified.
- README includes DB table assumptions.
- README includes archive-before-clear requirement.
- README includes no-overwrite-before-confirmation rule.

Manual check:

```text
Open README.md and confirm the workflow matches this document.
```

---

# Phase 1 — Scaffold Electron React TypeScript App

```text
Create the initial LeyuTune Studio Importer app scaffold.

Use:
- Electron
- React
- TypeScript
- Vite
- Node 22
- npm

Requirements:
1. Create project structure:
   - src/main
   - src/preload
   - src/renderer
   - src/shared
   - src/main/services
   - src/main/importer
   - src/main/db
   - src/main/zip
   - src/main/logging
   - tests

2. Electron main process:
   - Create BrowserWindow.
   - Load Vite dev server in development.
   - Load built renderer in production.
   - Use contextIsolation: true.
   - Use nodeIntegration: false.
   - Use a preload script.
   - Open DevTools automatically in development.

3. Preload:
   - Expose a safe `window.studioImporterApi`.
   - For now expose:
     - app.getVersion()
     - app.ping()

4. Renderer:
   - Create visible app shell.
   - Show title: LeyuTune Studio Importer.
   - Add placeholder steps:
     - Select Zip
     - Validate Package
     - MySQL Connection
     - Existing DB Load
     - Confirm Import
     - Import Result
     - Archive History

5. Add npm scripts:
   - dev
   - build
   - test
   - lint if configured
   - electron:dev if separate

6. Add `.env.example`:
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_USER=root
   MYSQL_PASSWORD=
   MYSQL_DATABASE=questions
   DEFAULT_EPISODE_ROOT=C:\LeyuTune\Episodes
   IMPORTER_LOG_LEVEL=info

7. Do not implement zip reading yet.
8. Do not implement MySQL yet.
9. Do not implement import yet.

After completing:
- Summarize changed files.
- Tell me exact command to run.
```

## Phase 1 Test Milestone

Pass criteria:

- `npm install` succeeds.
- App starts.
- Electron window opens.
- Renderer shows `LeyuTune Studio Importer`.
- DevTools has no app-crashing errors.
- `window.studioImporterApi` exists in Electron DevTools.

Manual checks:

```js
window.studioImporterApi
await window.studioImporterApi.app.ping()
```

Expected:

```text
An object exists.
ping returns a success response.
```

---

# Phase 2 — Shared Types and IPC Response Shape

```text
Add shared TypeScript types for the Studio Importer App.

Create types in src/shared.

Required types:

1. IpcResult<T>
Fields:
- success: boolean
- data?: T
- error?: string
- details?: unknown

2. Manifest
Must support at least:
- exportVersion
- appVersion
- createdAt
- episode
- stageCounts
- questionTypes
- mediaFiles
- legacyCompatibility
- totals

3. LegacyQuestionRow
Fields:
- Id
- question_no
- Stage_No
- choice_one
- choice_two
- choice_three
- choice_four
- actual_answer
- asked_flag
- point
- url_question
- url_answer
- category
- url_picture

4. ImportQuestionRow
Same as LegacyQuestionRow except:
- Id should be omitted before insert
- url_question, url_answer, url_picture should be rewritten absolute paths
- asked_flag must be 0

5. PackageValidationResult
Fields:
- isValid
- errors
- warnings
- manifestSummary
- questionSummary
- mediaSummary

6. DbConnectionConfig
Fields:
- host
- port
- user
- password
- database

7. ExistingDbLoadSummary
Fields:
- totalRows
- stageBreakdown
- sampleRows

8. ImportPlan
Fields:
- archiveBatchId
- archiveNote
- episodeSlug
- extractionPath
- incomingQuestionCount
- incomingStageBreakdown
- existingDbLoadSummary
- rewrittenRowsPreview

9. ImportResult
Fields:
- archiveBatchId
- existingRowsArchived
- rowsDeleted
- rowsInserted
- extractionPath
- database
- table
- startedAt
- finishedAt

Add constants:
- REQUIRED_LEGACY_COLUMNS
- DEFAULT_EPISODE_ROOT
- QUESTIONS_TABLE_NAME
- ARCHIVE_TABLE_NAME
- SUPPORTED_AUDIO_EXTENSIONS
- SUPPORTED_IMAGE_EXTENSIONS

Add global declaration for:
window.studioImporterApi

Do not implement import logic in this phase.

After completing:
- Summarize types added.
- Show the IPC result convention.
```

## Phase 2 Test Milestone

Pass criteria:

- TypeScript build passes.
- Renderer code recognizes `window.studioImporterApi`.
- No `any` for key importer types unless unavoidable.

Command:

```bash
npm run build
```

---

# Phase 3 — Zip Selection and Package Inspection

```text
Implement Producer export zip selection and package inspection.

Requirements:
1. Add main-process IPC:
   - zip.selectPackage()
   - zip.inspectPackage(zipPath)

2. Use Electron dialog to select a `.zip` file.

3. Use adm-zip or unzipper to inspect the zip without importing.

4. Validate zip contains:
   - manifest.json
   - db/questions.json

5. Read and parse:
   - manifest.json
   - db/questions.json

6. Validate questions.json:
   - must be an array
   - must include required legacy columns:
     - Id
     - question_no
     - Stage_No
     - choice_one
     - choice_two
     - choice_three
     - choice_four
     - actual_answer
     - asked_flag
     - point
     - url_question
     - url_answer
     - category
     - url_picture

7. Validate path safety:
   - url_question must be relative
   - url_answer must be relative
   - url_picture must be relative
   - reject Windows absolute paths like C:\...
   - reject Unix absolute paths like /Users/...
   - reject path traversal like ../

8. Validate asked_flag:
   - warn or error if not 0
   - prefer error because importer must always insert 0

9. Validate duplicates:
   - no duplicate question_no within same Stage_No

10. Validate referenced media files exist inside zip:
   - url_question
   - url_answer
   - url_picture

11. Return PackageValidationResult:
   - errors
   - warnings
   - episode summary
   - total question count
   - stage breakdown
   - media count

12. Renderer:
   - Add Select Zip step.
   - Show selected zip path.
   - Show validation result.
   - Show manifest summary.
   - Show question count and stage breakdown.
   - Show errors/warnings clearly.

Do not extract files yet.
Do not connect to MySQL yet.

After completing:
- Summarize zip validation behavior.
- List package added for zip handling.
```

## Phase 3 Test Milestone

Prepare test zips:

1. Valid zip.
2. Zip missing `manifest.json`.
3. Zip missing `db/questions.json`.
4. Zip with absolute media path in `questions.json`.
5. Zip with duplicate `question_no` in a stage.
6. Zip with missing media file.

Pass criteria:

- Valid zip shows valid result.
- Invalid zips show clear errors.
- No extraction happens yet.
- No DB connection happens yet.

Suggested automated tests:

```text
validatePackage rejects missing manifest.
validatePackage rejects missing questions.json.
validatePackage rejects absolute paths.
validatePackage rejects ../ traversal.
validatePackage rejects duplicate question_no within stage.
validatePackage rejects missing media file.
```

Command:

```bash
npm test
```

---

# Phase 4 — Extraction Path and Safe Zip Extraction

```text
Implement safe package extraction.

Requirements:
1. Add main-process IPC:
   - filesystem.chooseEpisodeRoot()
   - importer.prepareExtraction(zipPath, preferredRoot)

2. Default episode root:
   - from .env DEFAULT_EPISODE_ROOT
   - fallback: C:\LeyuTune\Episodes

3. Determine episode slug from manifest.
   If manifest episode slug is missing, derive from zip filename.

4. Default extraction path:
   C:\LeyuTune\Episodes\<episode-slug>

5. Validate extraction path:
   - must not be empty
   - must not be root of drive
   - must not contain unsafe characters
   - if exists, warn user that folder already exists

6. Implement safe extraction:
   - prevent zip slip attacks
   - no file may extract outside target folder
   - preserve package folder structure
   - overwrite behavior should be explicit
   - for now, if target folder exists and is not empty, require user confirmation before extraction

7. Add renderer UI:
   - Show default extraction folder.
   - Allow user to choose/change episode root.
   - Show final extraction path.
   - Show warning if folder exists.
   - Do not extract until user clicks prepare/extract.

8. After extraction:
   - verify manifest.json exists in extraction folder
   - verify db/questions.json exists
   - verify referenced media files exist on disk

Do not import into MySQL yet.

After completing:
- Summarize extraction behavior.
- Explain zip slip protection.
```

## Phase 4 Test Milestone

Pass criteria:

- Valid zip extracts into expected folder.
- Folder structure is preserved.
- Referenced media files exist after extraction.
- Extraction refuses unsafe path traversal.
- Existing non-empty folder requires confirmation.

Manual check:

```text
Open extraction folder.
Confirm manifest.json, db/questions.json, music, and images exist.
```

Automated test ideas:

```text
safeExtract rejects zip entries with ../
safeExtract rejects absolute zip entry names
safeExtract verifies media after extraction
```

---

# Phase 5 — MySQL Connection from .env and UI Test

```text
Implement MySQL connection support.

Requirements:
1. Add dotenv loading in main process.
2. Read DB config from .env:
   - MYSQL_HOST
   - MYSQL_PORT
   - MYSQL_USER
   - MYSQL_PASSWORD
   - MYSQL_DATABASE

3. Add .env.example if not already present.

4. Add main-process DB service using mysql2/promise.

5. Add IPC:
   - db.getDefaultConfig()
   - db.testConnection(config)
   - db.getQuestionsTableInfo(config)

6. db.testConnection should:
   - connect to MySQL
   - select database
   - run SELECT 1
   - return success/failure

7. db.getQuestionsTableInfo should:
   - verify `questions` table exists
   - return row count
   - return column names
   - verify required live columns exist

8. Renderer:
   - Add MySQL Connection step.
   - Load defaults from .env.
   - Show host, port, user, database.
   - Password should be masked.
   - Allow user to edit values temporarily.
   - Add Test Connection button.
   - Show success/failure clearly.

9. Do not import rows yet.
10. Do not archive rows yet.

After completing:
- Summarize DB connection behavior.
- Confirm .env is not committed.
```

## Phase 5 Test Milestone

Before test:

Create `.env` from `.env.example` and add real credentials.

Pass criteria:

- Test connection succeeds with valid credentials.
- Test connection fails cleanly with bad credentials.
- Required columns are verified.
- No DB rows are modified.

Manual SQL check:

```sql
SELECT COUNT(*) FROM questions;
```

The count should not change after this phase.

---

# Phase 6 — Existing DB Load Summary

```text
Implement existing database load summary.

Requirements:
1. Add IPC:
   - db.getExistingLoadSummary(config)

2. Query current rows from `questions`.

3. Return:
   - totalRows
   - stageBreakdown:
     - Stage_No
     - count
   - sampleRows:
     - first 10 rows sorted by Stage_No, question_no

4. Also detect:
   - duplicate question_no within Stage_No
   - NULL or missing important values
   - asked_flag values not equal to 0 or 1

5. Renderer:
   - Add Existing DB Load step.
   - Show total existing rows.
   - Show stage breakdown.
   - Show sample rows.
   - If rows exist, show warning:
     "Current DB load will be archived and cleared before import."
   - If no rows exist, show:
     "No existing questions found."

6. No writes in this phase.
7. Do not create archive table yet unless user enters import phase.

After completing:
- Summarize DB load summary behavior.
```

## Phase 6 Test Milestone

Pass criteria:

- Existing DB row count displays correctly.
- Stage breakdown matches SQL.
- No DB rows are modified.

Manual SQL comparison:

```sql
SELECT COUNT(*) FROM questions;

SELECT Stage_No, COUNT(*)
FROM questions
GROUP BY Stage_No
ORDER BY Stage_No;
```

---

# Phase 7 — Build Import Plan and Path Rewriting

```text
Implement import plan generation and media path rewriting.

Requirements:
1. Add service:
   - buildImportPlan

Inputs:
- extractedEpisodePath
- parsed manifest
- parsed questions.json
- existing DB load summary
- archive note

2. Generate archiveBatchId:
   archive_YYYY-MM-DD_HHmmss_<episode-slug>

3. Rewrite media paths:
   For each question row:
   - url_question
   - url_answer
   - url_picture

From relative zip paths to absolute paths under extraction folder.

Example:
music/questions/stage1_q001.mp3

To:
C:\LeyuTune\Episodes\episode-slug\music\questions\stage1_q001.mp3

4. Validate rewritten paths:
   - file exists on disk
   - path remains inside extracted episode folder
   - no traversal
   - no missing media

5. Build `rewrittenRowsPreview`.

6. Import rows should:
   - omit Id
   - include question_no
   - include Stage_No
   - include choice_one
   - include choice_two
   - include choice_three
   - include choice_four
   - include actual_answer
   - include asked_flag as 0
   - include point
   - include url_question as absolute local path
   - include url_answer as absolute local path
   - include category
   - include url_picture as absolute local path

7. Renderer:
   - Add Import Preview step.
   - Show archiveBatchId.
   - Show incoming question count.
   - Show incoming stage breakdown.
   - Show first 10 rewritten rows.
   - Show extraction path.
   - Show warning that DB is not changed yet.

8. Do not write to DB yet.

After completing:
- Show one example rewritten row.
- Summarize that no DB writes occur in this phase.
```

## Phase 7 Test Milestone

Pass criteria:

- Relative paths are rewritten correctly.
- Rewritten media files exist.
- `Id` is omitted from import rows.
- `asked_flag` is forced to 0.
- No DB writes happen.

Automated tests:

```text
rewriteMediaPaths converts relative to absolute.
rewriteMediaPaths rejects paths outside extraction root.
buildImportPlan omits Id.
buildImportPlan forces asked_flag to 0.
buildImportPlan creates archiveBatchId.
```

---

# Phase 8 — Archive Table Creation and Archive History

```text
Implement archive table creation and archive history.

Requirements:
1. Add DB service:
   - ensureArchiveTable(config)
   - listArchiveBatches(config)
   - getArchiveBatch(config, archiveBatchId)

2. Archive table name:
   questions_archive

3. Create table if missing using:

CREATE TABLE IF NOT EXISTS questions_archive (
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

4. listArchiveBatches should return:
   - archiveBatchId
   - archivedAt
   - rowCount
   - archiveNote

5. getArchiveBatch should return rows for a batch.

6. Renderer:
   - Add Archive History screen/step.
   - Show recent archive batches.
   - Show batch details.
   - Optional button to export archive batch as JSON.

7. Safety:
   - Creating archive table is allowed before final import confirmation.
   - Do not clear or import questions in this phase.

After completing:
- Summarize archive history behavior.
```

## Phase 8 Test Milestone

Pass criteria:

- `questions_archive` is created if missing.
- Existing `questions` rows are not modified.
- Archive history loads.
- If no archives exist, UI shows empty state.

Manual SQL check:

```sql
SHOW TABLES LIKE 'questions_archive';

SELECT COUNT(*) FROM questions;
```

The `questions` count must not change.

---

# Phase 9 — Confirmed Transactional Archive, Clear, and Import

```text
Implement the final confirmed import operation.

Critical:
This operation must never run without explicit user confirmation.

Requirements:
1. Add IPC:
   - importer.executeImport(config, importPlan, confirmation)

2. Confirmation object must include:
   - confirmed: true
   - userAcceptedArchiveAndClear: true
   - typedConfirmation or checkbox confirmation
   - archiveNote

3. If confirmation is missing or false:
   - reject operation
   - do not write to DB

4. Before transaction:
   - verify DB connection
   - verify questions table exists
   - ensure archive table exists
   - verify importPlan rows exist
   - verify media files still exist
   - verify archiveBatchId exists

5. Execute transaction:
   START TRANSACTION

   a. Archive existing rows:
      INSERT INTO questions_archive (...)
      SELECT
        archiveBatchId,
        NOW(),
        'questions',
        Id,
        question_no,
        Stage_No,
        choice_one,
        choice_two,
        choice_three,
        choice_four,
        actual_answer,
        asked_flag,
        point,
        url_question,
        url_answer,
        category,
        url_picture,
        archiveNote
      FROM questions;

   b. Clear existing questions:
      DELETE FROM questions;

   c. Insert imported rows:
      Insert only:
      - question_no
      - Stage_No
      - choice_one
      - choice_two
      - choice_three
      - choice_four
      - actual_answer
      - asked_flag
      - point
      - url_question
      - url_answer
      - category
      - url_picture

      Do not insert Id.

   COMMIT

6. On any error:
   - ROLLBACK
   - Return clear error
   - Show that import failed
   - Do not leave partial import

7. Return ImportResult:
   - archiveBatchId
   - existingRowsArchived
   - rowsDeleted
   - rowsInserted
   - extractionPath
   - database
   - table
   - startedAt
   - finishedAt

8. Renderer:
   - Add final confirmation step.
   - Show:
     - existing rows that will be archived
     - new rows that will be imported
     - archive batch id
     - archive note
     - extraction path
   - Add checkbox:
     "I understand the current questions table will be archived and cleared before importing this episode."
   - Import button disabled until checkbox is checked.
   - Button text:
     "Archive current DB load and import new episode"

9. After import:
   - Show success summary.
   - Show rows archived.
   - Show rows deleted.
   - Show rows inserted.
   - Show database and table.
   - Show extraction folder.

After completing:
- Summarize transaction safety.
- Summarize rollback behavior.
```

## Phase 9 Test Milestone

Use a test database first.

Pass criteria:

- Import is blocked without confirmation.
- Existing rows are copied to `questions_archive`.
- Existing rows are deleted from `questions`.
- New rows are inserted.
- `Id` is not inserted.
- `asked_flag` inserted as 0.
- On intentional failure, transaction rolls back.

Manual SQL checks after successful import:

```sql
SELECT COUNT(*) FROM questions;

SELECT Stage_No, COUNT(*)
FROM questions
GROUP BY Stage_No
ORDER BY Stage_No;

SELECT COUNT(*)
FROM questions_archive
WHERE archive_batch_id = '<batch-id>';
```

Manual SQL check for inserted paths:

```sql
SELECT url_question, url_answer, url_picture
FROM questions
LIMIT 5;
```

Expected:

- Paths should be absolute studio-PC paths.
- Paths should point inside the extraction folder.

---

# Phase 10 — Logging and Error Handling

```text
Add robust logging and consistent error handling.

Requirements:
1. Create logger in main process.
2. Write logs to Electron userData directory.
3. Log:
   - app start
   - selected zip path
   - package validation result
   - extraction start/success/failure
   - DB connection test
   - existing DB load summary
   - archive table creation
   - import start
   - archive batch id
   - import success
   - import failure
   - rollback result

4. Do not log DB password.
5. Do not expose sensitive secrets in renderer.
6. Local media paths can be logged for troubleshooting.
7. Add Help/Settings section:
   - show log file location
   - button to open logs folder

8. Standardize IPC response:
   - success
   - data
   - error
   - details

9. Renderer:
   - Display readable errors.
   - Avoid blank screens.
   - Add basic error boundary.

After completing:
- Summarize log location.
- Summarize IPC error format.
```

## Phase 10 Test Milestone

Pass criteria:

- Logs are written.
- Password is not logged.
- Failed DB connection logs useful error.
- Failed import logs rollback.
- UI shows readable error instead of crashing.

Manual check:

```text
Open logs folder from app.
Inspect latest log file.
```

---

# Phase 11 — Tests

```text
Add automated tests for importer business logic.

Use Vitest or another suitable test framework.

Prioritize pure logic and service tests.

Test areas:

1. Package validation:
   - missing manifest
   - missing questions.json
   - invalid JSON
   - missing required legacy columns
   - absolute path rejected
   - path traversal rejected
   - duplicate question_no in same Stage_No
   - missing media file

2. Extraction safety:
   - rejects zip slip
   - verifies extracted files
   - handles existing folder warning

3. Path rewriting:
   - relative path becomes absolute studio path
   - rewritten path remains inside extraction folder
   - Id is omitted
   - asked_flag forced to 0

4. Import plan:
   - archiveBatchId generated
   - incoming stage breakdown correct
   - preview rows created

5. DB SQL builders if separated:
   - archive insert uses correct columns
   - import insert excludes Id
   - clear uses DELETE FROM questions, not DROP or TRUNCATE

6. Confirmation:
   - executeImport rejects missing confirmation
   - executeImport rejects false confirmation

7. Manifest summary:
   - episode slug parsed
   - totals parsed

Avoid brittle UI tests unless already set up.

After completing:
- Summarize tests added.
- Tell me command to run tests.
```

## Phase 11 Test Milestone

Pass criteria:

```bash
npm test
```

passes.

At minimum, tests should cover:

```text
absolute path rejection
path traversal rejection
Id omission
asked_flag forced to 0
confirmation required before import
```

---

# Phase 12 — UI Polish and Operator Workflow

```text
Polish the importer UI for a studio operator.

Requirements:
1. Make the app step-based:
   - Step 1: Select Zip
   - Step 2: Validate Package
   - Step 3: Choose Extraction Folder
   - Step 4: MySQL Connection
   - Step 5: Existing DB Load
   - Step 6: Import Preview
   - Step 7: Confirm Archive + Clear + Import
   - Step 8: Result
   - Archive History

2. Show current step status:
   - pending
   - complete
   - error

3. Prevent skipping unsafe steps:
   - cannot import before valid zip
   - cannot import before extraction
   - cannot import before DB connection
   - cannot import before existing load summary
   - cannot import before confirmation

4. Make warnings obvious:
   - existing DB rows will be archived
   - existing DB rows will be cleared
   - live dashboard should preferably be closed during import

5. Add final pre-import checklist:
   - Package valid
   - Extraction folder ready
   - DB connection tested
   - Existing rows summarized
   - Archive table ready
   - User confirmed archive and clear

6. Show result clearly:
   - success/failure
   - rows archived
   - rows deleted
   - rows inserted
   - archive batch id
   - extraction path

7. Keep UI simple and reliable.
8. No unnecessary animations.
9. Inputs should have labels.
10. Use accessible contrast.

After completing:
- Summarize UI improvements.
```

## Phase 12 Test Milestone

Manual operator test:

```text
Start app.
Select valid zip.
Validate package.
Choose extraction folder.
Test DB connection.
View existing DB load.
Preview import.
Try importing without checkbox: should be blocked.
Check checkbox.
Import.
View result.
View archive history.
```

Pass criteria:

- Operator cannot accidentally overwrite DB.
- Every destructive action has clear warning and confirmation.

---

# Phase 13 — Windows Packaging

```text
Set up Windows packaging for LeyuTune Studio Importer.

Requirements:
1. Package as Windows desktop app.
2. App name:
   LeyuTune Studio Importer

3. Use Electron Forge or electron-builder.
4. Include:
   - Electron app
   - React renderer build
   - dotenv support
   - mysql2
   - zip library
   - required assets

5. App must store logs in Electron userData.
6. App must read .env from a practical location.
   Recommended:
   - first check app directory for .env
   - then userData directory
   - document this clearly

7. Add npm scripts:
   - package
   - make or dist

8. Do not bundle real DB credentials.
9. Include `.env.example`.
10. Add README packaging instructions.

After completing:
- Summarize packaging tool used.
- List build commands.
- List output folder.
```

## Phase 13 Test Milestone

Pass criteria on Windows:

- Installer/build succeeds.
- App launches after install.
- `.env` can be configured.
- DB connection works.
- Zip validation works.
- Import works against test DB.
- Logs are created.
- No real credentials are bundled.

Commands depend on packaging tool, for example:

```bash
npm run make
```

or:

```bash
npm run dist
```

---

# Phase 14 — Final QA Checklist

```text
Perform final QA and hardening.

Check:

1. App separation:
   - Studio Importer is separate.
   - Live dashboard app is untouched.
   - Producer App is untouched.

2. Package validation:
   - manifest.json required
   - db/questions.json required
   - media files required
   - absolute paths rejected
   - path traversal rejected
   - duplicate question_no within stage rejected

3. Extraction:
   - safe extraction only
   - zip slip blocked
   - default extraction path works
   - existing folder warning works

4. DB:
   - .env config works
   - MySQL connection test works
   - required columns verified
   - questions table assumed existing
   - archive table created if missing

5. Archive:
   - existing rows archived before clear
   - archive_batch_id generated
   - original Id preserved as original_Id
   - archive history visible

6. Import:
   - cannot import without confirmation
   - transaction used
   - rollback works on failure
   - DELETE FROM questions used
   - DROP TABLE not used
   - TRUNCATE TABLE not used
   - Id not inserted
   - asked_flag inserted as 0
   - media paths rewritten to absolute studio paths

7. UI:
   - clear step flow
   - no accidental destructive action
   - final confirmation required
   - readable success/failure report

8. Logs:
   - useful logs created
   - DB password not logged

9. README:
   - setup instructions
   - .env instructions
   - dev commands
   - packaging commands
   - operator workflow
   - archive behavior
   - safety warning to close live dashboard before import

Fix any issues found.

After QA:
- Summarize fixes.
- Provide final commands.
```

## Phase 14 Final Milestone

Final acceptance criteria:

```text
A studio operator can import a Producer App episode zip into MySQL without modifying the live dashboard app.

The importer:
- validates the zip
- extracts media safely
- rewrites paths
- tests DB connection
- shows existing DB load
- archives existing rows
- clears questions table only after confirmation
- inserts new rows
- shows result
- preserves archive history
```

---

# Suggested Manual End-to-End Test Script

Use a test database first.

## Setup

1. Install dependencies.

```bash
npm install
```

2. Create `.env`.

```bash
copy .env.example .env
```

3. Edit `.env` with studio/test MySQL credentials.

4. Start app.

```bash
npm run dev
```

## Seed Existing DB Load

Insert a few test rows into `questions` manually or through your existing app.

Then verify:

```sql
SELECT COUNT(*) FROM questions;
```

## Import Test

1. Select a valid Producer App export zip.
2. Confirm package validation passes.
3. Choose extraction folder.
4. Test DB connection.
5. Review existing DB load.
6. Review import preview.
7. Try clicking import without confirmation.
   - It should be blocked.
8. Check confirmation checkbox.
9. Click:

```text
Archive current DB load and import new episode
```

10. Verify success result.

## SQL Verification

```sql
SELECT COUNT(*) FROM questions;

SELECT Stage_No, COUNT(*)
FROM questions
GROUP BY Stage_No
ORDER BY Stage_No;

SELECT COUNT(*)
FROM questions_archive
WHERE archive_batch_id = '<batch-id>';

SELECT url_question, url_answer, url_picture
FROM questions
LIMIT 5;
```

Expected:

- New imported row count matches the zip.
- Archive row count matches previous DB row count.
- Media paths are absolute studio-PC paths.
- `asked_flag` is `0`.

---

# Notes for Future Enhancement

Optional later features:

1. Restore from archive batch.
2. Export archive batch as zip or JSON.
3. Import dry-run report.
4. Multi-episode library management.
5. Check whether live dashboard app is currently running.
6. Auto-launch live dashboard after import.
7. Password encryption for saved DB config.
8. Import audit report PDF.

Do not add these until the basic importer is stable.

---

# Recommended Cursor Execution Order

Use this order:

```text
0  Project Ground Rules
1  Scaffold
2  Shared Types
3  Zip Selection and Package Inspection
4  Extraction Path and Safe Extraction
5  MySQL Connection from .env
6  Existing DB Load Summary
7  Import Plan and Path Rewriting
8  Archive Table and Archive History
9  Confirmed Transactional Archive, Clear, and Import
10 Logging and Error Handling
11 Tests
12 UI Polish
13 Windows Packaging
14 Final QA
```

Run and test after every phase. Do not continue to the next phase until the milestone passes.
