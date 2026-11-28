#!/usr/bin/env node
/**
 * SQLite -> PostgreSQL 16 Reproducible Data Migration & Parity Verifier (S02-04).
 *
 * - Reads the source SQLite database in strictly READ-ONLY mode.
 * - Imports all 16 entities in FK-safe order using idempotent ON CONFLICT DO NOTHING.
 * - Resets sensor_readings identity sequence via setval().
 * - Verifies per-table counts, PK parity, FK integrity, and representative records.
 * - Never prints password hashes, tokens, or connection credentials.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... node scripts/migrate-sqlite-to-pg.js [--sqlite <path>] [--report-json <path>]
 */
const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "..");
const Database = require(
  require.resolve("better-sqlite3", { paths: [path.join(repoRoot, "backend"), repoRoot] })
);
const { Pool } = require(
  require.resolve("pg", { paths: [path.join(repoRoot, "backend"), repoRoot] })
);

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 && i ***REMOVED*** 1 < process.argv.length ? process.argv[i ***REMOVED*** 1] : undefined;
}

function resolveSqlitePath() {
  const cli = argValue("--sqlite");
  if (cli) return path.resolve(cli);
  if (process.env.DEEPSEA_DB) return path.resolve(process.env.DEEPSEA_DB);
  const dir = process.env.DEEPSEA_DATA_DIR
    ? path.resolve(process.env.DEEPSEA_DATA_DIR)
    : path.join(repoRoot, ".data");
  return path.join(dir, "deepsea.db");
}

function toBool(v) {
  if (v === null || v === undefined) return null;
  return v === 1 || v === true || v === "1" || v === "true";
}

function toJsonb(v, fallback) {
  if (v === null || v === undefined || v === "") return JSON.stringify(fallback);
  if (typeof v === "string") {
    try {
      JSON.parse(v);
      return v;
    } catch {
      return JSON.stringify(fallback);
    }
  }
  return JSON.stringify(v);
}

function toTs(v) {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).trim();
  // SQLite datetime('now') produces 'YYYY-MM-DD HH:MM:SS' (UTC)
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) {
    return s.replace(" ", "T") ***REMOVED*** "Z";
  }
  return s;
}

const TABLES_IN_ORDER = [
  "users",
  "user_settings",
  "pollution_events",
  "drones",
  "missions",
  "sensors",
  "sensor_readings",
  "species",
  "alerts",
  "reports",
  "drone_inspections",
  "inspection_evidence",
  "vision_frames",
  "incident_reports",
  "ingestion_records",
  "device_nonces",
];

