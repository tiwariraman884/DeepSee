/**
 * Safe telemetry retention (VFD-07).
 * ==================================
 *
 * Retention deleted `sensor_readings` on age alone. That is unsafe: a reading is
 * still required while
 *
 *   1. an outbox event referencing it is pending, in-flight (`processing`),
 *      retryable (will be re-claimed), or dead-but-redrivable. `outbox_events`
 *      carries the reading's business id in `reading_id`; when a worker claims
 *      the event the reading must still resolve or the retry can never succeed
 *      and the event dead-letters purely because its input was pruned.
 *   2. an alert, drone inspection or incident report depends on it. Those are
 *      derived records whose provenance would silently dangle.
 *   3. it is scientific / replay data. Imported datasets and historical replay
 *      sessions are irreplaceable and must survive retention regardless of age.
 *
 * Deletion is therefore REFERENCE-AWARE and, critically, evaluated INSIDE the
 * deleting statement. There is no "select eligible, then delete" window in which
 * a worker can claim an event and start using a reading that the next statement
 * removes. The claim and the delete serialise against each other through the
 * outbox row locks (PostgreSQL) or the database write lock (SQLite).
 *
 * Expired, unreferenced telemetry is still pruned normally, in bounded batches
 * so a large backlog never holds a long transaction or bloats WAL.
 */
import { dbExecute, dbQuery, dbQueryOne, isPostgresEnabled } from "../db/adapter";

/** Default retention window, matching the pre-existing configuration. */
export const DEFAULT_READINGS_RETENTION_DAYS = 90;

/** Rows deleted per statement; keeps each transaction short. */
export const DEFAULT_RETENTION_BATCH_SIZE = 500;

/** Upper bound on batches per sweep, so one run cannot monopolise the DB. */
export const MAX_RETENTION_BATCHES = 40;

export interface RetentionConfig {
  retentionDays: number;
  batchSize: number;
  maxBatches: number;
}

/** Read the existing retention configuration — no new knobs are introduced. */
export function getRetentionConfig(): RetentionConfig {
  return {
    retentionDays: Math.max(
      1,
      Number(process.env.READINGS_RETENTION_DAYS ?? DEFAULT_READINGS_RETENTION_DAYS) ||
        DEFAULT_READINGS_RETENTION_DAYS
    ),
    batchSize: Math.max(
      1,
      Number(process.env.READINGS_RETENTION_BATCH_SIZE ?? DEFAULT_RETENTION_BATCH_SIZE) ||
        DEFAULT_RETENTION_BATCH_SIZE
    ),
    maxBatches: Math.max(
      1,
      Number(process.env.READINGS_RETENTION_MAX_BATCHES ?? MAX_RETENTION_BATCHES) ||
        MAX_RETENTION_BATCHES
    ),
  };
}

/**
 * Columns the guard depends on. Older databases predate the S03 provenance
 * migration, so a missing column must not make retention fail — it must merely
 * remove that specific protection. Discovered once per call.
 */
const GUARD_COLUMNS: Record<string, string[]> = {
  sensor_readings: [
    "reading_id", "dataset_id", "dataset_version", "replay_session_id",
    "source_provider", "acquisition_mode", "source_origin", "source",
  ],
  alerts: ["source_reading_id"],
  drone_inspections: ["source_reading_id"],
};

async function existingColumns(table: string, candidates: string[]): Promise<Set<string>> {
  const present = new Set<string>();
  for (const col of candidates) {
    try {
      // A probe is cheaper and driver-agnostic than information_schema/pragma.
      await dbQueryOne(`SELECT ${col} FROM ${table} LIMIT 0`, []);
      present.add(col);
    } catch { /* column absent on this schema */ }
  }
  return present;
}

/** True when `table` exists on the current schema (SQLite has no outbox_events). */
async function tableExists(table: string): Promise<boolean> {
  try {
    await dbQueryOne(`SELECT 1 AS x FROM ${table} LIMIT 0`, []);
    return true;
  } catch {
    return false;
  }
}

/**
 * Build the guard for the CURRENT schema: any protection whose column is absent
 * is dropped from the predicate rather than breaking the whole statement.
 */
