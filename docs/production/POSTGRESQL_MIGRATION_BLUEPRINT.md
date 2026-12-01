# DeepSea Guardian — PostgreSQL Migration Blueprint (S02)

**Date:** 2026-11-28  
**Status:** Blueprint complete (`S01-09`); **NOT executed in S01**.

---

## 1. Current SQLite Inventory (`backend/src/db/index.ts`)

| Table | Primary Key | Foreign Keys / Unique Constraints | Key Indexes |
|---|---|---|---|
| `users` | `id TEXT` | `email TEXT UNIQUE COLLATE NOCASE` | PK + unique email |
| `user_settings` | `user_id TEXT` | FK `users(id) ON DELETE CASCADE` | PK |
| `pollution_events` | `id TEXT` | `CHECK` on `severity`, `trend`, `status` | `idx_poll_severity`, `region`, `status`, `type` |
| `drones` | `id TEXT` | `CHECK` on `status`, `battery` | `idx_drones_status`, `region` |
| `missions` | `id TEXT` | `CHECK` on `status`, `progress` | `idx_missions_status`, `drone_id` |
| `sensors` | `id TEXT` | `CHECK` on `type`, `status` | `idx_sensors_type`, `status` |
| `sensor_readings` | `id INTEGER AUTOINCREMENT` | FK `sensors(id) ON DELETE CASCADE`; partial unique `(COALESCE(device_id, sensor_id), reading_id) WHERE reading_id IS NOT NULL` | `idx_sr_sensor`, `idx_sr_time`, `idx_sr_sensor_time_cov`, `idx_sr_scope_reading` |
| `species` | `id TEXT` | `CHECK` on `category`, `conservation`, `population_trend`, `threat_level` | `idx_species_status`, `category`, `region` |
| `alerts` | `id TEXT` | `CHECK` on `type` | `idx_alerts_resolved`, `type`, `ts` |
| `reports` | `id TEXT` | — | PK |
| `drone_inspections` | `id TEXT` | `CHECK` on `phase`, `progress` | `idx_insp_phase`, `drone`, `started` |
| `inspection_evidence` | `id TEXT` | FK `drone_inspections(id) ON DELETE CASCADE` | `idx_evidence_insp`, `idx_evidence_frame` |
| `vision_frames` | `id TEXT` | — | `idx_vision_frames_inspection`, `captured`, `source` |
| `incident_reports` | `id TEXT` | `inspection_id TEXT NOT NULL UNIQUE` | `idx_incident_reports_inspection`, `generated` |
| `ingestion_records` | `(scope_id, reading_id)` | Composite PK `(scope_id, reading_id)` | `idx_ingestion_records_created` |
| `device_nonces` | `(device_id, nonce)` | Composite PK `(device_id, nonce)` | `idx_device_nonces_expires` |

- **Views / Triggers:** None currently defined.
- **Access Pattern:** Synchronous `better-sqlite3` / `node:sqlite` `.prepare(...).get() / .all() / .run()` across `backend/src/routes/*.ts` and `backend/src/lib/pipeline/*.ts`.

---

## 2. SQLite-to-PostgreSQL Compatibility Mapping

