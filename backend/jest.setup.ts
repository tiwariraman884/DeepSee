import fs from "fs";
import os from "os";
import path from "path";

process.env.AUTH_SECRET = process.env.AUTH_SECRET || "test-secret-for-jest";
/**
 * Explicit opt-in for the test-only auth bypass in src/lib/authMiddleware.ts.
 *
 * That bypass is now gated on THREE conditions: NODE_ENV=test, the presence of
 * JEST_WORKER_ID (which only Jest sets, inside a real test worker), and this
 * variable. Setting NODE_ENV=test on a deployed server is therefore no longer
 * sufficient to disable authentication, and assertSafeProductionAuth() refuses
 * to boot such a process.
 *
 * This file is loaded by Jest alone (jest.config.json → setupFiles) and is never
 * imported by the production server, so the opt-in cannot leak into a deployment.
 */
process.env.ALLOW_TEST_AUTH_BYPASS = "true";

/**
 * Test-only admin password. Declared here (jest.setup.ts is loaded for every
 * suite via setupFiles) so no test file needs a hardcoded fallback password:
 * an absent ADMIN_PASSWORD must fail loudly, not silently become a known secret.
 */
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "test-admin-password-for-jest";
/**
 * Jest setup — scoped console filter for noisy dependencies.
 *
 * searoute-js prints bare distance numbers (e.g. "1656") to stdout for every
 * route calculation. That is library chatter, not an application error, and it
 * pollutes test output. We drop ONLY console.log calls whose every argument is
 * a bare finite number; everything else (strings, objects, multi-arg calls)
 * passes through untouched, so genuine application errors stay visible.
 * Test-only: this file is loaded by Jest alone and never in production.
 */
const originalLog = console.log.bind(console);

console.log = (...args: Parameters<typeof console.log>) => {
  const isBareNumber =
    args.length > 0 &&
    args.every((a) => typeof a === "number" && Number.isFinite(a));
  if (isBareNumber) {
    // Only swallow the noise when it actually comes from searoute-js, so
    // genuine application logs that happen to be numeric still get printed.
    const stack = new Error().stack ?? "";
    if (stack.includes("searoute")) return;
  }
  // Background processes (the resident ML worker's stderr pump) can emit logs
  // after the test environment is torn down — Jest turns those into errors.
  try {
    originalLog(...args);
  } catch {
    /* environment already torn down */
  }
};

/**
 * ─── Test database isolation ──────────────────────────────────────────────────
 *
 * src/db/index.ts resolves the database to ***REMOVED***<repo>/.data/deepsea.db***REMOVED*** unless
 * DEEPSEA_DATA_DIR is set. Nothing used to set it, so every suite opened the
 * SAME file as a locally running dev server: tests rewrote the admin password
 * hash, flipped drone status/battery and inserted inspection rows into real
 * data. Suites also raced each other for the SQLite write lock.
 *
 * A fresh temp directory per Jest worker fixes both. The override is set only
 * when absent so an explicit DEEPSEA_DATA_DIR (CI, a debugging session) still
 * wins.
 */
// ── PostgreSQL test-schema isolation (when DATABASE_URL / PGHOST is set) ─────
if (process.env.DATABASE_URL?.trim() || process.env.PGHOST?.trim()) {
  const explicitSchema = process.env.PG_TEST_SCHEMA?.trim();
  if (explicitSchema && explicitSchema.toLowerCase() === "public" && process.env.ALLOW_TEST_ON_REAL_DB !== "1") {
    throw new Error(
      "[jest.setup] FAIL-CLOSED: Refusing to run tests against PostgreSQL 'public' schema. " ***REMOVED***
      "Unset PG_TEST_SCHEMA to auto-allocate an isolated deepsea_jest_* schema."
    );
  }
  if (!explicitSchema) {
    const workerId = process.env.JEST_WORKER_ID || "1";
    process.env.PG_TEST_SCHEMA = ***REMOVED***deepsea_jest_w${workerId}_${process.pid}***REMOVED***;
  }
}

// ── Canonical real-DB path (resolve symlinks so they can't bypass the guard) ──
const _realDataDir = (() => {
  const candidate = path.resolve(__dirname, "..", ".data");
  try { return fs.realpathSync(candidate); } catch { return candidate; }
})();

/** True when ***REMOVED***p***REMOVED*** is inside (or equal to) the real .data directory. */
function _isRealDataPath(p: string): boolean {
  let resolved: string;
  try { resolved = fs.realpathSync(p); } catch { resolved = path.resolve(p); }
  return resolved === _realDataDir || resolved.startsWith(_realDataDir ***REMOVED*** path.sep);
}

