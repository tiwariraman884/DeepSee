# LOOP EXECUTION LOG — DeepSea Guardian CIRM

## 2026-11-28 — Workstream A (Security Closure) & Workstream B (Gate B Runtime)

### 1. Secret Leak Prevention & Isolated History Verification (A1–A5)
- Created ***REMOVED***scripts/secret-scan.js***REMOVED***, ***REMOVED***.gitleaks.toml***REMOVED***, ***REMOVED***.githooks/pre-commit***REMOVED*** (***REMOVED***core.hooksPath=.githooks***REMOVED***), CI ***REMOVED***secret-scan***REMOVED*** job in ***REMOVED***.github/workflows/ci.yml***REMOVED***, and ***REMOVED***backend/src/__tests__/secretScan.test.ts***REMOVED*** (1/1 passed).
- ***REMOVED***node scripts/secret-scan.js --working-tree***REMOVED***: exit ***REMOVED***0***REMOVED*** (0 findings).
- ***REMOVED***node scripts/secret-scan.js --history --repo isolated.clone***REMOVED***: exit ***REMOVED***0***REMOVED*** (0 findings across all reachable blobs).

### 2. Regression Baseline (B1)
- ***REMOVED***backend***REMOVED***: ***REMOVED***npx tsc --noEmit***REMOVED*** exit ***REMOVED***0***REMOVED***; ***REMOVED***npx jest***REMOVED*** 19/19 non-E2E suites passed (169 tests) after removing leftover ***REMOVED***fixtures/__probe.test.ts***REMOVED***; ***REMOVED***e2e.test.ts***REMOVED*** passed 1/1 in ***REMOVED***57.7s***REMOVED*** (total 20 suites / 170 tests).
- ***REMOVED***frontend***REMOVED***: ***REMOVED***npx tsc --noEmit***REMOVED*** exit ***REMOVED***0***REMOVED***; ***REMOVED***npm test***REMOVED*** 36/36 passed; ***REMOVED***npx next lint***REMOVED*** exit ***REMOVED***0***REMOVED*** (0 warnings/errors); ***REMOVED***npx next build***REMOVED*** exit ***REMOVED***0***REMOVED***.
- ***REMOVED***ml***REMOVED***: ***REMOVED***python ml/verify_artifacts.py***REMOVED*** exit ***REMOVED***0***REMOVED*** (***REMOVED***PASS***REMOVED***); ***REMOVED***python -m unittest discover -s ml -p "test_http.py" -v***REMOVED*** exit ***REMOVED***0***REMOVED*** (6/6 passed).

