import path from "path";
import fs from "fs";

// ─── Database singleton ───────────────────────────────────────────────────────
// Uses Node 22+ built-in node:sqlite (or better-sqlite3 as fallback)
// File-based SQLite database stored in .data/deepsea.db.
//
// The storage root is resolved through `resolveDataDir()` so the Jest suite can
// be pointed at an isolated, disposable database. Without this override the
// tests would open the SAME file as a locally running dev server, mutate the
// developer's real data (admin password hashes, fleet status) and race each
// other for the SQLite write lock.
//
// The resolution is deliberately LAZY (performed on the first getDb() call,
// not at import time) so that a test harness can point the suite at an
// isolated directory via DEEPSEA_DATA_DIR even if the db module was imported
// before the harness had a chance to set it.
let _db: any = null;

/**
 * Resolve the directory that holds the runtime database.
 *
 * Production / dev:  <repo>/.data   (i.e. ../.data relative to backend/)
 * Tests:             an isolated directory, overridable via DEEPSEA_DATA_DIR.
 *
 * The override is honoured only when explicitly set, so a stale environment
 * variable can never silently redirect a production server.
 */
export function resolveDataDir(): string {
  const override = process.env.DEEPSEA_DATA_DIR?.trim();
  if (override) return path.isAbsolute(override) ? override : path.resolve(process.cwd(), override);
  return path.join(process.cwd(), "..", ".data");
}

