# Controlled Database Cutover Runbook (`FPC-013`)

## 1. Database Modes & Fail-Closed Production Guard
- **Primary Production Mode:** PostgreSQL 16 (`pg.Pool`) via `DATABASE_URL` or `PGHOST`/`DB_DRIVER=postgres` ([adapter.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/db/adapter.ts)).
- **SQLite Compatibility:** Preserved for local development/tests (`DB_DRIVER=sqlite`).
- **Fail-Closed Production Guard:** `initDatabase()` in `adapter.ts` throws immediately when `NODE_ENV=production` without PostgreSQL (`FAIL_CLOSED_OK: Production requires PostgreSQL (DATABASE_URL or PGHOST); silent SQLite fallback is disabled`).

## 2. Rehearsed SQLite → PostgreSQL Cutover (`2026-11-29`)
1. Freeze writes on source SQLite, verify integrity, and run read-only migration:
   ```bash
   DATABASE_URL=postgresql://... node scripts/migrate-sqlite-to-pg.js --sqlite <path> --report-json <report.json>
   ```
2. **Observed Isolated Rehearsal:** `16/16` tables `parityOk: true`, `fkIntegrityOk: true`, `sensorMatch: true`, `rejected: []`, `durationMs: 279 ms`, `exit 0`.
3. Switch application env to `DATABASE_URL` (PostgreSQL 16), start stack, and verify `/api/ready` (`driver=postgres`, `migrationsApplied=5`), auth, Protocol v2 ingest, outbox `done`, and incident PDF.
4. **Fresh Install vs Cutover:** A greenfield production install initializes migrations `001`–`005` directly on PostgreSQL 16 without running `migrate-sqlite-to-pg.js`.

## 3. Rollback & Forward-Recovery Policy
- **Unsafe Rollback Warning:** Switching `DATABASE_URL` back to an older SQLite/pre-cutover DB **loses post-cutover writes**.
- **Forward Recovery:** Take an encrypted PG snapshot (`pg-backup-restore.js --encrypt`) + WAL archive before cutover; for post-cutover defects, deploy the compatible previous backend image tag (`deepsea-s10-backend` / `deepsea-fpc-backend`) against the **same** PostgreSQL 16 database or restore forward via PITR (`1,739 ms` verified in S10).
- **Status:** `FPC-013` remains **`OPEN` (`OPERATOR_DEPENDENT`)** until executed in the operator maintenance window.

## 4. RFPC-B Applicability & Post-Cutover Write-Preservation Drill (`2026-11-30`)

- **Production Migration Applicability:** No live production SQLite database exists (`deepsea.db` / `.data/` are local development artifacts). For a greenfield PostgreSQL 16 deployment, `migrate-sqlite-to-pg.js` is **`NOT_APPLICABLE`** (proposed for operator approval); for any staging SQLite promotion, `migrate-sqlite-to-pg.js` applies.
- **Isolated 6-Step Write-Preservation Drill (`deepsea-rfpcb-pg`):**
  1. Seeded SQLite pre-cutover DB (`rfpcb_s1`, `pre-reading-1`, `pre-reading-2`).
  2. Migrated into PG16 `deepsea_cutover` (`MIGRATE_EXIT=0`, `16/16` tables `parityOk: true`, `fkIntegrityOk: true`, `103 ms`).
  3. Wrote post-cutover PG rows (`post-reading-1`, `post-reading-2` in `sensor_readings`; `rfpcb:post-1`, `rfpcb:post-2` in `outbox_events`).
  4. Executed forward-recovery: encrypted backup + off-site transfer (`BACKUP_OFFSITE_EXIT=0`, `sha256: ee8b45f5...`) and restore into `deepsea_recovered` (`FORWARD_RESTORE_EXIT=0`, `453 ms`).
  5. Verified **all 4 readings** (`pre-reading-1/2`, `post-reading-1/2`) and **both post-cutover outbox events** (`status=done`) preserved in `deepsea_recovered`.