| Area | Current SQLite | Target PostgreSQL 16 |
|---|---|---|
| **Driver / Access** | `node:sqlite` / `better-sqlite3` (sync) | `pg` (`pg.Pool`, async) behind thin repository/query adapter (no heavy ORM) |
| **Booleans** | `INTEGER (0/1)` (`online`, `read`, `resolved`, `ml_ready`) | `BOOLEAN` (or `SMALLINT` during transition; prefer `BOOLEAN`) |
| **Timestamps** | `TEXT` (`datetime('now')` / ISO-8601) | `TIMESTAMPTZ` (`now()`) |
| **JSON blobs** | `TEXT` (`last_reading_json`, `route_json`, `report_json`, `settings_json`) | `JSONB` (typed/validated at boundary) |
| **Auto-increment IDs** | `INTEGER PRIMARY KEY AUTOINCREMENT` (`sensor_readings.id`) | `BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY` |
| **Case-insensitive email** | `COLLATE NOCASE` | `CITEXT` or `LOWER(email)` unique index |
| **Upserts / Ignores** | `INSERT OR IGNORE` | `INSERT ... ON CONFLICT DO NOTHING` |
| **Partial Unique Index** | `idx_sr_scope_reading` (`WHERE reading_id IS NOT NULL`) | Supported identically in PostgreSQL |
| **Random sampling** | `ORDER BY RANDOM() LIMIT 1` (`sensors.ts`) | `ORDER BY random() LIMIT 1` |
| **Job claiming** | Startup `recoverQueuedIngestions()` | `outbox_events` with `SELECT ... FOR UPDATE SKIP LOCKED` |
| **Schema versioning** | Inline `CREATE IF NOT EXISTS` + `try/catch ALTER` | Versioned SQL files + `schema_migrations` ledger table |
| **Test isolation** | `mkdtempSync` SQLite file per worker | Isolated per-worker schema or disposable test database in PG (`TEST_DATABASE_URL`) |

---

## 3. Access Technology Evaluation

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **Thin `pg` Pool + Typed SQL Repositories** | Zero ORM lock-in, preserves exact SQL transparency, minimal diff on 14 routes, explicit transactions (`BEGIN`/`COMMIT`/`ROLLBACK`) | Converting sync `.prepare()` calls to `async/await` across callers | **RECOMMENDED** |
| **Query Builder (Knex/Kysely)** | Type-safe SQL composition | Extra abstraction layer for ~40 straightforward queries | Optional later |
| **Full ORM (Prisma/TypeORM)** | Auto-generated migrations | Heavy runtime, friction with partial unique indexes, `SKIP LOCKED`, and existing SQL | **NOT RECOMMENDED** |

---

## 4. Ten-Stage S02 Migration Blueprint

1. **Database Abstraction Assessment:** Introduce async repository/query helpers and `schema_migrations` tracking while keeping existing SQLite behavior green.
2. **PostgreSQL Development Service:** Add `postgres:16-alpine` service + healthcheck in `docker-compose.yml` (dev/S02 profile).
3. **Versioned Target Schema:** Author `001_initial.sql` (all 16 tables + `outbox_events` + `audit_logs`) with strict constraints and indexes.
4. **Compatibility Changes:** Convert routes, `SensorConsumer`, `DroneDispatcher`, `InspectionSimulator`, `deviceAuth`, and `sensors.ts` from sync DB calls to async `pg` transactions (`BEGIN` -> nonce + `ingestion_records` + `outbox_events` -> `COMMIT`).
5. **Existing Data Export & Import:** Write idempotent SQLite -> PostgreSQL migration script (`scripts/migrate-sqlite-to-pg.js`) preserving IDs, timestamps, and `sensor_readings` sequence (`setval`).
6. **Data Integrity Verification:** Row-count, FK, checksum/spot-check parity report between SQLite source and PostgreSQL target.
7. **Transaction & Concurrency Verification:** Test `SKIP LOCKED` outbox workers, `23505` unique violation handling (`IDEMPOTENCY_CONFLICT`, `REPLAY_DETECTED`), and pool exhaustion limits.
8. **Gate C Regression Tests on PostgreSQL:** Re-run `GC-01` through `GC-12` against PostgreSQL (never claim SQLite test passes prove PG).
9. **Isolated Application Integration Testing:** Full Docker Compose (`frontend` + `backend` + `postgres`) signed virtual-device E2E.
10. **Controlled Migration & Rollback Planning:** Pre-migration verified SQLite backup (`db-maintenance.js`), maintenance-window cutover, and instant rollback to SQLite + backed-up `.data/deepsea.db` if verification fails.
