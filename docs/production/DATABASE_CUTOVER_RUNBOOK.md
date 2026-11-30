# Controlled Database Cutover Runbook (***REMOVED***FPC-013***REMOVED***)

## 1. Database Modes & Fail-Closed Production Guard
- **Primary Production Mode:** PostgreSQL 16 (***REMOVED***pg.Pool***REMOVED***) via ***REMOVED***DATABASE_URL***REMOVED*** or ***REMOVED***PGHOST***REMOVED***/***REMOVED***DB_DRIVER=postgres***REMOVED*** ([adapter.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/db/adapter.ts)).
- **SQLite Compatibility:** Preserved for local development/tests (***REMOVED***DB_DRIVER=sqlite***REMOVED***).
- **Fail-Closed Production Guard:** ***REMOVED***initDatabase()***REMOVED*** in ***REMOVED***adapter.ts***REMOVED*** throws immediately when ***REMOVED***NODE_ENV=production***REMOVED*** without PostgreSQL (***REMOVED***FAIL_CLOSED_OK: Production requires PostgreSQL (DATABASE_URL or PGHOST); silent SQLite fallback is disabled***REMOVED***).

## 2. Rehearsed SQLite → PostgreSQL Cutover (***REMOVED***2026-11-29***REMOVED***)
1. Freeze writes on source SQLite, verify integrity, and run read-only migration:
   ***REMOVED******REMOVED******REMOVED***bash
   DATABASE_URL=postgresql://... node scripts/migrate-sqlite-to-pg.js --sqlite <path> --report-json <report.json>
   ***REMOVED******REMOVED******REMOVED***
2. **Observed Isolated Rehearsal:** ***REMOVED***16/16***REMOVED*** tables ***REMOVED***parityOk: true***REMOVED***, ***REMOVED***fkIntegrityOk: true***REMOVED***, ***REMOVED***sensorMatch: true***REMOVED***, ***REMOVED***rejected: []***REMOVED***, ***REMOVED***durationMs: 279 ms***REMOVED***, ***REMOVED***exit 0***REMOVED***.
3. Switch application env to ***REMOVED***DATABASE_URL***REMOVED*** (PostgreSQL 16), start stack, and verify ***REMOVED***/api/ready***REMOVED*** (***REMOVED***driver=postgres***REMOVED***, ***REMOVED***migrationsApplied=5***REMOVED***), auth, Protocol v2 ingest, outbox ***REMOVED***done***REMOVED***, and incident PDF.
4. **Fresh Install vs Cutover:** A greenfield production install initializes migrations ***REMOVED***001***REMOVED***–***REMOVED***005***REMOVED*** directly on PostgreSQL 16 without running ***REMOVED***migrate-sqlite-to-pg.js***REMOVED***.

## 3. Rollback & Forward-Recovery Policy
- **Unsafe Rollback Warning:** Switching ***REMOVED***DATABASE_URL***REMOVED*** back to an older SQLite/pre-cutover DB **loses post-cutover writes**.
- **Forward Recovery:** Take an encrypted PG snapshot (***REMOVED***pg-backup-restore.js --encrypt***REMOVED***) ***REMOVED*** WAL archive before cutover; for post-cutover defects, deploy the compatible previous backend image tag (***REMOVED***deepsea-s10-backend***REMOVED*** / ***REMOVED***deepsea-fpc-backend***REMOVED***) against the **same** PostgreSQL 16 database or restore forward via PITR (***REMOVED***1,739 ms***REMOVED*** verified in S10).
- **Status:** ***REMOVED***FPC-013***REMOVED*** remains *****REMOVED***OPEN***REMOVED*** (***REMOVED***OPERATOR_DEPENDENT***REMOVED***)** until executed in the operator maintenance window.

## 4. RFPC-B Applicability & Post-Cutover Write-Preservation Drill (***REMOVED***2026-11-30***REMOVED***)

- **Production Migration Applicability:** No live production SQLite database exists (***REMOVED***deepsea.db***REMOVED*** / ***REMOVED***.data/***REMOVED*** are local development artifacts). For a greenfield PostgreSQL 16 deployment, ***REMOVED***migrate-sqlite-to-pg.js***REMOVED*** is *****REMOVED***NOT_APPLICABLE***REMOVED***** (proposed for operator approval); for any staging SQLite promotion, ***REMOVED***migrate-sqlite-to-pg.js***REMOVED*** applies.
- **Isolated 6-Step Write-Preservation Drill (***REMOVED***deepsea-rfpcb-pg***REMOVED***):**
  1. Seeded SQLite pre-cutover DB (***REMOVED***rfpcb_s1***REMOVED***, ***REMOVED***pre-reading-1***REMOVED***, ***REMOVED***pre-reading-2***REMOVED***).
  2. Migrated into PG16 ***REMOVED***deepsea_cutover***REMOVED*** (***REMOVED***MIGRATE_EXIT=0***REMOVED***, ***REMOVED***16/16***REMOVED*** tables ***REMOVED***parityOk: true***REMOVED***, ***REMOVED***fkIntegrityOk: true***REMOVED***, ***REMOVED***103 ms***REMOVED***).
  3. Wrote post-cutover PG rows (***REMOVED***post-reading-1***REMOVED***, ***REMOVED***post-reading-2***REMOVED*** in ***REMOVED***sensor_readings***REMOVED***; ***REMOVED***rfpcb:post-1***REMOVED***, ***REMOVED***rfpcb:post-2***REMOVED*** in ***REMOVED***outbox_events***REMOVED***).
  4. Executed forward-recovery: encrypted backup ***REMOVED*** off-site transfer (***REMOVED***BACKUP_OFFSITE_EXIT=0***REMOVED***, ***REMOVED***sha256: ee8b45f5...***REMOVED***) and restore into ***REMOVED***deepsea_recovered***REMOVED*** (***REMOVED***FORWARD_RESTORE_EXIT=0***REMOVED***, ***REMOVED***453 ms***REMOVED***).
  5. Verified **all 4 readings** (***REMOVED***pre-reading-1/2***REMOVED***, ***REMOVED***post-reading-1/2***REMOVED***) and **both post-cutover outbox events** (***REMOVED***status=done***REMOVED***) preserved in ***REMOVED***deepsea_recovered***REMOVED***.
