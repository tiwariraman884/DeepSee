/**
 * Versioned PostgreSQL Schema Migration Runner (S02-02).
 *
 * - Reads *.sql files in backend/src/db/migrations/ sorted by filename.
 * - Acquires pg_advisory_lock(884201) so concurrent startups cannot race.
 * - Wraps each unapplied migration in BEGIN ... COMMIT and records it in
 *   schema_migrations.
 * - Fails closed on any SQL error (ROLLBACK ***REMOVED*** throw).
 */
import fs from "fs";
import path from "path";
import { getPgPool, redactDbError } from "./pg";

const MIGRATION_LOCK_ID = 884201;

function resolveMigrationsDir(): string {
  const direct = path.join(__dirname, "migrations");
  if (fs.existsSync(direct)) return direct;
  return path.resolve(process.cwd(), "src", "db", "migrations");
}

export async function runPgMigrations(schemaOverride?: string): Promise<string[]> {
  const pool = getPgPool();
  const client = await pool.connect();
  const schema = schemaOverride ?? process.env.PG_TEST_SCHEMA?.trim() ?? null;
  const appliedNow: string[] = [];

  try {
    if (schema) {
      await client.query(***REMOVED***CREATE SCHEMA IF NOT EXISTS "${schema}"***REMOVED***);
      await client.query(***REMOVED***SET search_path TO "${schema}", public***REMOVED***);
    }

    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);

    // Bootstrap schema_migrations if this is an empty database
    await client.query(***REMOVED***
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version    TEXT PRIMARY KEY,
        name       TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    ***REMOVED***);

    const migDir = resolveMigrationsDir();
    const files = fs
      .readdirSync(migDir)
      .filter((f) => f.endsWith(".sql"))
      .sort((a, b) => a.localeCompare(b));

    const existingRows = await client.query<{ version: string }>(
      "SELECT version FROM schema_migrations"
    );
    const applied = new Set(existingRows.rows.map((r) => r.version));

    for (const file of files) {
      const version = file.split("_")[0];
      if (applied.has(version)) continue;

      const sql = fs.readFileSync(path.join(migDir, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (version, name) VALUES ($1, $2) ON CONFLICT (version) DO NOTHING",
          [version, file]
        );
        await client.query("COMMIT");
        appliedNow.push(file);
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(***REMOVED***Migration ${file} failed: ${redactDbError(err)}***REMOVED***);
      }
    }

    // Seed baseline esp32_001 station idempotently
    const lat = Number(process.env.ESP32_DEVICE_LAT ?? 18.0);
    const lng = Number(process.env.ESP32_DEVICE_LNG ?? -77.0);
    await client.query(
      ***REMOVED***INSERT INTO sensors (id, name, type, lat, lng, online, status, updated_at, last_reading_json)
       VALUES ($1, $2, $3, $4, $5, FALSE, 'offline', now(), '{}'::jsonb)
       ON CONFLICT (id) DO NOTHING***REMOVED***,
      [
        "esp32_001",
        "DeepSea ESP32 Station 001",
        "temperature",
        Number.isFinite(lat) ? lat : 18.0,
        Number.isFinite(lng) ? lng : -77.0,
      ]
    );

    return appliedNow;
  } finally {
    try {
      await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_ID]);
    } catch { /* ignore */ }
    client.release();
  }
}
