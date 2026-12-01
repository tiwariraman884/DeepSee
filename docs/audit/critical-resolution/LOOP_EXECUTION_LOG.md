# LOOP EXECUTION LOG — DeepSea Guardian CIRM

## 2026-11-28 — Workstream A (Security Closure) & Workstream B (Gate B Runtime)

### 1. Secret Leak Prevention & Isolated History Verification (A1–A5)
- Created `scripts/secret-scan.js`, `.gitleaks.toml`, `.githooks/pre-commit` (`core.hooksPath=.githooks`), CI `secret-scan` job in `.github/workflows/ci.yml`, and `backend/src/__tests__/secretScan.test.ts` (1/1 passed).
- `node scripts/secret-scan.js --working-tree`: exit `0` (0 findings).
- `node scripts/secret-scan.js --history --repo isolated.clone`: exit `0` (0 findings across all reachable blobs).

### 2. Regression Baseline (B1)
- `backend`: `npx tsc --noEmit` exit `0`; `npx jest` 19/19 non-E2E suites passed (169 tests) after removing leftover `fixtures/__probe.test.ts`; `e2e.test.ts` passed 1/1 in `57.7s` (total 20 suites / 170 tests).
- `frontend`: `npx tsc --noEmit` exit `0`; `npm test` 36/36 passed; `npx next lint` exit `0` (0 warnings/errors); `npx next build` exit `0`.
- `ml`: `python ml/verify_artifacts.py` exit `0` (`PASS`); `python -m unittest discover -s ml -p "test_http.py" -v` exit `0` (6/6 passed).

### 3. Docker Runtime & Virtual-Device E2E (CIRM-04 / CIRM-05)
- **Fixes applied from real build/runtime failures**:
  1. `ml/requirements.txt`: added Python `<3.12` environment markers (`numpy==2.4.6`, `pandas>=2.2.3,<4`, `scikit-learn>=1.6.0,<2`) for Debian Bookworm Python 3.11.
  2. `backend/Dockerfile`: copied `backend/scripts/` before `npm ci` (for `patch-esbuild-jest.js` postinstall) and upgraded base image `node:20-bookworm` -> `node:22-bookworm` to resolve `better-sqlite3` SIGSEGV (exit 139) and match CI.
  3. `frontend/Dockerfile`: added `apk add --no-cache python3 make g++` for `better-sqlite3` native build on Alpine.
  4. `docker-compose.yml`: forwarded `ESP32_DEVICE_KEYS` and `ESP32_DEVICE_KEY` to `backend`.
- **Verification**: `docker compose up -d --wait` exit `0`; `GET /api/ready` `200` (`database.ok=true`, `ml.ok=true`, `sensorPipeline.active=true`, `storage.freePct=0`); `GET http://localhost:3000/` `200`; `FE_PROXY_SENSORS` `200`; `SSE` `200` (`4` chunks); virtual-device E2E (`esp32_001` -> ML anomaly -> alert -> drone dispatch -> inspection handoff); failure checks (`401`/`403`/`400`/`202` partial); restart persistence (`6` readings preserved); ops maintenance sidecar exit `0`; clean `docker compose down` (volume preserved).

---

## 2026-11-28 — Database Safety Loop (TASKS 1–8)

### TASK 1 — Inspect & Harden Test Isolation

**INSPECT:**
- `jest.setup.ts` guard existed but lacked symlink resolution (`realpathSync`), relative-path normalisation, and empty-override rejection.
- `db/index.ts` DB is lazy — isolation guard fires before any connection opens. ✅
- `jest.config.json` → `setupFiles` loads guard per worker. ✅

**IMPLEMENT:**
- Added `fs.realpathSync()` on both real data dir and override.
- Added rejection of empty/whitespace DEEPSEA_DATA_DIR.
- Added canonical absolute-path normalisation before writing back to env.
- Guard message updated to include `FAIL-CLOSED:` prefix for clarity.

**EVIDENCE:** `testIsolation.test.ts` — 8/8 passed.

---

### TASK 2 — Isolation Regression Tests

8 tests covering: reject `.data`, reject subdirs, reject relative aliases, reject empty string, accept tmpdir, auto-assign tmpdir, real DB unmodified, parallel independence.

**EVIDENCE:** Exit 0, 8/8 passed, 5.162 s.

---

### TASK 3 — WAL-Consistent Backup

**IMPLEMENT in `scripts/db-maintenance.js`:**
- `--backup-dir` as canonical alias (old `--backup` kept for compat).
- Temp-then-rename (`VACUUM INTO <dest>.tmp` → `fs.renameSync`).
- SHA-256 checksum via `crypto.createHash("sha256")`.
- Manifest JSON written to `<backupId>.manifest.json` (600 perms).
- Off-host: also copies manifest alongside `.db`.
- Backup error message clarified to reference `--backup-dir`.

**MEASURED DRILL:** 3.09 MB, 22 ms, SHA-256 verified.

---

### TASK 4 — Backup Manifest

