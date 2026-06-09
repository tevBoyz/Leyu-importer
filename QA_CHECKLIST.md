# Final QA Checklist — LeyuTune Studio Importer

Verified during implementation (automated / build):

| Area | Status | Notes |
|------|--------|-------|
| App separation | Pass | Standalone repo; no live dashboard or Producer changes |
| TypeScript build | Pass | `npm run build` succeeds |
| Unit tests | Pass | `npm test` — 20 tests |
| Package validation logic | Pass | manifest, questions.json, paths, duplicates, media |
| Zip-slip protection | Pass | `isZipSlipEntry` test + extraction guard |
| Path rewriting | Pass | relative → absolute; Id omitted; asked_flag = 0 |
| Confirmation guards | Pass | executeImport rejects missing/false confirmation |
| SQL safety | Pass | DELETE not TRUNCATE/DROP; archive before clear |
| IPC isolation | Pass | contextIsolation, preload bridge only |
| Logging | Pass | userData/logs; password redaction in logger |
| Windows packaging | Pass | `npm run dist` produces NSIS installer |

Requires manual verification on studio machine:

| Area | Action |
|------|--------|
| MySQL connection | Copy `.env.example` → `.env`, run app, Test Connection |
| Valid Producer zip | Select zip, validate, extract |
| Existing DB load | Confirm counts match SQL |
| Import blocked without checkbox | Click import without checkbox — must stay disabled |
| Full import | Use **test database** first; verify archive + new rows via SQL |
| Live dashboard | Confirm it still reads imported questions unchanged |

## SQL verification after import

```sql
SELECT COUNT(*) FROM questions;

SELECT Stage_No, COUNT(*) FROM questions GROUP BY Stage_No ORDER BY Stage_No;

SELECT COUNT(*) FROM questions_archive WHERE archive_batch_id = '<batch-id>';

SELECT url_question, url_answer, url_picture FROM questions LIMIT 5;
```

Expected: absolute studio paths, `asked_flag = 0`, archive row count = previous DB count.