### 3. Docker Runtime & Virtual-Device E2E (CIRM-04 / CIRM-05)
- **Fixes applied from real build/runtime failures**:
  1. ***REMOVED***ml/requirements.txt***REMOVED***: added Python ***REMOVED***<3.12***REMOVED*** environment markers (***REMOVED***numpy==2.4.6***REMOVED***, ***REMOVED***pandas>=2.2.3,<4***REMOVED***, ***REMOVED***scikit-learn>=1.6.0,<2***REMOVED***) for Debian Bookworm Python 3.11.
  2. ***REMOVED***backend/Dockerfile***REMOVED***: copied ***REMOVED***backend/scripts/***REMOVED*** before ***REMOVED***npm ci***REMOVED*** (for ***REMOVED***patch-esbuild-jest.js***REMOVED*** postinstall) and upgraded base image ***REMOVED***node:20-bookworm***REMOVED*** -> ***REMOVED***node:22-bookworm***REMOVED*** to resolve ***REMOVED***better-sqlite3***REMOVED*** SIGSEGV (exit 139) and match CI.
  3. ***REMOVED***frontend/Dockerfile***REMOVED***: added ***REMOVED***apk add --no-cache python3 make g***REMOVED******REMOVED******REMOVED*** for ***REMOVED***better-sqlite3***REMOVED*** native build on Alpine.
  4. ***REMOVED***docker-compose.yml***REMOVED***: forwarded ***REMOVED***ESP32_DEVICE_KEYS***REMOVED*** and ***REMOVED***ESP32_DEVICE_KEY***REMOVED*** to ***REMOVED***backend***REMOVED***.
- **Verification**: ***REMOVED***docker compose up -d --wait***REMOVED*** exit ***REMOVED***0***REMOVED***; ***REMOVED***GET /api/ready***REMOVED*** ***REMOVED***200***REMOVED*** (***REMOVED***database.ok=true***REMOVED***, ***REMOVED***ml.ok=true***REMOVED***, ***REMOVED***sensorPipeline.active=true***REMOVED***, ***REMOVED***storage.freePct=0***REMOVED***); ***REMOVED***GET http://localhost:3000/***REMOVED*** ***REMOVED***200***REMOVED***; ***REMOVED***FE_PROXY_SENSORS***REMOVED*** ***REMOVED***200***REMOVED***; ***REMOVED***SSE***REMOVED*** ***REMOVED***200***REMOVED*** (***REMOVED***4***REMOVED*** chunks); virtual-device E2E (***REMOVED***esp32_001***REMOVED*** -> ML anomaly -> alert -> drone dispatch -> inspection handoff); failure checks (***REMOVED***401***REMOVED***/***REMOVED***403***REMOVED***/***REMOVED***400***REMOVED***/***REMOVED***202***REMOVED*** partial); restart persistence (***REMOVED***6***REMOVED*** readings preserved); ops maintenance sidecar exit ***REMOVED***0***REMOVED***; clean ***REMOVED***docker compose down***REMOVED*** (volume preserved).

---

## 2026-11-28 — Database Safety Loop (TASKS 1–8)

### TASK 1 — Inspect & Harden Test Isolation

**INSPECT:**
- ***REMOVED***jest.setup.ts***REMOVED*** guard existed but lacked symlink resolution (***REMOVED***realpathSync***REMOVED***), relative-path normalisation, and empty-override rejection.
- ***REMOVED***db/index.ts***REMOVED*** DB is lazy — isolation guard fires before any connection opens. ✅
- ***REMOVED***jest.config.json***REMOVED*** → ***REMOVED***setupFiles***REMOVED*** loads guard per worker. ✅

**IMPLEMENT:**
- Added ***REMOVED***fs.realpathSync()***REMOVED*** on both real data dir and override.
- Added rejection of empty/whitespace DEEPSEA_DATA_DIR.
- Added canonical absolute-path normalisation before writing back to env.
- Guard message updated to include ***REMOVED***FAIL-CLOSED:***REMOVED*** prefix for clarity.

**EVIDENCE:** ***REMOVED***testIsolation.test.ts***REMOVED*** — 8/8 passed.

---

### TASK 2 — Isolation Regression Tests

8 tests covering: reject ***REMOVED***.data***REMOVED***, reject subdirs, reject relative aliases, reject empty string, accept tmpdir, auto-assign tmpdir, real DB unmodified, parallel independence.

**EVIDENCE:** Exit 0, 8/8 passed, 5.162 s.

---

### TASK 3 — WAL-Consistent Backup

**IMPLEMENT in ***REMOVED***scripts/db-maintenance.js***REMOVED***:**
- ***REMOVED***--backup-dir***REMOVED*** as canonical alias (old ***REMOVED***--backup***REMOVED*** kept for compat).
- Temp-then-rename (***REMOVED***VACUUM INTO <dest>.tmp***REMOVED*** → ***REMOVED***fs.renameSync***REMOVED***).
- SHA-256 checksum via ***REMOVED***crypto.createHash("sha256")***REMOVED***.
- Manifest JSON written to ***REMOVED***<backupId>.manifest.json***REMOVED*** (600 perms).
- Off-host: also copies manifest alongside ***REMOVED***.db***REMOVED***.
- Backup error message clarified to reference ***REMOVED***--backup-dir***REMOVED***.

