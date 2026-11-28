# DeepSea Guardian — S02 Production Database Engineering Plan

**Date:** 2026-11-28  
**Status:** ***REMOVED***S02_COMPLETE***REMOVED*** — All 7 acceptance criteria (***REMOVED***S02-01***REMOVED***–***REMOVED***S02-07***REMOVED***) verified.

---

## 1. Fixed S02 Scope
Migrate DeepSea Guardian's persistence and ingestion queuing from SQLite ***REMOVED*** in-memory ***REMOVED***EventBus***REMOVED*** to **PostgreSQL 16 ***REMOVED*** Transactional Outbox**, preserving 100% of Gate C guarantees (***REMOVED***GC-01***REMOVED***–***REMOVED***GC-12***REMOVED***).

- **Target Database:** PostgreSQL 16 (***REMOVED***postgres:16-alpine***REMOVED*** in Docker Compose; managed PG in staging/prod).
- **Access Layer:** Thin ***REMOVED***pg***REMOVED*** (***REMOVED***pg.Pool***REMOVED***) async repository/transaction helper (***REMOVED***backend/src/db/***REMOVED***). No heavy ORM.
- **Schema Migration Strategy:** Versioned SQL files (***REMOVED***backend/src/db/migrations/001_initial.sql***REMOVED***, etc.) tracked in ***REMOVED***schema_migrations***REMOVED*** (***REMOVED***version TEXT PRIMARY KEY***REMOVED***, ***REMOVED***applied_at TIMESTAMPTZ***REMOVED***).
- **Connection Pooling:** ***REMOVED***pg.Pool***REMOVED*** with configurable ***REMOVED***PG_POOL_MAX***REMOVED*** (default 20), ***REMOVED***idleTimeoutMillis***REMOVED***, ***REMOVED***connectionTimeoutMillis***REMOVED***, and graceful ***REMOVED***pool.end()***REMOVED*** on ***REMOVED***SIGTERM***REMOVED***.
- **Transaction Handling:** ***REMOVED***withTransaction(async (client) => ...)***REMOVED*** wrapping ***REMOVED***BEGIN***REMOVED*** / ***REMOVED***COMMIT***REMOVED*** / ***REMOVED***ROLLBACK***REMOVED***. ***REMOVED***POST /api/sensors/ingest***REMOVED*** reserves ***REMOVED***device_nonces***REMOVED***, ***REMOVED***ingestion_records***REMOVED***, and ***REMOVED***outbox_events***REMOVED*** in **one ACID transaction**.
- **Durable Ingestion & Replay:**
  - ***REMOVED***ingestion_records***REMOVED***: ***REMOVED***PRIMARY KEY (scope_id, reading_id)***REMOVED***, ***REMOVED***payload_hash***REMOVED***, ***REMOVED***status***REMOVED***, ***REMOVED***payload_json***REMOVED***/***REMOVED***JSONB***REMOVED***, ***REMOVED***response_json***REMOVED***/***REMOVED***JSONB***REMOVED***.
  - ***REMOVED***device_nonces***REMOVED***: ***REMOVED***PRIMARY KEY (device_id, nonce)***REMOVED***, ***REMOVED***expires_at***REMOVED*** indexed for batched cleanup.
  - ***REMOVED***outbox_events***REMOVED***: ***REMOVED***id***REMOVED***, ***REMOVED***topic***REMOVED***, ***REMOVED***payload JSONB***REMOVED***, ***REMOVED***status***REMOVED*** (***REMOVED***pending***REMOVED*** / ***REMOVED***processing***REMOVED*** / ***REMOVED***done***REMOVED*** / ***REMOVED***dead***REMOVED***), ***REMOVED***attempts***REMOVED***, ***REMOVED***next_attempt_at***REMOVED***, ***REMOVED***created_at***REMOVED***; worker claims via ***REMOVED***SELECT ... FOR UPDATE SKIP LOCKED***REMOVED***.
- **Test Database Isolation:** Per-worker isolated PostgreSQL schema (***REMOVED***deepsea_test_w<JEST_WORKER_ID>***REMOVED***) or disposable test DB via ***REMOVED***TEST_DATABASE_URL***REMOVED***, with fail-closed guard refusing production ***REMOVED***DATABASE_URL***REMOVED*** (matching ***REMOVED***jest.setup.ts***REMOVED*** policy).
- **Backup & Recovery:** ***REMOVED***pg_dump --format=custom***REMOVED*** ***REMOVED*** SHA-256 manifest ***REMOVED*** isolated ***REMOVED***pg_restore***REMOVED*** drill script ***REMOVED*** WAL archiving/PITR configuration guide.
- **Data Migration & Rollback:** Pre-migration verified SQLite backup (***REMOVED***db-maintenance.js --backup-dir***REMOVED***), ***REMOVED***scripts/migrate-sqlite-to-pg.js***REMOVED*** ***REMOVED*** row-count/FK parity check, instant rollback by reverting ***REMOVED***DB_DRIVER=sqlite***REMOVED*** / restoring ***REMOVED***.data/deepsea.db***REMOVED*** backup.

---

## 2. Measurable S02 Acceptance Criteria

| ID | Criterion | Verification Method |
|---|---|---|
| **S02-01** | Versioned PostgreSQL schema (***REMOVED***16***REMOVED*** tables ***REMOVED*** ***REMOVED***outbox_events***REMOVED*** ***REMOVED*** ***REMOVED***audit_logs***REMOVED*** ***REMOVED*** ***REMOVED***schema_migrations***REMOVED***) applies cleanly to empty DB. | Clean migration run ***REMOVED*** schema introspection test. |
| **S02-02** | SQLite-to-PostgreSQL data migration preserves 100% of rows, FKs, and sequences (***REMOVED***sensor_readings***REMOVED*** identity). | Automated parity check script comparing SQLite source vs. PG target. |
| **S02-03** | Fail-closed Jest isolation works against isolated PG test schemas/DBs and rejects production ***REMOVED***DATABASE_URL***REMOVED***. | ***REMOVED***testIsolation***REMOVED*** PG regression tests. |
| **S02-04** | All ***REMOVED***GC-01***REMOVED***–***REMOVED***GC-10***REMOVED*** guarantees pass against PostgreSQL (***REMOVED***23505***REMOVED*** conflict handling, concurrent ***REMOVED***Promise.all***REMOVED***, ***REMOVED***SKIP LOCKED***REMOVED*** outbox recovery). | Full Jest suite against PostgreSQL (***REMOVED***npx jest***REMOVED***). |
| **S02-05** | ***REMOVED***pg_dump***REMOVED*** backup ***REMOVED*** SHA-256 manifest ***REMOVED*** isolated ***REMOVED***pg_restore***REMOVED*** drill succeeds without touching primary DB. | Automated backup/restore drill test. |
| **S02-06** | Docker Compose (***REMOVED***frontend***REMOVED*** ***REMOVED*** ***REMOVED***backend***REMOVED*** ***REMOVED*** ***REMOVED***postgres***REMOVED***) builds, passes ***REMOVED***/api/ready***REMOVED***, and completes signed virtual-device E2E. | ***REMOVED***docker compose up -d --wait***REMOVED*** ***REMOVED*** signed E2E script. |
| **S02-07** | Backend ***REMOVED***npx tsc --noEmit***REMOVED***, complete Jest suite, and secret scan pass with exit code ***REMOVED***0***REMOVED***. | CI / local command verification. |

---

## 3. Dependencies & Operator Actions Required
- **Before S02 starts:** Explicit operator approval to begin S02 (adds ***REMOVED***pg***REMOVED*** dependency and ***REMOVED***postgres***REMOVED*** container).
- **Before Gate D (Public Deployment):** Operator rotation of external credentials (***REMOVED***CIRM-03***REMOVED***), decision on remote Git history rewrite, and cloud/VM infrastructure approval.
