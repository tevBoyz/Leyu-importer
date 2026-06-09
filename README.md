# LeyuTune Studio Importer

A **separate** Windows desktop app that imports Producer App episode export zips into the existing live MySQL database used by the LeyuTune / Gameshow v1 dashboard.

This app is **not** the Producer App and **does not modify** the existing Studio / Live Dashboard App. The live dashboard continues reading questions from MySQL exactly as it does today.

## Purpose

On the studio/show computer, an operator can:

1. Select a Producer export zip (`LeyuTune_Episode_<episode-slug>.zip`)
2. Validate package structure and media references
3. Extract episode files to a local folder (default: `C:\LeyuTune\Episodes\<episode-slug>`)
4. Connect to the live MySQL `questions` database
5. Review the current DB load and incoming episode summary
6. **After explicit confirmation**, archive existing rows, clear `questions`, and import new rows in a single transaction

## Database Assumptions

The importer assumes the following already exist (created and used by the live app):

- **Database:** `questions`
- **Table:** `questions`

Required columns:

| Column | Description |
|--------|-------------|
| `Id` | Auto-increment primary key (not inserted by importer) |
| `question_no` | Question number within stage |
| `Stage_No` | Stage number |
| `choice_one` … `choice_four` | Answer choices |
| `actual_answer` | Correct answer |
| `asked_flag` | Import always sets `0` |
| `point` | Point value |
| `url_question` | Absolute path to question audio |
| `url_answer` | Absolute path to answer audio |
| `category` | Category label |
| `url_picture` | Absolute path to image |

The importer creates `questions_archive` if it does not exist.

## Producer Export Zip Structure

```text
LeyuTune_Episode_<episode-slug>.zip
  manifest.json
  db/questions.json
  music/questions/*.mp3
  music/answers/*.mp3
  images/*.jpg
```

Exported `questions.json` uses **relative** media paths. The importer rewrites them to absolute studio paths before insert, e.g.:

```text
music/questions/stage1_q001.mp3
  → C:\LeyuTune\Episodes\episode-slug\music\questions\stage1_q001.mp3
```

## Operator Workflow

1. **Select Zip** — choose a Producer export zip
2. **Validate Package** — inspect manifest and questions without extracting
3. **Choose Extraction Folder** — confirm episode root and extract safely
4. **MySQL Connection** — test connection using `.env` credentials
5. **Existing DB Load** — view current row count and stage breakdown
6. **Import Preview** — review rewritten paths and archive batch id
7. **Confirm Archive + Clear + Import** — checkbox required; destructive step
8. **Result** — success/failure summary
9. **Archive History** — view past archive batches

## Safety Rules

**No overwrite before confirmation.** The importer must never delete, truncate, or replace existing `questions` rows without explicit user confirmation.

Before any destructive DB change:

1. Connect to MySQL
2. Read and display current `questions` load
3. Show incoming episode summary
4. Create or verify `questions_archive`
5. Require explicit confirmation (checkbox)
6. Archive existing rows to `questions_archive`
7. `DELETE FROM questions` (never `TRUNCATE` or `DROP`)
8. Insert new rows (omit `Id`, force `asked_flag = 0`)
9. Commit in a transaction; `ROLLBACK` on failure

**Close the live dashboard** before importing to avoid conflicts.

Only safe pre-confirmation writes: `CREATE TABLE IF NOT EXISTS questions_archive`.

## Environment Configuration

Copy `.env.example` to `.env` and add real credentials:

```bash
copy .env.example .env
```

```env
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=
MYSQL_DATABASE=questions
DEFAULT_EPISODE_ROOT=C:\LeyuTune\Episodes
IMPORTER_LOG_LEVEL=info
```

Never commit `.env`. For packaged builds, place `.env` in the app directory or userData folder (see Packaging).

## Development

**Requirements:** Node 22, npm

```bash
npm install
npm run dev
```

Other commands:

```bash
npm run build    # Type-check and build
npm test         # Run Vitest unit tests
npm run dist     # Package Windows installer
```

## Packaging

The app is packaged with **electron-builder** as **LeyuTune Studio Importer**.

```bash
npm run dist
```

On Windows, if packaging fails with a symbolic-link privilege error during code-sign tool extraction, run:

```powershell
$env:CSC_IDENTITY_AUTO_DISCOVERY='false'
npm run dist
```

Output is in `release/`:

- `LeyuTune Studio Importer Setup 1.0.0.exe` — NSIS installer
- `win-unpacked/` — portable unpacked build

Include `.env.example` with the distribution; operators copy it to `.env` with real credentials.

**.env resolution order:**

1. Application directory (next to the executable)
2. Electron `userData` directory

Logs are written to Electron `userData/logs/`.

## Archive Behavior

Each import generates a unique `archive_batch_id`, e.g. `archive_2026-06-07_153012_episode-slug`.

Existing rows are copied to `questions_archive` with `original_Id` preserving the legacy `Id`. Archive history is viewable in the app.

## Stack

- Electron + React + TypeScript + Vite
- mysql2 (no Prisma)
- adm-zip
- dotenv
- Vitest