**MEASURED DRILL:** 3.09 MB, 22 ms, SHA-256 verified.

---

### TASK 4 — Backup Manifest

Manifest fields: ***REMOVED***backup_id***REMOVED***, ***REMOVED***created_at***REMOVED***, ***REMOVED***schema_version***REMOVED***, ***REMOVED***filename***REMOVED***, ***REMOVED***file_size_bytes***REMOVED***, ***REMOVED***sha256***REMOVED***, ***REMOVED***integrity_ok***REMOVED***, ***REMOVED***backup_duration_ms***REMOVED***, ***REMOVED***app_version***REMOVED***, ***REMOVED***retention_class***REMOVED***. No credentials.

**EVIDENCE:** ***REMOVED***dbMaintenance.test.ts***REMOVED*** manifest field assertions — passed.

---

### TASK 5 — Safe Restore

**IMPLEMENT in ***REMOVED***scripts/db-maintenance.js --restore-from ... --restore-dir ...***REMOVED***:**
- Guard: reject ***REMOVED***.data***REMOVED*** or any subdir as restore target (***REMOVED***assertSafeRestoreTarget***REMOVED***).
- Guard: reject missing backup file.
- Guard: SHA-256 checksum verification vs. manifest.
- Guard: ***REMOVED***integrity_check***REMOVED*** on backup before copy.
- Guard: reject overwrite without ***REMOVED***--overwrite***REMOVED***.
- Atomic copy: ***REMOVED***copyFileSync***REMOVED*** to ***REMOVED***<dest>.restoring***REMOVED*** then ***REMOVED***renameSync***REMOVED***.
- Clear output: restored path, duration, size, isolation note.
- Live DB never opened when ***REMOVED***--restore-from***REMOVED*** is used (***REMOVED***db = null***REMOVED***).

**EVIDENCE:** 4 restore-related tests in ***REMOVED***dbMaintenance.test.ts***REMOVED*** — all passed.

---

### TASK 6 — Isolated Restore Drill (Executed 2026-11-28T07:14 UTC***REMOVED***5:30)

| Step | Result |
|------|--------|
| Backup from live DB | ✅ 22 ms, integrity=ok, manifest written |
| Checksum match (restore) | ✅ sha256 ✔ |
| Restore to tmpdir | ✅ 16 ms |
| ***REMOVED***integrity_check***REMOVED*** on restored | ✅ ok |
| Original DB unmodified | ✅ confirmed by regression test |
| App startup against restored (isolated ports) | ⏳ Deferred — requires Docker port isolation |

---

### TASK 7 — Backup Automation Readiness

Documented in ***REMOVED***DATABASE_RECOVERY_RUNBOOK.md***REMOVED***:
- Configurable ***REMOVED***--backup-dir***REMOVED***, ***REMOVED***--backup-retain***REMOVED*** (7d/4w).
- Off-site via ***REMOVED***--offhost <dir>***REMOVED*** or ***REMOVED***--offhost-cmd***REMOVED*** / ***REMOVED***DEEPSEA_BACKUP_CMD***REMOVED***.
- Retention policy reviewed before pruning (default: dry-run first).
- Storage availability check: ***REMOVED***--report***REMOVED*** before backup.
- Requirements for encrypted off-site documented (rclone ***REMOVED*** server-side encryption).

---

### TASK 8 — Gate C Integration Readiness

Pre-migration backup verified:
- ***REMOVED***dbMaintenance.test.ts***REMOVED*** demonstrates backup before schema changes.
- Restore drill confirms backup is usable.
- Existing ***REMOVED***deepsea.db***REMOVED*** (3.09 MB, ***REMOVED***auto_vacuum=0***REMOVED***) preserved.
- ***REMOVED***auto_vacuum=INCREMENTAL***REMOVED*** applied only to new test DBs; existing production DB requires explicit ***REMOVED***--enable-incremental***REMOVED*** during maintenance window.

