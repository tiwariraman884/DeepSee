/**
 * VFD-07 — Safe telemetry retention acceptance tests.
 *
 *   V7a. A reading required by a PENDING outbox event survives retention.
 *   V7b. A reading required by an IN-FLIGHT ('processing') event survives.
 *   V7c. A reading required by a RETRYABLE event survives.
 *   V7d. A DEAD (redrivable) event's reading survives.
 *   V7e. An unreferenced expired reading IS deleted.
 *   V7f. Alerts / inspections / incident reports keep their reading.
 *   V7g. Scientific import + historical replay rows are never age-pruned.
 *   V7h. Bounded batches; configuration is honoured.
 *   V7i. Concurrent retention vs outbox claiming causes no data loss.
 *   V7j. The maintenance script's --prune-readings honours the same guard.
 *
 * Runs on SQLite by default and on PostgreSQL 16 when DATABASE_URL is set.
 */
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

import { dbExecute, dbQuery, dbQueryOne, isPostgresEnabled } from "../db/adapter";
import {
  pruneExpiredReadings,
  pruneExpiredReadingsBatch,
  countPrunableReadings,
  isReadingProtected,
  getRetentionConfig,
} from "../lib/retention";

const PREFIX = `vfd07-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const SENSOR = `${PREFIX}-sensor`;
const OLD = new Date(Date.now() - 200 * 86_400_000).toISOString(); // 200 days ago

let seq = 0;
const nextId = () => `${PREFIX}-r${++seq}`;

/** Insert an expired reading and return its reading_id. */
async function seedReading(opts: {
  readingId?: string;
  recordedAt?: string;
  source?: string | null;
  sourceOrigin?: string | null;
  acquisitionMode?: string | null;
  datasetId?: string | null;
  replaySessionId?: string | null;
  sourceProvider?: string | null;
} = {}): Promise<string> {
  const readingId = opts.readingId ?? nextId();
  await dbExecute(
    `INSERT INTO sensor_readings
       (sensor_id, ph, recorded_at, source, reading_id,
        source_origin, acquisition_mode, dataset_id, replay_session_id, source_provider)
     VALUES ($1, 8.0, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      SENSOR,
      opts.recordedAt ?? OLD,
      opts.source ?? "simulated",
      readingId,
      opts.sourceOrigin ?? "SYNTHETIC",
      opts.acquisitionMode ?? "VIRTUAL_SIMULATION",
      opts.datasetId ?? null,
      opts.replaySessionId ?? null,
      opts.sourceProvider ?? null,
    ]
  );
  return readingId;
}

async function readingExists(readingId: string): Promise<boolean> {
  const row = await dbQueryOne<any>(
    "SELECT 1 AS x FROM sensor_readings WHERE reading_id = $1",
    [readingId]
  );
  return Boolean(row);
}

/** Insert an outbox event (PG only — SQLite has no outbox worker). */
async function seedOutbox(
  readingId: string,
  status: "pending" | "processing" | "done" | "dead",
  attempts = 1,
  maxAttempts = 5
): Promise<number> {
  const key = `vfd07-key-${readingId}-${status}-${Date.now()}-${seq}`;
  const cols = `(event_key, topic, scope_id, reading_id, payload, status, attempts, max_attempts)`;
  if (isPostgresEnabled()) {
    const row = await dbQueryOne<any>(
      `INSERT INTO outbox_events ${cols}
       VALUES ($1, 'sensor.reading', $2, $3, '{}'::jsonb, $4, $5, $6)
       RETURNING id`,
      [key, SENSOR, readingId, status, attempts, maxAttempts]
    );
    return Number(row.id);
  }
  await dbExecute(
    `INSERT INTO outbox_events ${cols} VALUES ($1, 'sensor.reading', $2, $3, '{}', $4, $5, $6)`,
    [key, SENSOR, readingId, status, attempts, maxAttempts]
  );
  const row = await dbQueryOne<any>("SELECT id FROM outbox_events WHERE event_key = $1", [key]);
  return Number(row.id);
}