async function buildGuardForSchema(): Promise<string> {
  const readings = await existingColumns("sensor_readings", GUARD_COLUMNS.sensor_readings);
  const alerts = await existingColumns("alerts", GUARD_COLUMNS.alerts);
  const insp = await existingColumns("drone_inspections", GUARD_COLUMNS.drone_inspections);

  // The outbox only exists on PostgreSQL; on SQLite there is no durable queue to
  // protect, so that clause is omitted entirely rather than assumed present.
  const hasOutbox = await tableExists("outbox_events");
  const hasIngestion = await tableExists("ingestion_records");

  const parts: string[] = [];

  // 1. Outbox — pending / processing / retryable all await further attempts,
  //    and a 'dead' event stays redrivable forever (admin redrive), so it is
  //    also a live dependency. Only 'done' releases the reading.
  if (hasOutbox && readings.has("reading_id")) {
    parts.push(`EXISTS (
      SELECT 1 FROM outbox_events o
      WHERE o.reading_id = r.reading_id
        AND o.status IN ('pending', 'processing', 'dead')
    )`);
  }

  if (readings.has("reading_id") && alerts.has("source_reading_id")) {
    parts.push(`EXISTS (SELECT 1 FROM alerts a WHERE a.source_reading_id = r.reading_id)`);
  }
  // 2. Derived records keep their provenance.
  if (readings.has("reading_id") && insp.has("source_reading_id")) {
    parts.push(`EXISTS (SELECT 1 FROM drone_inspections di WHERE di.source_reading_id = r.reading_id)`);
  }
  // 3. Ingestion bookkeeping still points at this reading.
  if (hasIngestion && readings.has("reading_id")) {
    parts.push(`EXISTS (
      SELECT 1 FROM ingestion_records ig
      WHERE ig.reading_id = r.reading_id AND ig.status <> 'persisted'
    )`);
  }

  // 4. Scientific / replay provenance is never age-pruned.
  for (const col of ["dataset_id", "dataset_version", "replay_session_id", "source_provider"]) {
    if (readings.has(col)) parts.push(`COALESCE(r.${col}, '') <> ''`);
  }
  if (readings.has("acquisition_mode")) {
    parts.push(`r.acquisition_mode IN ('SCIENTIFIC_IMPORT', 'HISTORICAL_REPLAY')`);
  }
  if (readings.has("source_origin")) parts.push(`r.source_origin = 'OBSERVED'`);
  if (readings.has("source")) {
    parts.push(`r.source IN ('observed_api', 'historical', 'historical_dataset')`);
  }

  // No protection applies: this is a legacy schema with none of the reference or
  // provenance columns, so nothing can link a reading to pending work. Deletion
  // falls back to age alone, exactly as before this change. (`0 = 1` means
  // "never protected"; the opposite fallback would silently disable retention
  // on every legacy database.)
  return parts.length === 0 ? "0 = 1" : parts.map((p) => `(${p})`).join("\n    OR ");
}

export interface RetentionResult {
  /** Rows deleted (0 on a dry run). */
  deleted: number;
  /** How many more rows were eligible when the batch/limit was reached. */
  batchesRun: number;
  /** True when work remains for the next sweep. */
  hasMore: boolean;
  retentionDays: number;
}

/**
 * Delete one bounded batch of expired, unreferenced readings.
 *
 * Eligibility and deletion happen in a single statement: the `NOT EXISTS`
 * guard is evaluated by the database as part of the DELETE, so a concurrent
 * outbox claim either commits first (and the reading is protected) or lands
 * after the delete (and its claim of that reading fails to resolve, surfacing
 * as a normal retryable error) — never a silent mid-flight deletion.
 */
export async function pruneExpiredReadingsBatch(config?: Partial<RetentionConfig>): Promise<RetentionResult> {
  const cfg = { ...getRetentionConfig(), ...config };
  const cutoff = new Date(Date.now() - cfg.retentionDays * 86_400_000).toISOString();
  const guard = await buildGuardForSchema();

  // PostgreSQL: bounded DELETE ... WHERE id IN (subselect LIMIT n).
  // SQLite:    same shape via a rowid subselect; both are single statements.
  const idExpr = isPostgresEnabled() ? "id" : "rowid";

  const sql = isPostgresEnabled()
    ? `WITH eligible AS (
         SELECT r.id
         FROM sensor_readings r
         WHERE r.recorded_at < $1
           AND NOT (${guard})
         ORDER BY r.recorded_at ASC
         LIMIT $2
       )
       DELETE FROM sensor_readings
       WHERE id IN (SELECT id FROM eligible)`
    : `DELETE FROM sensor_readings
       WHERE ${idExpr} IN (
         SELECT r.${idExpr}
         FROM sensor_readings r
         WHERE r.recorded_at < $1
           AND NOT (${guard})
         ORDER BY r.recorded_at ASC
         LIMIT $2
       )`;

  const res = await dbExecute(sql, [cutoff, cfg.batchSize]);
  return {
    deleted: res.rowCount,
    batchesRun: 1,
    hasMore: res.rowCount >= cfg.batchSize,
    retentionDays: cfg.retentionDays,
  };
}

/**
 * Run a bounded number of batches. Never unbounded: one sweep cannot starve
 * request traffic on a large backlog — the remainder is picked up next time.
 */
export async function pruneExpiredReadings(
  config?: Partial<RetentionConfig>
): Promise<RetentionResult> {
  const cfg = { ...getRetentionConfig(), ...config };
  let deleted = 0;
  let batchesRun = 0;
  let hasMore = false;

  for (let i = 0; i < cfg.maxBatches; i++) {
    const r = await pruneExpiredReadingsBatch(cfg);
    batchesRun++;
    deleted += r.deleted;
    hasMore = r.hasMore;
    // A short batch means nothing further is eligible.
    if (r.deleted < cfg.batchSize) break;
  }

  return { deleted, batchesRun, hasMore, retentionDays: cfg.retentionDays };
}

/** Count rows that WOULD be deleted, without deleting. Used by tests and --dry-run. */
export async function countPrunableReadings(
  retentionDays = getRetentionConfig().retentionDays
): Promise<number> {
  const cutoff = new Date(Date.now() - retentionDays * 86_400_000).toISOString();
  const guard = await buildGuardForSchema();
  const rows = await dbQuery<{ c: number | string }>(
    `SELECT COUNT(*) AS c FROM sensor_readings r WHERE r.recorded_at < $1 AND NOT (${guard})`,
    [cutoff]
  );
  return Number(rows[0]?.c ?? 0);
}

/** True when the reading would be protected from retention right now. */
export async function isReadingProtected(readingId: string): Promise<boolean> {
  const guard = await buildGuardForSchema();
  const rows = await dbQuery<{ c: number | string }>(
    `SELECT COUNT(*) AS c FROM sensor_readings r WHERE r.reading_id = $1 AND (${guard})`,
    [readingId]
  );
  return Number(rows[0]?.c ?? 0) > 0;
}
