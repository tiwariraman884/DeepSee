# DeepSea Guardian — S02 Production Database Engineering Plan

**Date:** 2026-11-28  
**Status:** `S02_COMPLETE` — All 7 acceptance criteria (`S02-01`–`S02-07`) verified.

---

## 1. Fixed S02 Scope
Migrate DeepSea Guardian's persistence and ingestion queuing from SQLite + in-memory `EventBus` to **PostgreSQL 16 + Transactional Outbox**, preserving 100% of Gate C guarantees (`GC-01`–`GC-12`).

- **Target Database:** PostgreSQL 16 (`postgres:16-alpine` in Docker Compose; managed PG in staging/prod).
- **Access Layer:** Thin `pg` (`pg.Pool`) async repository/transaction helper (`backend/src/db/`). No heavy ORM.
- **Schema Migration Strategy:** Versioned SQL files (`backend/src/db/migrations/001_initial.sql`, etc.) tracked in `schema_migrations` (`version TEXT PRIMARY KEY`, `applied_at TIMESTAMPTZ`).
- **Connection Pooling:** `pg.Pool` with configurable `PG_POOL_MAX` (default 20), `idleTimeoutMillis`, `connectionTimeoutMillis`, and graceful `pool.end()` on `SIGTERM`.
- **Transaction Handling:** `withTransaction(async (client) => ...)` wrapping `BEGIN` / `COMMIT` / `ROLLBACK`. `POST /api/sensors/ingest` reserves `device_nonces`, `ingestion_records`, and `outbox_events` in **one ACID transaction**.
- **Durable Ingestion & Replay:**
  - `ingestion_records`: `PRIMARY KEY (scope_id, reading_id)`, `payload_hash`, `status`, `payload_json`/`JSONB`, `response_json`/`JSONB`.
  - `device_nonces`: `PRIMARY KEY (device_id, nonce)`, `expires_at` indexed for batched cleanup.
  - `outbox_events`: `id`, `topic`, `payload JSONB`, `status` (`pending` / `processing` / `done` / `dead`), `attempts`, `next_attempt_at`, `created_at`; worker claims via `SELECT ... FOR UPDATE SKIP LOCKED`.
- **Test Database Isolation:** Per-worker isolated PostgreSQL schema (`deepsea_test_w<JEST_WORKER_ID>`) or disposable test DB via `TEST_DATABASE_URL`, with fail-closed guard refusing production `DATABASE_URL` (matching `jest.setup.ts` policy).
- **Backup & Recovery:** `pg_dump --format=custom` + SHA-256 manifest + isolated `pg_restore` drill script + WAL archiving/PITR configuration guide.
- **Data Migration & Rollback:** Pre-migration verified SQLite backup (`db-maintenance.js --backup-dir`), `scripts/migrate-sqlite-to-pg.js` + row-count/FK parity check, instant rollback by reverting `DB_DRIVER=sqlite` / restoring `.data/deepsea.db` backup.

---

## 2. Measurable S02 Acceptance Criteria

| ID | Criterion | Verification Method |
|---|---|---|
| **S02-01** | Versioned PostgreSQL schema (`16` tables + `outbox_events` + `audit_logs` + `schema_migrations`) applies cleanly to empty DB. | Clean migration run + schema introspection test. |
| **S02-02** | SQLite-to-PostgreSQL data migration preserves 100% of rows, FKs, and sequences (`sensor_readings` identity). | Automated parity check script comparing SQLite source vs. PG target. |
| **S02-03** | Fail-closed Jest isolation works against isolated PG test schemas/DBs and rejects production `DATABASE_URL`. | `testIsolation` PG regression tests. |
| **S02-04** | All `GC-01`–`GC-10` guarantees pass against PostgreSQL (`23505` conflict handling, concurrent `Promise.all`, `SKIP LOCKED` outbox recovery). | Full Jest suite against PostgreSQL (`npx jest`). |
| **S02-05** | `pg_dump` backup + SHA-256 manifest + isolated `pg_restore` drill succeeds without touching primary DB. | Automated backup/restore drill test. |
| **S02-06** | Docker Compose (`frontend` + `backend` + `postgres`) builds, passes `/api/ready`, and completes signed virtual-device E2E. | `docker compose up -d --wait` + signed E2E script. |
| **S02-07** | Backend `npx tsc --noEmit`, complete Jest suite, and secret scan pass with exit code `0`. | CI / local command verification. |

---

## 3. Dependencies & Operator Actions Required
- **Before S02 starts:** Explicit operator approval to begin S02 (adds `pg` dependency and `postgres` container).
- **Before Gate D (Public Deployment):** Operator rotation of external credentials (`CIRM-03`), decision on remote Git history rewrite, and cloud/VM infrastructure approval.