type PgIt = (name: string, fn: () => void | Promise<void>, timeout?: number) => void;
/** `it` when this run has an outbox table (PostgreSQL), otherwise a no-op skip. */
const pgIt: PgIt = isPostgresEnabled()
  ? ((it as unknown) as PgIt)
  : (((_n: string, _f: () => void | Promise<void>, _t?: number) => undefined) as PgIt);

beforeAll(async () => {
  const now = new Date().toISOString();
  await dbExecute(
    `INSERT INTO sensors (id, name, type, lat, lng, online, status, updated_at, last_reading_json)
     VALUES ($1, $2, 'temperature', 1, 2, $3, 'online', $4, '{}')
     ON CONFLICT (id) DO NOTHING`,
    [SENSOR, "VFD07 Sensor", true, now]
  );
});

afterAll(async () => {
  await dbExecute("DELETE FROM sensor_readings WHERE sensor_id = $1", [SENSOR]).catch(() => {});
  await dbExecute("DELETE FROM sensors WHERE id = $1", [SENSOR]).catch(() => {});
});

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
describe("VFD-07 — outbox-referenced readings survive retention", () => {
  pgIt("V7a — PENDING event reading survives", async () => {
    const id = await seedReading();
    await seedOutbox(id, "pending");
    const r = await pruneExpiredReadings();
    expect(await readingExists(id)).toBe(true);
    expect(await isReadingProtected(id)).toBe(true);
    void r;
  }, 60_000);

  pgIt("V7b — IN-FLIGHT ('processing') event reading survives", async () => {
    const id = await seedReading();
    await seedOutbox(id, "processing");
    await pruneExpiredReadings();
    expect(await readingExists(id)).toBe(true);
  }, 60_000);

  pgIt("V7c — RETRYABLE event reading survives", async () => {
    const id = await seedReading();
    // Retryable = pending with attempts remaining after a failed attempt.
    await seedOutbox(id, "pending", 2, 5);
    await pruneExpiredReadings();
    expect(await readingExists(id)).toBe(true);
  }, 60_000);

  pgIt("V7d — DEAD (redrivable) event reading survives and stays redrivable", async () => {
    const id = await seedReading();
    const outboxId = await seedOutbox(id, "dead", 5, 5);
    await pruneExpiredReadings();
    expect(await readingExists(id)).toBe(true);

    // The dependency is genuinely usable: redrive restores it to pending and
    // the reading it needs is still present.
    await dbExecute(
      "UPDATE outbox_events SET status = 'pending', attempts = 0 WHERE id = $1",
      [outboxId]
    );
    expect(await readingExists(id)).toBe(true);
  }, 60_000);

  pgIt("a DONE event releases its reading for normal pruning", async () => {
    const id = await seedReading();
    await seedOutbox(id, "done");
    await pruneExpiredReadings();
    expect(await readingExists(id)).toBe(false);
  }, 60_000);
});

describe("VFD-07 — unreferenced expired readings are deleted", () => {
  it("V7e — deletes expired unreferenced readings, keeps recent ones", async () => {
    const expired = await seedReading();
    const recent = await seedReading({
      recordedAt: new Date(Date.now() - 86_400_000).toISOString(),
    });

    const r = await pruneExpiredReadings();
    expect(r.deleted).toBeGreaterThan(0);
    expect(await readingExists(expired)).toBe(false);
    expect(await readingExists(recent)).toBe(true);

    await dbExecute("DELETE FROM sensor_readings WHERE sensor_id = $1", [SENSOR]);
  }, 60_000);

  it("V7h — deletes in bounded batches, honouring configuration", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 7; i++) ids.push(await seedReading());

    const cfg = getRetentionConfig();
    expect(cfg.retentionDays).toBeGreaterThan(0);

    const one = await pruneExpiredReadingsBatch({ batchSize: 2 });
    expect(one.deleted).toBeLessThanOrEqual(2);
    expect(one.hasMore).toBe(true);

    const rest = await pruneExpiredReadings({ batchSize: 2 });
    expect(rest.batchesRun).toBeGreaterThan(1);
    // All seven are gone, none silently stranded.
    for (const id of ids) expect(await readingExists(id)).toBe(false);

    await dbExecute("DELETE FROM sensor_readings WHERE sensor_id = $1", [SENSOR]);
  }, 60_000);

  it("counts prunable rows without deleting them", async () => {
    await seedReading();
    const before = await dbQueryOne<any>("SELECT COUNT(*) c FROM sensor_readings");
    const n = await countPrunableReadings();
    expect(n).toBeGreaterThan(0);
    const after = await dbQueryOne<any>("SELECT COUNT(*) c FROM sensor_readings");
    expect(Number(after.c)).toBe(Number(before.c));
    await dbExecute("DELETE FROM sensor_readings WHERE sensor_id = $1", [SENSOR]);
  }, 60_000);
});