/** True when ***REMOVED***p***REMOVED*** looks like a known production DB path pattern. */
function _isProductionPath(p: string): boolean {
  const abs = path.resolve(p);
  // Block any path whose basename is deepsea.db and that lives in the repo .data
  if (_isRealDataPath(abs)) return true;
  // Also block relative aliases that resolve to .data (e.g. ".data", "./.data")
  if (_isRealDataPath(path.resolve(abs))) return true;
  return false;
}

if (!process.env.DEEPSEA_DATA_DIR) {
  // No override → allocate a fresh temp directory per Jest worker.
  process.env.DEEPSEA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-jest-"));
} else {
  const override = process.env.DEEPSEA_DATA_DIR.trim();
  const allowReal = process.env.ALLOW_TEST_ON_REAL_DB === "1";

  // Reject the real .data directory and any symlink that resolves into it.
  if (_isProductionPath(override) && !allowReal) {
    throw new Error(
      ***REMOVED***[jest.setup] FAIL-CLOSED: Refusing to run tests against the real database (${_realDataDir}). ***REMOVED*** ***REMOVED***
      ***REMOVED***Unset DEEPSEA_DATA_DIR or set ALLOW_TEST_ON_REAL_DB=1 only if you understand the consequences.***REMOVED***
    );
  }

  // Reject empty / whitespace-only overrides.
  if (override.length === 0) {
    throw new Error("[jest.setup] DEEPSEA_DATA_DIR is set but empty. Unset it to use an isolated temp directory.");
  }

  // Warn loudly if the real DB is intentionally unlocked.
  if (_isProductionPath(override) && allowReal) {
    console.warn(***REMOVED***[jest.setup] WARNING: ALLOW_TEST_ON_REAL_DB=1 — tests WILL read/write the real database at ${_realDataDir}***REMOVED***);
  }

  // Normalise to absolute path so db/index.ts sees a canonical path.
  process.env.DEEPSEA_DATA_DIR = path.isAbsolute(override)
    ? override
    : path.resolve(process.cwd(), override);
}

/**
 * ─── Deterministic fleet fixture ──────────────────────────────────────────────
 *
 * demo.test.ts, pipeline.test.ts and inspectionGuard.test.ts drive the real
 * dispatch path, which needs eligible drones and geolocated stations to exist.
 * They only ever ran ***REMOVED***UPDATE drones SET status='idle'***REMOVED***, so they silently relied
 * on the developer's seeded database — an empty (isolated) database would make
 * every one of them fail through no fault of their own.
 *
 * INSERT OR IGNORE keeps this additive and idempotent: the per-test UPDATEs
 * still control eligibility, exactly as before.
 */
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { getDb } = require("./src/db");
  const db = getDb();
  const now = new Date().toISOString();

  const insertDrone = db.prepare(
    ***REMOVED***INSERT OR IGNORE INTO drones
       (id, name, status, battery, lat, lng, depth, speed, region, last_update, current_mission_id)
     VALUES (?, ?, 'idle', 100, ?, ?, ?, 0, ?, ?, NULL)***REMOVED***
  );
  const fleet = [
    ["drn-test-1", "AquaDrone-Test-1", 18.10, -77.10, 12.0, "Test Region North"],
    ["drn-test-2", "AquaDrone-Test-2", 18.30, -77.40, 18.0, "Test Region Central"],
    ["drn-test-3", "AquaDrone-Test-3", 17.90, -76.80, 9.0, "Test Region South"],
  ];
  for (const [id, name, lat, lng, depth, region] of fleet as any[][]) {
    insertDrone.run(id, name, lat, lng, depth, region, now);
  }

  // MIGRATIONS already seed esp32_001; add further online stations so
  // pickScenarioSensor() can pick a target that differs from the last run.
  const insertSensor = db.prepare(
    ***REMOVED***INSERT OR IGNORE INTO sensors
       (id, name, type, lat, lng, online, status, updated_at, last_reading_json)
     VALUES (?, ?, 'temperature', ?, ?, 1, 'online', ?, '{}')***REMOVED***
  );
  // sensor_001 is referenced by name in demo.test.ts, pipeline.test.ts and
  // inspectionGuard.test.ts. It used to come from frontend/scripts/seed.ts, so
  // pointing the suite at an empty database left it missing and made dispatch
  // abort with "sensor location unknown" (4 guard tests ***REMOVED*** the pipeline E2E).
  insertSensor.run("sensor_001", "Temp Station Alpha", 18.25, -77.25, now);
  insertSensor.run("sns-test-1", "Test Station 1", 18.20, -77.20, now);
  insertSensor.run("sns-test-2", "Test Station 2", 18.40, -77.50, now);
} catch (err) {
  // Never mask a genuine setup problem behind a silent catch: surface it, but
  // do not abort the whole run from setup (a suite that needs the fleet will
  // fail loudly on its own assertions).
  console.error("[jest.setup] Could not seed the test fleet fixture:", err);
}
