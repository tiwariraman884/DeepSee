# DeepSea Guardian — PostgreSQL Migration Blueprint (S02)

**Date:** 2026-11-28  
**Status:** Blueprint complete (***REMOVED***S01-09***REMOVED***); **NOT executed in S01**.

---

## 1. Current SQLite Inventory (***REMOVED***backend/src/db/index.ts***REMOVED***)

| Table | Primary Key | Foreign Keys / Unique Constraints | Key Indexes |
|---|---|---|---|
| ***REMOVED***users***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | ***REMOVED***email TEXT UNIQUE COLLATE NOCASE***REMOVED*** | PK ***REMOVED*** unique email |
| ***REMOVED***user_settings***REMOVED*** | ***REMOVED***user_id TEXT***REMOVED*** | FK ***REMOVED***users(id) ON DELETE CASCADE***REMOVED*** | PK |
| ***REMOVED***pollution_events***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | ***REMOVED***CHECK***REMOVED*** on ***REMOVED***severity***REMOVED***, ***REMOVED***trend***REMOVED***, ***REMOVED***status***REMOVED*** | ***REMOVED***idx_poll_severity***REMOVED***, ***REMOVED***region***REMOVED***, ***REMOVED***status***REMOVED***, ***REMOVED***type***REMOVED*** |
| ***REMOVED***drones***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | ***REMOVED***CHECK***REMOVED*** on ***REMOVED***status***REMOVED***, ***REMOVED***battery***REMOVED*** | ***REMOVED***idx_drones_status***REMOVED***, ***REMOVED***region***REMOVED*** |
| ***REMOVED***missions***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | ***REMOVED***CHECK***REMOVED*** on ***REMOVED***status***REMOVED***, ***REMOVED***progress***REMOVED*** | ***REMOVED***idx_missions_status***REMOVED***, ***REMOVED***drone_id***REMOVED*** |
| ***REMOVED***sensors***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | ***REMOVED***CHECK***REMOVED*** on ***REMOVED***type***REMOVED***, ***REMOVED***status***REMOVED*** | ***REMOVED***idx_sensors_type***REMOVED***, ***REMOVED***status***REMOVED*** |
| ***REMOVED***sensor_readings***REMOVED*** | ***REMOVED***id INTEGER AUTOINCREMENT***REMOVED*** | FK ***REMOVED***sensors(id) ON DELETE CASCADE***REMOVED***; partial unique ***REMOVED***(COALESCE(device_id, sensor_id), reading_id) WHERE reading_id IS NOT NULL***REMOVED*** | ***REMOVED***idx_sr_sensor***REMOVED***, ***REMOVED***idx_sr_time***REMOVED***, ***REMOVED***idx_sr_sensor_time_cov***REMOVED***, ***REMOVED***idx_sr_scope_reading***REMOVED*** |
| ***REMOVED***species***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | ***REMOVED***CHECK***REMOVED*** on ***REMOVED***category***REMOVED***, ***REMOVED***conservation***REMOVED***, ***REMOVED***population_trend***REMOVED***, ***REMOVED***threat_level***REMOVED*** | ***REMOVED***idx_species_status***REMOVED***, ***REMOVED***category***REMOVED***, ***REMOVED***region***REMOVED*** |
| ***REMOVED***alerts***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | ***REMOVED***CHECK***REMOVED*** on ***REMOVED***type***REMOVED*** | ***REMOVED***idx_alerts_resolved***REMOVED***, ***REMOVED***type***REMOVED***, ***REMOVED***ts***REMOVED*** |
| ***REMOVED***reports***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | — | PK |
| ***REMOVED***drone_inspections***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | ***REMOVED***CHECK***REMOVED*** on ***REMOVED***phase***REMOVED***, ***REMOVED***progress***REMOVED*** | ***REMOVED***idx_insp_phase***REMOVED***, ***REMOVED***drone***REMOVED***, ***REMOVED***started***REMOVED*** |
| ***REMOVED***inspection_evidence***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | FK ***REMOVED***drone_inspections(id) ON DELETE CASCADE***REMOVED*** | ***REMOVED***idx_evidence_insp***REMOVED***, ***REMOVED***idx_evidence_frame***REMOVED*** |
| ***REMOVED***vision_frames***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | — | ***REMOVED***idx_vision_frames_inspection***REMOVED***, ***REMOVED***captured***REMOVED***, ***REMOVED***source***REMOVED*** |
| ***REMOVED***incident_reports***REMOVED*** | ***REMOVED***id TEXT***REMOVED*** | ***REMOVED***inspection_id TEXT NOT NULL UNIQUE***REMOVED*** | ***REMOVED***idx_incident_reports_inspection***REMOVED***, ***REMOVED***generated***REMOVED*** |
| ***REMOVED***ingestion_records***REMOVED*** | ***REMOVED***(scope_id, reading_id)***REMOVED*** | Composite PK ***REMOVED***(scope_id, reading_id)***REMOVED*** | ***REMOVED***idx_ingestion_records_created***REMOVED*** |
| ***REMOVED***device_nonces***REMOVED*** | ***REMOVED***(device_id, nonce)***REMOVED*** | Composite PK ***REMOVED***(device_id, nonce)***REMOVED*** | ***REMOVED***idx_device_nonces_expires***REMOVED*** |