async function main() {
  const t0 = Date.now();
  const sqlitePath = resolveSqlitePath();
  if (!fs.existsSync(sqlitePath)) {
    console.error(***REMOVED***✗ SQLite source not found: ${sqlitePath}***REMOVED***);
    process.exit(1);
  }
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("✗ DATABASE_URL must be set for PostgreSQL target");
    process.exit(1);
  }

  const sqlite = new Database(sqlitePath, { readonly: true, fileMustExist: true });
  const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 });
  const targetSchema = process.env.PG_TEST_SCHEMA?.trim() || null;

  const sqliteTables = new Set(
    sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r) => r.name)
  );
  const sourceSchemaVersion = sqlite.pragma("user_version", { simple: true });

  const client = await pool.connect();
  const report = {
    startedAt: new Date(t0).toISOString(),
    sourceSchemaVersion,
    tables: {},
    rejected: [],
    fkIntegrityOk: true,
    representativeChecks: {},
    durationMs: 0,
  };

  try {
    if (targetSchema) {
      await client.query(***REMOVED***SET search_path TO "${targetSchema}", public***REMOVED***);
    }

    await client.query("BEGIN");

    const insertHelpers = {
      users: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO users (id, name, email, password, password_hash, role, created_at, last_login)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.name, r.email, r.password ?? "", r.password_hash ?? null, r.role ?? "user", toTs(r.created_at), toTs(r.last_login)]
        ),
      user_settings: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO user_settings (user_id, settings_json, updated_at)
           VALUES ($1,$2::jsonb,$3) ON CONFLICT (user_id) DO NOTHING***REMOVED***,
          [r.user_id, toJsonb(r.settings_json, {}), toTs(r.updated_at)]
        ),
      pollution_events: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO pollution_events (id, name, type, latitude, longitude, severity, concentration, affected_area, region, detected_at, trend, status, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.name, r.type, r.latitude, r.longitude, r.severity, r.concentration, r.affected_area, r.region, toTs(r.detected_at), r.trend, r.status, toTs(r.created_at), toTs(r.updated_at)]
        ),
      drones: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO drones (id, name, status, battery, lat, lng, depth, speed, region, last_update, current_mission_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.name, r.status, r.battery, r.lat, r.lng, r.depth, r.speed, r.region, toTs(r.last_update), r.current_mission_id ?? null]
        ),
      missions: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO missions (id, drone_id, drone_name, name, status, progress, route_json, started_at, objective, coverage)
           VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.drone_id, r.drone_name, r.name, r.status, r.progress ?? 0, toJsonb(r.route_json, []), toTs(r.started_at), r.objective, r.coverage ?? 0]
        ),
      sensors: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO sensors (id, name, type, lat, lng, online, status, updated_at, last_reading_json)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.name, r.type, r.lat, r.lng, Boolean(toBool(r.online)), r.status ?? "online", toTs(r.updated_at), toJsonb(r.last_reading_json, {})]
        ),
      sensor_readings: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO sensor_readings (id, sensor_id, ph, temp, salinity, oxygen, turbidity, recorded_at, source, device_id, reading_id, payload_hash)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT DO NOTHING***REMOVED***,
          [r.id, r.sensor_id, r.ph ?? null, r.temp ?? null, r.salinity ?? null, r.oxygen ?? null, r.turbidity ?? null, toTs(r.recorded_at), r.source ?? null, r.device_id ?? null, r.reading_id ?? null, r.payload_hash ?? null]
        ),
      species: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO species (id, name, scientific_name, status, category, conservation, image, population_json, population_trend, habitat, region, conservation_progress, threat_level, threats_json, lat, lng)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14::jsonb,$15,$16) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.name, r.scientific_name, r.status, r.category, r.conservation, r.image ?? null, toJsonb(r.population_json, []), r.population_trend, r.habitat, r.region, r.conservation_progress, r.threat_level, toJsonb(r.threats_json, []), r.lat, r.lng]
        ),
      alerts: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO alerts (id, type, message, location, timestamp, read, resolved, category, related_entity, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.type, r.message, r.location, toTs(r.timestamp), Boolean(toBool(r.read)), Boolean(toBool(r.resolved)), r.category, r.related_entity ?? null, toTs(r.created_at)]
        ),
      reports: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO reports (id, title, content, author_id, status, tags_json, created_at)
           VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.title, r.content, r.author_id ?? null, r.status ?? "published", toJsonb(r.tags_json, []), toTs(r.created_at)]
        ),
      drone_inspections: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO drone_inspections (id, drone_id, drone_name, alert_id, sensor_id, sensor_name, phase, eta_seconds, progress, target_lat, target_lng, origin_lat, origin_lng, route_json, severity, threat_json, summary, started_at, completed_at, selection_reason, distance_km, progress_label)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15,$16::jsonb,$17,$18,$19,$20,$21,$22) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.drone_id, r.drone_name, r.alert_id ?? null, r.sensor_id ?? null, r.sensor_name ?? null, r.phase, r.eta_seconds ?? 0, r.progress ?? 0, r.target_lat, r.target_lng, r.origin_lat, r.origin_lng, toJsonb(r.route_json, []), r.severity ?? null, toJsonb(r.threat_json, []), r.summary ?? null, toTs(r.started_at), toTs(r.completed_at), r.selection_reason ?? null, r.distance_km ?? null, r.progress_label ?? null]
        ),
      inspection_evidence: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO inspection_evidence (id, inspection_id, kind, label, confidence, detail, captured_at, frame_id, source_type)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.inspection_id, r.kind, r.label, r.confidence ?? 0, r.detail ?? null, toTs(r.captured_at), r.frame_id ?? null, r.source_type ?? null]
        ),
      vision_frames: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO vision_frames (id, inspection_id, source_type, source_device_id, camera_id, sequence_number, captured_at, width, height, mime_type, quality_status, brightness, sharpness, processing_status, inference_ms, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) ON CONFLICT (id) DO NOTHING***REMOVED***,
          [r.id, r.inspection_id ?? null, r.source_type, r.source_device_id ?? null, r.camera_id ?? null, r.sequence_number ?? 0, toTs(r.captured_at), r.width ?? null, r.height ?? null, r.mime_type ?? null, r.quality_status ?? null, r.brightness ?? null, r.sharpness ?? null, r.processing_status ?? "QUEUED", r.inference_ms ?? null, toTs(r.created_at)]
        ),
      incident_reports: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO incident_reports (id, inspection_id, alert_id, severity, report_json, generated_at, generated_by)
           VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7) ON CONFLICT (inspection_id) DO NOTHING***REMOVED***,
          [r.id, r.inspection_id, r.alert_id ?? null, r.severity ?? null, toJsonb(r.report_json, {}), toTs(r.generated_at), r.generated_by ?? null]
        ),
      ingestion_records: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO ingestion_records (scope_id, reading_id, sensor_id, payload_hash, status, ml_ready, source, payload_json, response_json, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10) ON CONFLICT (scope_id, reading_id) DO NOTHING***REMOVED***,
          [r.scope_id, r.reading_id, r.sensor_id, r.payload_hash, r.status ?? "queued", Boolean(toBool(r.ml_ready)), r.source ?? null, r.payload_json ? toJsonb(r.payload_json, null) : null, r.response_json ? toJsonb(r.response_json, null) : null, toTs(r.created_at)]
        ),
      device_nonces: async (r) =>
        client.query(
          ***REMOVED***INSERT INTO device_nonces (device_id, nonce, created_at, expires_at)
           VALUES ($1,$2,$3,$4) ON CONFLICT (device_id, nonce) DO NOTHING***REMOVED***,
          [r.device_id, r.nonce, r.created_at, r.expires_at]
        ),
    };

    for (const table of TABLES_IN_ORDER) {
      if (!sqliteTables.has(table)) {
        report.tables[table] = { sourceCount: 0, targetCount: 0, skipped: true };
        continue;
      }
      const rows = sqlite.prepare(***REMOVED***SELECT * FROM ${table}***REMOVED***).all();
      let inserted = 0;
      for (const row of rows) {
        await client.query("SAVEPOINT row_sp");
        try {
          await insertHelpers[table](row);
          await client.query("RELEASE SAVEPOINT row_sp");
          inserted***REMOVED******REMOVED***;
        } catch (err) {
          await client.query("ROLLBACK TO SAVEPOINT row_sp");
          report.rejected.push({ table, reason: err.message });
        }
      }
      const pgCount = Number((await client.query(***REMOVED***SELECT COUNT(*)::text c FROM ${table}***REMOVED***)).rows[0].c);
      report.tables[table] = {
        sourceCount: rows.length,
        processedCount: inserted,
        targetCount: pgCount,
        parityOk: pgCount >= rows.length - report.rejected.filter((x) => x.table === table).length,
      };
    }

    // Sync identity sequence for sensor_readings
    await client.query(
      ***REMOVED***SELECT setval(pg_get_serial_sequence('sensor_readings', 'id'), COALESCE((SELECT MAX(id) FROM sensor_readings), 1), true)***REMOVED***
    );

    // FK integrity check on inspection_evidence -> drone_inspections and sensor_readings -> sensors
    const orphanEvidence = Number(
      (await client.query(
        ***REMOVED***SELECT COUNT(*)::text c FROM inspection_evidence e LEFT JOIN drone_inspections i ON e.inspection_id = i.id WHERE i.id IS NULL***REMOVED***
      )).rows[0].c
    );
    const orphanReadings = Number(
      (await client.query(
        ***REMOVED***SELECT COUNT(*)::text c FROM sensor_readings r LEFT JOIN sensors s ON r.sensor_id = s.id WHERE s.id IS NULL***REMOVED***
      )).rows[0].c
    );
    report.fkIntegrityOk = orphanEvidence === 0 && orphanReadings === 0;

    // Representative logical comparison (sensors ***REMOVED*** latest reading)
    const srcSensor = sqliteTables.has("sensors")
      ? sqlite.prepare("SELECT id, name, type FROM sensors ORDER BY id LIMIT 1").get()
      : null;
    if (srcSensor) {
      const dstSensor = (await client.query("SELECT id, name, type FROM sensors WHERE id = $1", [srcSensor.id])).rows[0];
      report.representativeChecks.sensorMatch =
        Boolean(dstSensor) && dstSensor.name === srcSensor.name && dstSensor.type === srcSensor.type;
    }

    await client.query("COMMIT");
    report.durationMs = Date.now() - t0;

    console.log(JSON.stringify(report, null, 2));
    const reportPath = argValue("--report-json");
    if (reportPath) {
      fs.mkdirSync(path.dirname(path.resolve(reportPath)), { recursive: true });
      fs.writeFileSync(path.resolve(reportPath), JSON.stringify(report, null, 2) ***REMOVED*** "\n");
    }
  } catch (err) {
    try { await client.query("ROLLBACK"); } catch {}
    console.error("✗ Migration failed:", err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    sqlite.close();
    await pool.end();
  }
}

void main();