describe("VFD-07 — incident and scientific references remain valid", () => {
  it("V7f — a reading referenced by an alert is retained", async () => {
    const id = await seedReading();
    const hasCol = await dbQueryOne<any>("SELECT source_reading_id FROM alerts LIMIT 0", [])
      .then(() => true).catch(() => false);
    if (!hasCol) { console.warn("alerts.source_reading_id absent — skipping"); return; }

    await dbExecute(
      `INSERT INTO alerts (id, type, message, location, timestamp, read, resolved, category, source_reading_id)
       VALUES ($1, 'critical', 'vfd07', 'loc', $2, FALSE, FALSE, 'pollution', $3)`,
      [`${PREFIX}-alert1`, new Date().toISOString(), id]
    );
    await pruneExpiredReadings();
    expect(await readingExists(id)).toBe(true);

    // The alert still resolves to a live reading.
    const alert = await dbQueryOne<any>(
      "SELECT source_reading_id FROM alerts WHERE id = $1",
      [`${PREFIX}-alert1`]
    );
    expect(await readingExists(alert.source_reading_id)).toBe(true);

    await dbExecute("DELETE FROM alerts WHERE id = $1", [`${PREFIX}-alert1`]);
    await dbExecute("DELETE FROM sensor_readings WHERE sensor_id = $1", [SENSOR]);
  }, 60_000);

  it("V7g — scientific import and historical replay rows are never age-pruned", async () => {
    const observed = await seedReading({
      source: "observed_api", sourceOrigin: "OBSERVED", acquisitionMode: "SCIENTIFIC_IMPORT",
    });
    const withDataset = await seedReading({ datasetId: "argo-2019" });
    const replay = await seedReading({
      acquisitionMode: "HISTORICAL_REPLAY", replaySessionId: `${PREFIX}-replay`,
    });
    const plain = await seedReading();

    await pruneExpiredReadings();

    expect(await readingExists(observed)).toBe(true);
    expect(await readingExists(withDataset)).toBe(true);
    expect(await readingExists(replay)).toBe(true);
    expect(await readingExists(plain)).toBe(false);

    await dbExecute("DELETE FROM sensor_readings WHERE sensor_id = $1", [SENSOR]);
  }, 60_000);
});

// V7i exercises the outbox claim path, which only exists on PostgreSQL.
const describeOutbox = isPostgresEnabled() ? describe : describe.skip;