export function getDb(): any {
  if (_db) return _db;

  const DATA_DIR = resolveDataDir();
  const DB_PATH = path.join(DATA_DIR, "deepsea.db");

  // Ensure .data directory exists
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  try {
    const { DatabaseSync } = require("node:sqlite");
    const rawDb = new DatabaseSync(DB_PATH);
    // Must precede journal_mode/table creation so new DBs enable incremental vacuum.
    rawDb.exec("PRAGMA auto_vacuum = INCREMENTAL");
    rawDb.exec("PRAGMA journal_mode = WAL");
    rawDb.exec("PRAGMA foreign_keys = ON");
    rawDb.pragma = (str: string) => rawDb.exec(`PRAGMA ${str}`);
    _db = rawDb;
  } catch {
    const Database = require("better-sqlite3");
    _db = new Database(DB_PATH);
    _db.pragma("auto_vacuum = INCREMENTAL");
    _db.pragma("journal_mode = WAL");
    _db.pragma("foreign_keys = ON");
  }

  // Run migrations on first connection
  runMigrations(_db);

  // Add password_hash column to existing DBs that predate this column
  try { _db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT"); } catch {}

  return _db;
}

// ─── Schema DDL ──────────────────────────────────────────────────────────────

function runMigrations(db: any): void {
  db.exec(`
    -- ── Users ──────────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      name          TEXT NOT NULL,
      email         TEXT UNIQUE NOT NULL COLLATE NOCASE,
      password      TEXT NOT NULL DEFAULT '',
      password_hash TEXT,
      role          TEXT NOT NULL DEFAULT 'user',
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      last_login    TEXT
    );
    -- Add password_hash column if upgrading from older schema
    -- (SQLite ignores errors from duplicate column adds via try/catch below)

    -- ── User Settings (per-user, stored as JSON blob) ──────────────────────
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      settings_json TEXT NOT NULL DEFAULT '{}',
      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Pollution Events ───────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS pollution_events (
      id             TEXT PRIMARY KEY,
      name           TEXT NOT NULL,
      type           TEXT NOT NULL,
      latitude       REAL NOT NULL,
      longitude      REAL NOT NULL,
      severity       INTEGER NOT NULL CHECK(severity BETWEEN 1 AND 10),
      concentration  REAL NOT NULL,
      affected_area  REAL NOT NULL,
      region         TEXT NOT NULL,
      detected_at    TEXT NOT NULL,
      trend          TEXT NOT NULL CHECK(trend IN ('increasing','stable','decreasing')),
      status         TEXT NOT NULL CHECK(status IN ('active','responding','resolved')),
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_poll_severity ON pollution_events(severity);
    CREATE INDEX IF NOT EXISTS idx_poll_region   ON pollution_events(region);
    CREATE INDEX IF NOT EXISTS idx_poll_status   ON pollution_events(status);
    CREATE INDEX IF NOT EXISTS idx_poll_type     ON pollution_events(type);

    -- ── Drones ────────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS drones (
      id                 TEXT PRIMARY KEY,
      name               TEXT NOT NULL,
      status             TEXT NOT NULL CHECK(status IN ('active','returning','charging','idle','offline')),
      battery            INTEGER NOT NULL CHECK(battery BETWEEN 0 AND 100),
      lat                REAL NOT NULL,
      lng                REAL NOT NULL,
      depth              REAL NOT NULL,
      speed              REAL NOT NULL,
      region             TEXT NOT NULL,
      last_update        TEXT NOT NULL,
      current_mission_id TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_drones_status ON drones(status);
    CREATE INDEX IF NOT EXISTS idx_drones_region ON drones(region);

    -- ── Missions ──────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS missions (
      id          TEXT PRIMARY KEY,
      drone_id    TEXT NOT NULL,
      drone_name  TEXT NOT NULL,
      name        TEXT NOT NULL,
      status      TEXT NOT NULL CHECK(status IN ('active','completed','scheduled','aborted')),
      progress    INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
      route_json  TEXT NOT NULL DEFAULT '[]',
      started_at  TEXT NOT NULL,
      objective   TEXT NOT NULL,
      coverage    REAL NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_missions_status   ON missions(status);
    CREATE INDEX IF NOT EXISTS idx_missions_drone_id ON missions(drone_id);

    -- ── Sensors ───────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS sensors (
      id                TEXT PRIMARY KEY,
      name              TEXT NOT NULL,
      type              TEXT NOT NULL CHECK(type IN ('temperature','salinity','oxygen','ph','turbidity','pollution')),
      lat               REAL NOT NULL,
      lng               REAL NOT NULL,
      online            INTEGER NOT NULL DEFAULT 1,
      status            TEXT NOT NULL DEFAULT 'online' CHECK(status IN ('online','offline','maintenance')),
      updated_at        TEXT NOT NULL,
      last_reading_json TEXT NOT NULL DEFAULT '{}'
    );
    CREATE INDEX IF NOT EXISTS idx_sensors_type   ON sensors(type);
    CREATE INDEX IF NOT EXISTS idx_sensors_status ON sensors(status);

    -- ── Sensor Readings (time-series) ─────────────────────────────────────
    CREATE TABLE IF NOT EXISTS sensor_readings (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      sensor_id   TEXT    NOT NULL REFERENCES sensors(id) ON DELETE CASCADE,
      ph          REAL,
      temp        REAL,
      salinity    REAL,
      oxygen      REAL,
      turbidity   REAL,
      recorded_at TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sr_sensor ON sensor_readings(sensor_id);
    CREATE INDEX IF NOT EXISTS idx_sr_time   ON sensor_readings(recorded_at);

    -- ── Species ───────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS species (
      id                    TEXT PRIMARY KEY,
      name                  TEXT NOT NULL,
      scientific_name       TEXT NOT NULL,
      status                TEXT NOT NULL,
      category              TEXT NOT NULL CHECK(category IN ('fish','coral','mammal','reptile')),
      conservation          TEXT NOT NULL CHECK(conservation IN ('endangered','vulnerable','stable')),
      image                 TEXT,
      population_json       TEXT NOT NULL DEFAULT '[]',
      population_trend      TEXT NOT NULL CHECK(population_trend IN ('increasing','stable','decreasing')),
      habitat               TEXT NOT NULL,
      region                TEXT NOT NULL,
      conservation_progress INTEGER NOT NULL CHECK(conservation_progress BETWEEN 0 AND 100),
      threat_level          TEXT NOT NULL CHECK(threat_level IN ('low','medium','high','critical')),
      threats_json          TEXT NOT NULL DEFAULT '[]',
      lat                   REAL NOT NULL,
      lng                   REAL NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_species_status   ON species(status);
    CREATE INDEX IF NOT EXISTS idx_species_category ON species(category);
    CREATE INDEX IF NOT EXISTS idx_species_region   ON species(region);

    -- ── Alerts ────────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS alerts (
      id             TEXT PRIMARY KEY,
      type           TEXT NOT NULL CHECK(type IN ('critical','warning','info')),
      message        TEXT NOT NULL,
      location       TEXT NOT NULL,
      timestamp      TEXT NOT NULL,
      read           INTEGER NOT NULL DEFAULT 0,
      resolved       INTEGER NOT NULL DEFAULT 0,
      category       TEXT NOT NULL,
      related_entity TEXT,
      created_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_alerts_resolved ON alerts(resolved);
    CREATE INDEX IF NOT EXISTS idx_alerts_type     ON alerts(type);
    CREATE INDEX IF NOT EXISTS idx_alerts_ts       ON alerts(timestamp DESC);

    -- ── Reports ───────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS reports (
      id         TEXT PRIMARY KEY,
      title      TEXT NOT NULL,
      content    TEXT NOT NULL,
      author_id  TEXT,
      status     TEXT NOT NULL DEFAULT 'published',
      tags_json  TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- ── Drone Inspection Missions ─────────────────────────────────────────
    -- Lifecycle for the anomaly-response workflow:
    --   en_route → arrived → inspecting → complete | aborted
    -- Distinct from 'missions' (planned survey work); these are reactive
    -- inspection flights triggered by a detected anomaly.
    CREATE TABLE IF NOT EXISTS drone_inspections (
      id                TEXT PRIMARY KEY,
      drone_id          TEXT NOT NULL,
      drone_name        TEXT NOT NULL,
      alert_id          TEXT,
      sensor_id         TEXT,
      sensor_name       TEXT,
      phase             TEXT NOT NULL CHECK(phase IN ('en_route','arrived','inspecting','complete','aborted')),
      eta_seconds       INTEGER NOT NULL DEFAULT 0,
      progress          INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
      target_lat        REAL NOT NULL,
      target_lng        REAL NOT NULL,
      origin_lat        REAL NOT NULL,
      origin_lng        REAL NOT NULL,
      route_json        TEXT NOT NULL DEFAULT '[]',
      severity          TEXT,
      threat_json       TEXT NOT NULL DEFAULT '[]',
      summary           TEXT,
      started_at        TEXT NOT NULL,
      completed_at      TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_insp_phase    ON drone_inspections(phase);
    CREATE INDEX IF NOT EXISTS idx_insp_drone    ON drone_inspections(drone_id);
    CREATE INDEX IF NOT EXISTS idx_insp_started  ON drone_inspections(started_at DESC);

    -- ── Inspection Evidence ───────────────────────────────────────────────
    -- Individual findings captured during the on-site inspection phase.
    CREATE TABLE IF NOT EXISTS inspection_evidence (
      id            TEXT PRIMARY KEY,
      inspection_id TEXT NOT NULL REFERENCES drone_inspections(id) ON DELETE CASCADE,
      kind          TEXT NOT NULL,
      label         TEXT NOT NULL,
      confidence    REAL NOT NULL DEFAULT 0,
      detail        TEXT,
      captured_at   TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_evidence_insp ON inspection_evidence(inspection_id);
  `);

  // ── Additive migrations for the inspection upgrade ──────────────────────
  // New columns on an existing table (SQLite supports ADD COLUMN only).
  const addColumn = (table: string, ddl: string) => {
    try { db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`); } catch { /* already exists */ }
  };
  addColumn("drone_inspections", "selection_reason TEXT");
  addColumn("drone_inspections", "distance_km REAL");
  addColumn("drone_inspections", "progress_label TEXT");
  addColumn("alerts", "source_reading_id TEXT");
  addColumn("drone_inspections", "source_reading_id TEXT");
  try { db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_alerts_source_reading ON alerts(source_reading_id) WHERE source_reading_id IS NOT NULL"); } catch {}
  try { db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_inspections_source_reading ON drone_inspections(source_reading_id) WHERE source_reading_id IS NOT NULL"); } catch {}

  // ── S07 mission lifecycle columns (matches PG migration 005) ──────────────
  // drone_inspections
  addColumn("drone_inspections", "lifecycle_state TEXT NOT NULL DEFAULT 'en_route'");
  addColumn("drone_inspections", "authorized_by TEXT");
  addColumn("drone_inspections", "authorized_at TEXT");
  addColumn("drone_inspections", "cancelled_by TEXT");
  addColumn("drone_inspections", "cancelled_at TEXT");
  addColumn("drone_inspections", "cancel_reason TEXT");
  addColumn("drone_inspections", "failure_reason TEXT");
  addColumn("drone_inspections", "correlation_id TEXT");
  addColumn("drone_inspections", "transition_log TEXT NOT NULL DEFAULT '[]'");
  // SQLite rejects ADD COLUMN with a non-constant default ("Cannot add a column
  // with non-constant default"), and addColumn() swallows that error — so a
  // literal `DEFAULT (datetime('now'))` silently left this column MISSING on
  // every pre-existing database while appearing correct on fresh ones. Add it
  // as a plain nullable column and backfill existing rows instead; PG migration
  // 005 keeps `DEFAULT now()`, and both converge on the same populated values.
  addColumn("drone_inspections", "updated_at TEXT");
  try { db.exec("UPDATE drone_inspections SET updated_at = COALESCE(NULLIF(updated_at, ''), datetime('now')) WHERE updated_at IS NULL OR updated_at = ''"); } catch { /* no rows yet */ }
  // inspection_evidence model identity columns
  addColumn("inspection_evidence", "model_id TEXT");
  addColumn("inspection_evidence", "model_version TEXT");
  addColumn("inspection_evidence", "actual_model TEXT");
  addColumn("inspection_evidence", "model_fallback INTEGER NOT NULL DEFAULT 0");
  addColumn("inspection_evidence", "limitation TEXT");
  addColumn("users", "password_changed_at TEXT");
  addColumn("users", "reset_token_hash TEXT");
  addColumn("users", "reset_token_expires_at TEXT");

  // ── S08 session revocation + monotonic session version (matches PG 006) ────
  // Tokens carry a random `jti`; revocation stores only that opaque id until
  // the token's own expiry. Never a token, signature or credential.
  db.exec(`
    CREATE TABLE IF NOT EXISTS revoked_sessions (
      jti        TEXT PRIMARY KEY,
      user_id    TEXT,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_revoked_sessions_expires
      ON revoked_sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_revoked_sessions_user
      ON revoked_sessions(user_id);
  `);
  // Monotonic per-user counter. Constant default only — see the updated_at
  // note above for why a non-constant default is rejected here.
  addColumn("users", "session_version INTEGER NOT NULL DEFAULT 0");
  try {
    db.exec(
      "UPDATE users SET session_version = 0 WHERE session_version IS NULL"
    );
  } catch { /* no rows yet */ }
  db.exec(`
    CREATE TABLE IF NOT EXISTS device_credentials (
      device_id         TEXT PRIMARY KEY,
      sensor_id         TEXT NOT NULL,
      status            TEXT NOT NULL DEFAULT 'active',
      key_version       INTEGER NOT NULL DEFAULT 1,
      active_key_hash   TEXT,
      previous_key_hash TEXT,
      grace_until       TEXT,
      rotated_at        TEXT,
      revoked_at        TEXT,
      updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      occurred_at    TEXT NOT NULL DEFAULT (datetime('now')),
      actor_id       TEXT,
      actor_type     TEXT NOT NULL,
      action         TEXT NOT NULL,
      target_type    TEXT,
      target_id      TEXT,
      outcome        TEXT NOT NULL,
      correlation_id TEXT,
      metadata       TEXT NOT NULL DEFAULT '{}'
    );
  `);

  // ── S03 Provenance columns & dataset/replay tables ────────────────────────
  addColumn("sensor_readings", "source_origin TEXT NOT NULL DEFAULT 'DEMO'");
  addColumn("sensor_readings", "acquisition_mode TEXT NOT NULL DEFAULT 'LEGACY_UNSPECIFIED'");
  addColumn("sensor_readings", "source_provider TEXT");
  addColumn("sensor_readings", "dataset_id TEXT");
  addColumn("sensor_readings", "dataset_version TEXT");
  addColumn("sensor_readings", "scenario_id TEXT");
  addColumn("sensor_readings", "replay_session_id TEXT");
  addColumn("sensor_readings", "observed_at TEXT");
  addColumn("sensor_readings", "replayed_at TEXT");
  addColumn("sensor_readings", "ingested_at TEXT");
  addColumn("sensor_readings", "lat REAL");
  addColumn("sensor_readings", "lng REAL");
  addColumn("sensor_readings", "depth_m REAL");
  addColumn("sensor_readings", "unit_system TEXT NOT NULL DEFAULT 'SI_MARINE'");
  addColumn("sensor_readings", "quality_flags TEXT NOT NULL DEFAULT '{}'");
  addColumn("sensor_readings", "schema_version INTEGER NOT NULL DEFAULT 2");
  addColumn("sensor_readings", "ml_ready INTEGER NOT NULL DEFAULT 0");
  addColumn("sensor_readings", "missing_features TEXT NOT NULL DEFAULT '[]'");
  db.exec(`
    CREATE TABLE IF NOT EXISTS dataset_imports (
      id                TEXT PRIMARY KEY,
      provider          TEXT NOT NULL,
      dataset_id        TEXT NOT NULL,
      dataset_version   TEXT,
      source_url        TEXT NOT NULL,
      license           TEXT NOT NULL,
      attribution       TEXT NOT NULL,
      retrieved_at      TEXT NOT NULL,
      checksum_sha256   TEXT,
      record_count      INTEGER NOT NULL DEFAULT 0,
      imported_count    INTEGER NOT NULL DEFAULT 0,
      rejected_count    INTEGER NOT NULL DEFAULT 0,
      ml_ready_count    INTEGER NOT NULL DEFAULT 0,
      variables_json    TEXT NOT NULL DEFAULT '[]',
      missing_vars_json TEXT NOT NULL DEFAULT '[]',
      metadata_json     TEXT NOT NULL DEFAULT '{}',
      created_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS replay_sessions (
      id                TEXT PRIMARY KEY,
      dataset_import_id TEXT,
      dataset_id        TEXT NOT NULL,
      scenario_id       TEXT NOT NULL DEFAULT 'historical_replay',
      speed_multiplier  REAL NOT NULL DEFAULT 1.0,
      status            TEXT NOT NULL,
      total_records     INTEGER NOT NULL DEFAULT 0,
      replayed_records  INTEGER NOT NULL DEFAULT 0,
      cursor_index      INTEGER NOT NULL DEFAULT 0,
      started_at        TEXT,
      paused_at         TEXT,
      completed_at      TEXT,
      updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // ── Vision frames + evidence provenance (Phase 6D) ─────────────────────────
  // Additive + nullable: all historical rows keep working.
  db.exec(`
    CREATE TABLE IF NOT EXISTS vision_frames (
      id                TEXT PRIMARY KEY,
      inspection_id     TEXT,
      source_type       TEXT NOT NULL,
      source_device_id  TEXT,
      camera_id         TEXT,
      sequence_number   INTEGER NOT NULL DEFAULT 0,
      captured_at       TEXT NOT NULL,
      width             INTEGER,
      height            INTEGER,
      mime_type         TEXT,
      quality_status    TEXT,
      brightness        REAL,
      sharpness         REAL,
      processing_status TEXT NOT NULL DEFAULT 'QUEUED',
      inference_ms      INTEGER,
      created_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_vision_frames_inspection
      ON vision_frames(inspection_id);
    CREATE INDEX IF NOT EXISTS idx_vision_frames_captured
      ON vision_frames(captured_at DESC);
    CREATE INDEX IF NOT EXISTS idx_vision_frames_source
      ON vision_frames(source_type);
  `);
  try { db.exec("ALTER TABLE inspection_evidence ADD COLUMN frame_id TEXT"); } catch { /* exists */ }
  try { db.exec("ALTER TABLE inspection_evidence ADD COLUMN source_type TEXT"); } catch { /* exists */ }
  try { db.exec("CREATE INDEX IF NOT EXISTS idx_evidence_frame ON inspection_evidence(frame_id)"); } catch { /* exists */ }

  // ── Incident reports (Step 4: Automated Incident Report) ───────────────────
  // One snapshot row per completed inspection; inspection_id UNIQUE prevents
  // duplicate reports when generation is requested repeatedly.
  db.exec(`
    CREATE TABLE IF NOT EXISTS incident_reports (
      id              TEXT PRIMARY KEY,
      inspection_id   TEXT NOT NULL UNIQUE,
      alert_id        TEXT,
      severity        TEXT,
      report_json     TEXT NOT NULL,
      generated_at    TEXT NOT NULL,
      generated_by    TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_incident_reports_inspection
      ON incident_reports(inspection_id);
    CREATE INDEX IF NOT EXISTS idx_incident_reports_generated
      ON incident_reports(generated_at DESC);
  `);

  // ── Hardware telemetry traceability (Phase 6A: ESP32 gateway) ──────────────
  // Nullable + additive: every pre-existing reading row keeps working.
  try { db.exec("ALTER TABLE sensor_readings ADD COLUMN source TEXT"); } catch { /* exists */ }
  try { db.exec("ALTER TABLE sensor_readings ADD COLUMN device_id TEXT"); } catch { /* exists */ }
  // Provenance lookups (latest reading per sensor) scan this table — with
  // 400k+ rows the GROUP BY needs a COVERING index to stay in milliseconds
  // (grouping + MAX + source/device_id all served from the index, no table
  // visits, no sort).
  try { db.exec("DROP INDEX IF EXISTS idx_sr_sensor_time"); } catch { /* ignore */ }
  try { db.exec("CREATE INDEX IF NOT EXISTS idx_sr_sensor_time_cov ON sensor_readings(sensor_id, recorded_at, source, device_id)"); } catch { /* exists */ }

  // ── Gate C (CIRM-06): Durable Ingestion Idempotency ────────────────────────
  try { db.exec("ALTER TABLE sensor_readings ADD COLUMN reading_id TEXT"); } catch { /* exists */ }
  try { db.exec("ALTER TABLE sensor_readings ADD COLUMN payload_hash TEXT"); } catch { /* exists */ }
  try {
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_sr_scope_reading
        ON sensor_readings(COALESCE(device_id, sensor_id), reading_id)
        WHERE reading_id IS NOT NULL
    `);
  } catch { /* exists */ }

  db.exec(`
    CREATE TABLE IF NOT EXISTS ingestion_records (
      scope_id      TEXT NOT NULL,
      reading_id    TEXT NOT NULL,
      sensor_id     TEXT NOT NULL,
      payload_hash  TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'queued',
      ml_ready      INTEGER NOT NULL DEFAULT 0,
      source        TEXT,
      payload_json  TEXT,
      response_json TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (scope_id, reading_id)
    );
    CREATE INDEX IF NOT EXISTS idx_ingestion_records_created
      ON ingestion_records(created_at);

    -- ── Gate C (CIRM-07): Replay-Resistant Device Nonces ───────────────────
    CREATE TABLE IF NOT EXISTS device_nonces (
      device_id   TEXT NOT NULL,
      nonce       TEXT NOT NULL,
      created_at  INTEGER NOT NULL,
      expires_at  INTEGER NOT NULL,
      PRIMARY KEY (device_id, nonce)
    );
    CREATE INDEX IF NOT EXISTS idx_device_nonces_expires
      ON device_nonces(expires_at);
  `);
  try { db.exec("ALTER TABLE ingestion_records ADD COLUMN payload_json TEXT"); } catch { /* exists */ }

  // ── First hardware device registration (Phase 6A) ──────────────────────────
  // INSERT OR IGNORE so re-runs and existing databases are untouched.
  // Coordinates default to the main operating area; override with
  // ESP32_DEVICE_LAT / ESP32_DEVICE_LNG (never hard-code deployment GPS
  // in firmware — firmware only carries them as build-time config).
  try {
    const lat = Number(process.env.ESP32_DEVICE_LAT ?? 18.0);
    const lng = Number(process.env.ESP32_DEVICE_LNG ?? -77.0);
    db.prepare(
      `INSERT OR IGNORE INTO sensors
         (id, name, type, lat, lng, online, status, updated_at, last_reading_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "esp32_001", "DeepSea ESP32 Station 001", "temperature",
      Number.isFinite(lat) ? lat : 18.0, Number.isFinite(lng) ? lng : -77.0,
      0, "offline", new Date().toISOString(), "{}"
    );
  } catch { /* registration is best-effort at boot */ }
}