Manifest fields: `backup_id`, `created_at`, `schema_version`, `filename`, `file_size_bytes`, `sha256`, `integrity_ok`, `backup_duration_ms`, `app_version`, `retention_class`. No credentials.

**EVIDENCE:** `dbMaintenance.test.ts` manifest field assertions — passed.

---

### TASK 5 — Safe Restore

**IMPLEMENT in `scripts/db-maintenance.js --restore-from ... --restore-dir ...`:**
- Guard: reject `.data` or any subdir as restore target (`assertSafeRestoreTarget`).
- Guard: reject missing backup file.
- Guard: SHA-256 checksum verification vs. manifest.
- Guard: `integrity_check` on backup before copy.
- Guard: reject overwrite without `--overwrite`.
- Atomic copy: `copyFileSync` to `<dest>.restoring` then `renameSync`.
- Clear output: restored path, duration, size, isolation note.
- Live DB never opened when `--restore-from` is used (`db = null`).

**EVIDENCE:** 4 restore-related tests in `dbMaintenance.test.ts` — all passed.

---

### TASK 6 — Isolated Restore Drill (Executed 2026-11-28T07:14 UTC+5:30)

| Step | Result |
|------|--------|
| Backup from live DB | ✅ 22 ms, integrity=ok, manifest written |
| Checksum match (restore) | ✅ sha256 ✔ |
| Restore to tmpdir | ✅ 16 ms |
| `integrity_check` on restored | ✅ ok |
| Original DB unmodified | ✅ confirmed by regression test |
| App startup against restored (isolated ports) | ⏳ Deferred — requires Docker port isolation |

---

### TASK 7 — Backup Automation Readiness

Documented in `DATABASE_RECOVERY_RUNBOOK.md`:
- Configurable `--backup-dir`, `--backup-retain` (7d/4w).
- Off-site via `--offhost <dir>` or `--offhost-cmd` / `DEEPSEA_BACKUP_CMD`.
- Retention policy reviewed before pruning (default: dry-run first).
- Storage availability check: `--report` before backup.
- Requirements for encrypted off-site documented (rclone + server-side encryption).

---

### TASK 8 — Gate C Integration Readiness

Pre-migration backup verified:
- `dbMaintenance.test.ts` demonstrates backup before schema changes.
- Restore drill confirms backup is usable.
- Existing `deepsea.db` (3.09 MB, `auto_vacuum=0`) preserved.
- `auto_vacuum=INCREMENTAL` applied only to new test DBs; existing production DB requires explicit `--enable-incremental` during maintenance window.

**Gate C migration files** (`CIRM_06_IDEMPOTENCY.md`, `CIRM_07_REPLAY_PROTECTION.md`) pending implementation.

---

### Final Regression Run (in progress)

Full backend suite: `npx jest --maxWorkers 1 --forceExit`  
Target: ≥ 169 non-E2E tests + 1 E2E = 170 total (previous baseline).  
Result: **PENDING** (task-497 running)

---

## 2026-11-28 — Gate C Execution (CIRM-06 & CIRM-07)

### CIRM-06 — Durable Ingestion Idempotency
- Added `reading_id`, `payload_hash`, partial unique index `idx_sr_scope_reading`, and `ingestion_records` table in `backend/src/db/index.ts`.
- Added `readingId` to `sensorIngestSchema` (`backend/src/lib/validation.ts`) and `SensorReadingEvent` (`backend/src/lib/eventBus.ts`).
- Implemented atomic `ingestion_records` reservation, payload-hash conflict detection (`409 IDEMPOTENCY_CONFLICT`), and deterministic duplicate response (`200 idempotent: true`) in `backend/src/routes/sensors.ts`.
- Updated `SensorConsumer.persistReading` (`backend/src/lib/pipeline/sensorConsumer.ts`) to store `reading_id`/`payload_hash` and mark `ingestion_records.status = 'persisted'`.

### CIRM-07 — Replay-Resistant Device Authentication (Protocol v2)
- Added `rawBody` capture in `backend/src/app.ts`.
- Implemented Protocol v2 HMAC-SHA256 verification (`X-Device-Protocol`, `X-Device-Timestamp`, `X-Device-Nonce`, `X-Device-Signature`), configurable ±120s freshness window (`DEVICE_AUTH_WINDOW_SECONDS`), `crypto.timingSafeEqual`, and atomic SQLite `device_nonces` reservation in `backend/src/lib/deviceAuth.ts`.
- Added `DEVICE_AUTH_REQUIRE_SIGNED=true` strict mode while preserving v1 compatibility when unset.
- Updated `ml/simulate_live_data.py` to emit `readingId` (`sim-<uuid4>`) and sign requests with Protocol v2 when device secret is configured.

### Verification Evidence
- `backend`: `npx tsc --noEmit` exit `0`.
- Focused Gate C suites (`ingestIdempotency.test.ts`, `deviceReplayAuth.test.ts`, `deviceIngest.test.ts`): **3/3 suites, 25/25 tests passed**.
- Secret scan (`node scripts/secret-scan.js --working-tree`): exit `0` (0 findings).
