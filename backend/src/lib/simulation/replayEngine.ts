/**
 * S03-06 — Historical Scientific Dataset Replay Engine
 *
 * Replays stored observed historical records at configurable speed with:
 *   - start / pause / resume / stop lifecycle
 *   - preserved original observation timestamp (***REMOVED***observed_at***REMOVED***)
 *   - distinct ***REMOVED***replayed_at***REMOVED*** timestamp
 *   - explicit ***REMOVED***source_origin = 'OBSERVED'***REMOVED*** & ***REMOVED***acquisition_mode = 'HISTORICAL_REPLAY'***REMOVED***
 *   - idempotent persistence per ***REMOVED***(replaySessionId, sourceRecordId)***REMOVED***
 *   - strict isolation from physical actuator workflows
 */
import crypto from "crypto";
import { dbExecute, dbQuery, dbQueryOne } from "../../db/adapter";

export type ReplayStatus = "created" | "running" | "paused" | "stopped" | "completed";

export interface ReplaySessionRow {
  id: string;
  dataset_import_id: string | null;
  dataset_id: string;
  scenario_id: string;
  speed_multiplier: number;
  status: ReplayStatus;
  total_records: number;
  replayed_records: number;
  cursor_index: number;
  started_at: string | null;
  paused_at: string | null;
  completed_at: string | null;
  updated_at: string;
}

export async function createReplaySession(params: {
  datasetId: string;
  datasetImportId?: string | null;
  scenarioId?: string;
  stationId?: string | null;
  speedMultiplier?: number;
}): Promise<ReplaySessionRow> {
  const id = ***REMOVED***replay-${Date.now()}-${crypto.randomBytes(3).toString("hex")}***REMOVED***;
  const speed = Math.max(0.1, Math.min(1000, params.speedMultiplier ?? 10));
  const stationId = params.stationId?.trim() || null;
  const scenarioId = params.scenarioId ?? (stationId ? ***REMOVED***historical_replay:${stationId}***REMOVED*** : "historical_replay");

  const countRow = stationId
    ? await dbQueryOne<{ c: number }>(
        ***REMOVED***SELECT COUNT(*) AS c FROM sensor_readings
         WHERE dataset_id = $1 AND acquisition_mode = 'SCIENTIFIC_IMPORT' AND sensor_id = $2***REMOVED***,
        [params.datasetId, stationId]
      )
    : await dbQueryOne<{ c: number }>(
        ***REMOVED***SELECT COUNT(*) AS c FROM sensor_readings
         WHERE dataset_id = $1 AND acquisition_mode = 'SCIENTIFIC_IMPORT'***REMOVED***,
        [params.datasetId]
      );
  const totalRecords = Number(countRow?.c ?? 0);
  const now = new Date().toISOString();

  await dbExecute(
    ***REMOVED***INSERT INTO replay_sessions
       (id, dataset_import_id, dataset_id, scenario_id, speed_multiplier, status, total_records, replayed_records, cursor_index, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'created', $6, 0, 0, $7)***REMOVED***,
    [id, params.datasetImportId ?? null, params.datasetId, scenarioId, speed, totalRecords, now]
  );

  return (await getReplaySession(id))!;
}

export async function getReplaySession(id: string): Promise<ReplaySessionRow | null> {
  return dbQueryOne<ReplaySessionRow>(***REMOVED***SELECT * FROM replay_sessions WHERE id = $1***REMOVED***, [id]);
}

export async function listReplaySessions(): Promise<ReplaySessionRow[]> {
  return dbQuery<ReplaySessionRow>(***REMOVED***SELECT * FROM replay_sessions ORDER BY updated_at DESC LIMIT 50***REMOVED***);
}

export async function transitionReplaySession(
  id: string,
  action: "start" | "pause" | "resume" | "stop"
): Promise<ReplaySessionRow | null> {
  const session = await getReplaySession(id);
  if (!session) return null;
  const now = new Date().toISOString();

  if (action === "start" || action === "resume") {
    if (session.status === "stopped" || session.status === "completed") {
      return session;
    }
    await dbExecute(
      ***REMOVED***UPDATE replay_sessions
       SET status = 'running', started_at = COALESCE(started_at, $1), paused_at = NULL, updated_at = $1
       WHERE id = $2***REMOVED***,
      [now, id]
    );
  } else if (action === "pause") {
    if (session.status !== "running") return session;
    await dbExecute(
      ***REMOVED***UPDATE replay_sessions SET status = 'paused', paused_at = $1, updated_at = $1 WHERE id = $2***REMOVED***,
      [now, id]
    );
  } else if (action === "stop") {
    await dbExecute(
      ***REMOVED***UPDATE replay_sessions SET status = 'stopped', completed_at = $1, updated_at = $1 WHERE id = $2***REMOVED***,
      [now, id]
    );
  }
  return getReplaySession(id);
}