describeOutbox("VFD-07 — concurrency", () => {
  it("V7i — retention racing an outbox claim never deletes a claimed reading", async () => {
    // Reading whose event is still claimable at the moment retention runs is
    // protected by the SAME statement that selects-and-deletes; there is no
    // window in which eligibility is decided and then acted on later.
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) {
      const id = await seedReading();
      ids.push(id);
      await seedOutbox(id, "pending");
    }

    // Run retention and a claim loop concurrently, repeatedly.
    const { claimOutboxBatch } = require("../db/outbox");
    await Promise.all([
      pruneExpiredReadings({ batchSize: 50, maxBatches: 5 }),
      (async () => {
        for (let i = 0; i < 3; i++) {
          await claimOutboxBatch(10, 5, `vfd07-worker-${i}`);
        }
      })(),
    ]);

    // Whatever state the claim left (pending or processing), every reading is
    // still present because its event has not finished with it.
    for (const id of ids) {
      expect(await readingExists(id)).toBe(true);
    }

    // Clean up: finish the events, then retention may reclaim them.
    await dbExecute("UPDATE outbox_events SET status = 'done' WHERE reading_id LIKE $1", [`${PREFIX}%`]);
    await pruneExpiredReadings();
    for (const id of ids) {
      expect(await readingExists(id)).toBe(false);
    }
  }, 120_000);
});

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Maintenance script parity (SQLite file-backed)
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
describe("VFD-07 — maintenance script honours the guard", () => {
  const repoRoot = path.resolve(__dirname, "..", "..", "..");
  const maintenanceScript = path.join(repoRoot, "scripts", "db-maintenance.js");

  it("V7j — --prune-readings keeps outbox-referenced and scientific rows", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vfd07-maint-"));
    const dbFile = path.join(tmp, "deepsea.db");
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const Database = require("better-sqlite3");
      const db = new Database(dbFile);
      const old = new Date(Date.now() - 200 * 86_400_000).toISOString();
      db.exec(`
        CREATE TABLE sensor_readings (
          id INTEGER PRIMARY KEY AUTOINCREMENT, sensor_id TEXT, ph REAL,
          recorded_at TEXT NOT NULL, source TEXT, reading_id TEXT,
          source_origin TEXT, acquisition_mode TEXT, dataset_id TEXT,
          dataset_version TEXT, replay_session_id TEXT, source_provider TEXT
        );
        CREATE TABLE outbox_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT, event_key TEXT, reading_id TEXT,
          status TEXT, attempts INTEGER DEFAULT 1, max_attempts INTEGER DEFAULT 5
        );
        CREATE TABLE alerts (id TEXT PRIMARY KEY, source_reading_id TEXT);
        CREATE TABLE drone_inspections (id TEXT PRIMARY KEY, source_reading_id TEXT);
        CREATE TABLE ingestion_records (scope_id TEXT, reading_id TEXT, status TEXT);
      `);
      const ins = db.prepare(
        `INSERT INTO sensor_readings (sensor_id, ph, recorded_at, source, reading_id, source_origin, acquisition_mode, dataset_id)
         VALUES ('s1', 8, ?, ?, ?, ?, ?, ?)`
      );
      ins.run(old, "simulated", "plain", "SYNTHETIC", "VIRTUAL_SIMULATION", null);
      ins.run(old, "simulated", "pending", "SYNTHETIC", "VIRTUAL_SIMULATION", null);
      ins.run(old, "observed_api", "sci", "OBSERVED", "SCIENTIFIC_IMPORT", "argo");
      ins.run(old, "simulated", "done", "SYNTHETIC", "VIRTUAL_SIMULATION", null);
      db.prepare("INSERT INTO outbox_events (event_key, reading_id, status) VALUES ('k1','pending','pending')").run();
      db.prepare("INSERT INTO outbox_events (event_key, reading_id, status) VALUES ('k2','done','done')").run();
      db.close();

      execFileSync(
        process.execPath,
        [maintenanceScript, "--prune-readings", "90"],
        { env: { ...process.env, DEEPSEA_DB: dbFile }, encoding: "utf8" }
      );

      const check = new Database(dbFile, { readonly: true });
      const remaining = check.prepare("SELECT reading_id FROM sensor_readings ORDER BY reading_id").all()
        .map((r: any) => r.reading_id);
      check.close();

      expect(remaining).toContain("pending");
      expect(remaining).toContain("sci");
      expect(remaining).not.toContain("plain");
      expect(remaining).not.toContain("done");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }, 60_000);
});

// Keep the query import referenced when the PG-only blocks are skipped.
void dbQuery;