- **Views / Triggers:** None currently defined.
- **Access Pattern:** Synchronous ***REMOVED***better-sqlite3***REMOVED*** / ***REMOVED***node:sqlite***REMOVED*** ***REMOVED***.prepare(...).get() / .all() / .run()***REMOVED*** across ***REMOVED***backend/src/routes/*.ts***REMOVED*** and ***REMOVED***backend/src/lib/pipeline/*.ts***REMOVED***.

---

## 2. SQLite-to-PostgreSQL Compatibility Mapping

| Area | Current SQLite | Target PostgreSQL 16 |
|---|---|---|
| **Driver / Access** | ***REMOVED***node:sqlite***REMOVED*** / ***REMOVED***better-sqlite3***REMOVED*** (sync) | ***REMOVED***pg***REMOVED*** (***REMOVED***pg.Pool***REMOVED***, async) behind thin repository/query adapter (no heavy ORM) |
| **Booleans** | ***REMOVED***INTEGER (0/1)***REMOVED*** (***REMOVED***online***REMOVED***, ***REMOVED***read***REMOVED***, ***REMOVED***resolved***REMOVED***, ***REMOVED***ml_ready***REMOVED***) | ***REMOVED***BOOLEAN***REMOVED*** (or ***REMOVED***SMALLINT***REMOVED*** during transition; prefer ***REMOVED***BOOLEAN***REMOVED***) |
| **Timestamps** | ***REMOVED***TEXT***REMOVED*** (***REMOVED***datetime('now')***REMOVED*** / ISO-8601) | ***REMOVED***TIMESTAMPTZ***REMOVED*** (***REMOVED***now()***REMOVED***) |
| **JSON blobs** | ***REMOVED***TEXT***REMOVED*** (***REMOVED***last_reading_json***REMOVED***, ***REMOVED***route_json***REMOVED***, ***REMOVED***report_json***REMOVED***, ***REMOVED***settings_json***REMOVED***) | ***REMOVED***JSONB***REMOVED*** (typed/validated at boundary) |
| **Auto-increment IDs** | ***REMOVED***INTEGER PRIMARY KEY AUTOINCREMENT***REMOVED*** (***REMOVED***sensor_readings.id***REMOVED***) | ***REMOVED***BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY***REMOVED*** |
| **Case-insensitive email** | ***REMOVED***COLLATE NOCASE***REMOVED*** | ***REMOVED***CITEXT***REMOVED*** or ***REMOVED***LOWER(email)***REMOVED*** unique index |
| **Upserts / Ignores** | ***REMOVED***INSERT OR IGNORE***REMOVED*** | ***REMOVED***INSERT ... ON CONFLICT DO NOTHING***REMOVED*** |
| **Partial Unique Index** | ***REMOVED***idx_sr_scope_reading***REMOVED*** (***REMOVED***WHERE reading_id IS NOT NULL***REMOVED***) | Supported identically in PostgreSQL |
| **Random sampling** | ***REMOVED***ORDER BY RANDOM() LIMIT 1***REMOVED*** (***REMOVED***sensors.ts***REMOVED***) | ***REMOVED***ORDER BY random() LIMIT 1***REMOVED*** |
| **Job claiming** | Startup ***REMOVED***recoverQueuedIngestions()***REMOVED*** | ***REMOVED***outbox_events***REMOVED*** with ***REMOVED***SELECT ... FOR UPDATE SKIP LOCKED***REMOVED*** |
| **Schema versioning** | Inline ***REMOVED***CREATE IF NOT EXISTS***REMOVED*** ***REMOVED*** ***REMOVED***try/catch ALTER***REMOVED*** | Versioned SQL files ***REMOVED*** ***REMOVED***schema_migrations***REMOVED*** ledger table |
| **Test isolation** | ***REMOVED***mkdtempSync***REMOVED*** SQLite file per worker | Isolated per-worker schema or disposable test database in PG (***REMOVED***TEST_DATABASE_URL***REMOVED***) |

---

## 3. Access Technology Evaluation

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **Thin ***REMOVED***pg***REMOVED*** Pool ***REMOVED*** Typed SQL Repositories** | Zero ORM lock-in, preserves exact SQL transparency, minimal diff on 14 routes, explicit transactions (***REMOVED***BEGIN***REMOVED***/***REMOVED***COMMIT***REMOVED***/***REMOVED***ROLLBACK***REMOVED***) | Converting sync ***REMOVED***.prepare()***REMOVED*** calls to ***REMOVED***async/await***REMOVED*** across callers | **RECOMMENDED** |
| **Query Builder (Knex/Kysely)** | Type-safe SQL composition | Extra abstraction layer for ~40 straightforward queries | Optional later |
| **Full ORM (Prisma/TypeORM)** | Auto-generated migrations | Heavy runtime, friction with partial unique indexes, ***REMOVED***SKIP LOCKED***REMOVED***, and existing SQL | **NOT RECOMMENDED** |

---

## 4. Ten-Stage S02 Migration Blueprint

1. **Database Abstraction Assessment:** Introduce async repository/query helpers and ***REMOVED***schema_migrations***REMOVED*** tracking while keeping existing SQLite behavior green.
2. **PostgreSQL Development Service:** Add ***REMOVED***postgres:16-alpine***REMOVED*** service ***REMOVED*** healthcheck in ***REMOVED***docker-compose.yml***REMOVED*** (dev/S02 profile).
3. **Versioned Target Schema:** Author ***REMOVED***001_initial.sql***REMOVED*** (all 16 tables ***REMOVED*** ***REMOVED***outbox_events***REMOVED*** ***REMOVED*** ***REMOVED***audit_logs***REMOVED***) with strict constraints and indexes.
4. **Compatibility Changes:** Convert routes, ***REMOVED***SensorConsumer***REMOVED***, ***REMOVED***DroneDispatcher***REMOVED***, ***REMOVED***InspectionSimulator***REMOVED***, ***REMOVED***deviceAuth***REMOVED***, and ***REMOVED***sensors.ts***REMOVED*** from sync DB calls to async ***REMOVED***pg***REMOVED*** transactions (***REMOVED***BEGIN***REMOVED*** -> nonce ***REMOVED*** ***REMOVED***ingestion_records***REMOVED*** ***REMOVED*** ***REMOVED***outbox_events***REMOVED*** -> ***REMOVED***COMMIT***REMOVED***).
5. **Existing Data Export & Import:** Write idempotent SQLite -> PostgreSQL migration script (***REMOVED***scripts/migrate-sqlite-to-pg.js***REMOVED***) preserving IDs, timestamps, and ***REMOVED***sensor_readings***REMOVED*** sequence (***REMOVED***setval***REMOVED***).
6. **Data Integrity Verification:** Row-count, FK, checksum/spot-check parity report between SQLite source and PostgreSQL target.
7. **Transaction & Concurrency Verification:** Test ***REMOVED***SKIP LOCKED***REMOVED*** outbox workers, ***REMOVED***23505***REMOVED*** unique violation handling (***REMOVED***IDEMPOTENCY_CONFLICT***REMOVED***, ***REMOVED***REPLAY_DETECTED***REMOVED***), and pool exhaustion limits.
8. **Gate C Regression Tests on PostgreSQL:** Re-run ***REMOVED***GC-01***REMOVED*** through ***REMOVED***GC-12***REMOVED*** against PostgreSQL (never claim SQLite test passes prove PG).
9. **Isolated Application Integration Testing:** Full Docker Compose (***REMOVED***frontend***REMOVED*** ***REMOVED*** ***REMOVED***backend***REMOVED*** ***REMOVED*** ***REMOVED***postgres***REMOVED***) signed virtual-device E2E.
10. **Controlled Migration & Rollback Planning:** Pre-migration verified SQLite backup (***REMOVED***db-maintenance.js***REMOVED***), maintenance-window cutover, and instant rollback to SQLite ***REMOVED*** backed-up ***REMOVED***.data/deepsea.db***REMOVED*** if verification fails.