export async function stepReplaySession(
  id: string,
  batchSize = 5
): Promise<{ session: ReplaySessionRow; replayedNow: number }> {
  const session = await getReplaySession(id);
  if (!session) {
    throw new Error(***REMOVED***Replay session not found: ${id}***REMOVED***);
  }
  if (session.status !== "running") {
    return { session, replayedNow: 0 };
  }

  const limit = Math.max(1, Math.min(100, batchSize));
  const stationFilter = session.scenario_id.startsWith("historical_replay:")
    ? session.scenario_id.slice("historical_replay:".length)
    : null;
  const sourceRows = stationFilter
    ? await dbQuery<any>(
        ***REMOVED***SELECT id, sensor_id, ph, temp, salinity, oxygen, turbidity,
                source_provider, dataset_id, dataset_version,
                observed_at, recorded_at, lat, lng, depth_m,
                unit_system, quality_flags, schema_version, ml_ready, missing_features, reading_id
         FROM sensor_readings
         WHERE dataset_id = $1 AND acquisition_mode = 'SCIENTIFIC_IMPORT' AND sensor_id = $2
         ORDER BY observed_at ASC, id ASC
         LIMIT $3 OFFSET $4***REMOVED***,
        [session.dataset_id, stationFilter, limit, session.cursor_index]
      )
    : await dbQuery<any>(
        ***REMOVED***SELECT id, sensor_id, ph, temp, salinity, oxygen, turbidity,
                source_provider, dataset_id, dataset_version,
                observed_at, recorded_at, lat, lng, depth_m,
                unit_system, quality_flags, schema_version, ml_ready, missing_features, reading_id
         FROM sensor_readings
         WHERE dataset_id = $1 AND acquisition_mode = 'SCIENTIFIC_IMPORT'
         ORDER BY observed_at ASC, id ASC
         LIMIT $2 OFFSET $3***REMOVED***,
        [session.dataset_id, limit, session.cursor_index]
      );

  let replayedNow = 0;
  const now = new Date().toISOString();

  for (const row of sourceRows) {
    const sourceKey = row.reading_id ?? String(row.id);
    const replayReadingId = ***REMOVED***replay:${session.id}:${sourceKey}***REMOVED***;
    const originalObservedAt = row.observed_at ?? row.recorded_at;
    const payloadHash = crypto
      .createHash("sha256")
      .update(JSON.stringify({ sessionId: session.id, sourceKey, originalObservedAt }))
      .digest("hex");

    const res = await dbExecute(
      ***REMOVED***INSERT INTO sensor_readings (
         sensor_id, ph, temp, salinity, oxygen, turbidity, recorded_at,
         source, device_id, reading_id, payload_hash,
         source_origin, acquisition_mode, source_provider, dataset_id, dataset_version,
         scenario_id, replay_session_id, observed_at, replayed_at, ingested_at,
         lat, lng, depth_m, unit_system, quality_flags, schema_version,
         ml_ready, missing_features
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         'historical_dataset', NULL, $8, $9,
         'OBSERVED', 'HISTORICAL_REPLAY', $10, $11, $12,
         $13, $14, $15, $16, $16,
         $17, $18, $19, $20, $21, $22,
         $23, $24
       )
       ON CONFLICT DO NOTHING***REMOVED***,
      [
        row.sensor_id,
        row.ph,
        row.temp,
        row.salinity,
        row.oxygen,
        row.turbidity,
        originalObservedAt,
        replayReadingId,
        payloadHash,
        row.source_provider,
        row.dataset_id,
        row.dataset_version,
        session.scenario_id,
        session.id,
        originalObservedAt,
        now,
        row.lat,
        row.lng,
        row.depth_m,
        row.unit_system ?? "SI_MARINE",
        row.quality_flags ?? {},
        row.schema_version ?? 2,
        Boolean(row.ml_ready),
        row.missing_features ?? [],
      ]
    );
    if (res.rowCount > 0) replayedNow***REMOVED******REMOVED***;
  }

  const nextCursor = session.cursor_index ***REMOVED*** sourceRows.length;
  const done = sourceRows.length === 0 || nextCursor >= session.total_records;
  await dbExecute(
    ***REMOVED***UPDATE replay_sessions
     SET cursor_index = $1,
         replayed_records = replayed_records ***REMOVED*** $2,
         status = $3,
         completed_at = CASE WHEN $3 = 'completed' THEN $4 ELSE completed_at END,
         updated_at = $4
     WHERE id = $5***REMOVED***,
    [nextCursor, replayedNow, done ? "completed" : "running", now, session.id]
  );

  return { session: (await getReplaySession(id))!, replayedNow };
}