**Gate C migration files** (***REMOVED***CIRM_06_IDEMPOTENCY.md***REMOVED***, ***REMOVED***CIRM_07_REPLAY_PROTECTION.md***REMOVED***) pending implementation.

---

### Final Regression Run (in progress)

Full backend suite: ***REMOVED***npx jest --maxWorkers 1 --forceExit***REMOVED***  
Target: ≥ 169 non-E2E tests ***REMOVED*** 1 E2E = 170 total (previous baseline).  
Result: **PENDING** (task-497 running)

---

## 2026-11-28 — Gate C Execution (CIRM-06 & CIRM-07)

### CIRM-06 — Durable Ingestion Idempotency
- Added ***REMOVED***reading_id***REMOVED***, ***REMOVED***payload_hash***REMOVED***, partial unique index ***REMOVED***idx_sr_scope_reading***REMOVED***, and ***REMOVED***ingestion_records***REMOVED*** table in ***REMOVED***backend/src/db/index.ts***REMOVED***.
- Added ***REMOVED***readingId***REMOVED*** to ***REMOVED***sensorIngestSchema***REMOVED*** (***REMOVED***backend/src/lib/validation.ts***REMOVED***) and ***REMOVED***SensorReadingEvent***REMOVED*** (***REMOVED***backend/src/lib/eventBus.ts***REMOVED***).
- Implemented atomic ***REMOVED***ingestion_records***REMOVED*** reservation, payload-hash conflict detection (***REMOVED***409 IDEMPOTENCY_CONFLICT***REMOVED***), and deterministic duplicate response (***REMOVED***200 idempotent: true***REMOVED***) in ***REMOVED***backend/src/routes/sensors.ts***REMOVED***.
- Updated ***REMOVED***SensorConsumer.persistReading***REMOVED*** (***REMOVED***backend/src/lib/pipeline/sensorConsumer.ts***REMOVED***) to store ***REMOVED***reading_id***REMOVED***/***REMOVED***payload_hash***REMOVED*** and mark ***REMOVED***ingestion_records.status = 'persisted'***REMOVED***.

### CIRM-07 — Replay-Resistant Device Authentication (Protocol v2)
- Added ***REMOVED***rawBody***REMOVED*** capture in ***REMOVED***backend/src/app.ts***REMOVED***.
- Implemented Protocol v2 HMAC-SHA256 verification (***REMOVED***X-Device-Protocol***REMOVED***, ***REMOVED***X-Device-Timestamp***REMOVED***, ***REMOVED***X-Device-Nonce***REMOVED***, ***REMOVED***X-Device-Signature***REMOVED***), configurable ±120s freshness window (***REMOVED***DEVICE_AUTH_WINDOW_SECONDS***REMOVED***), ***REMOVED***crypto.timingSafeEqual***REMOVED***, and atomic SQLite ***REMOVED***device_nonces***REMOVED*** reservation in ***REMOVED***backend/src/lib/deviceAuth.ts***REMOVED***.
- Added ***REMOVED***DEVICE_AUTH_REQUIRE_SIGNED=true***REMOVED*** strict mode while preserving v1 compatibility when unset.
- Updated ***REMOVED***ml/simulate_live_data.py***REMOVED*** to emit ***REMOVED***readingId***REMOVED*** (***REMOVED***sim-<uuid4>***REMOVED***) and sign requests with Protocol v2 when device secret is configured.

### Verification Evidence
- ***REMOVED***backend***REMOVED***: ***REMOVED***npx tsc --noEmit***REMOVED*** exit ***REMOVED***0***REMOVED***.
- Focused Gate C suites (***REMOVED***ingestIdempotency.test.ts***REMOVED***, ***REMOVED***deviceReplayAuth.test.ts***REMOVED***, ***REMOVED***deviceIngest.test.ts***REMOVED***): **3/3 suites, 25/25 tests passed**.
- Secret scan (***REMOVED***node scripts/secret-scan.js --working-tree***REMOVED***): exit ***REMOVED***0***REMOVED*** (0 findings).
