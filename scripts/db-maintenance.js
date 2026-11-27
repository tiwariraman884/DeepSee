#!/usr/bin/env node
/**
 * SQLite maintenance: report space, optionally VACUUM, add a retention prune.
 *
 * ── Why ──────────────────────────────────────────────────────────────────────
 * ***REMOVED***VACUUM***REMOVED*** rewrites the whole database file. It is safe, but it:
 *   · needs free disk equal to roughly the current file size,
 *   · takes an exclusive lock (readers block) for its duration,
 *   · CANNOT run inside a transaction.
 *
 * So this is a deliberate, separate operation — never something the app does
 * silently at boot. Run it while the server is stopped.
 *
 * Usage:
 *   node scripts/db-maintenance.js --report              # read-only inspection
 *   node scripts/db-maintenance.js --vacuum              # reclaim free pages
 *   node scripts/db-maintenance.js --prune-readings 90   # delete readings older than 90 days
 *   node scripts/db-maintenance.js --vacuum --prune-readings 90
 *
 * ENV: DEEPSEA_DB=/path/to/deepsea.db (default <repo>/.data/deepsea.db)
 */
const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "..");
const Database = require(path.join(repoRoot, "backend", "node_modules", "better-sqlite3"));

function resolveDbPath() {
  if (process.env.DEEPSEA_DB) return path.resolve(process.env.DEEPSEA_DB);
  const dir = process.env.DEEPSEA_DATA_DIR
    ? path.resolve(process.env.DEEPSEA_DATA_DIR)
    : path.join(repoRoot, ".data");
  return path.join(dir, "deepsea.db");
}

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const valueOf = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i ***REMOVED*** 1] : undefined;
};

const dbPath = resolveDbPath();

if (!fs.existsSync(dbPath)) {
  console.error(***REMOVED***✗ Database not found: ${dbPath}***REMOVED***);
  process.exit(1);
}

const mb = (b) => ***REMOVED***${(b / 1024 / 1024).toFixed(2)} MB***REMOVED***;
const fmt = (n) => n.toLocaleString("en-US");

function report(db, label) {
  const pageSize = db.pragma("page_size", { simple: true });
  const pageCount = db.pragma("page_count", { simple: true });
  const freelist = db.pragma("freelist_count", { simple: true });
  const fileBytes = fs.statSync(dbPath).size;
  const freeBytes = freelist * pageSize;
  const pct = pageCount > 0 ? (freelist / pageCount) * 100 : 0;

  console.log(***REMOVED***\n${label}***REMOVED***);
  console.log("─".repeat(64));
  console.log(***REMOVED***  file               ${fmt(fileBytes).padStart(14)} B  (${mb(fileBytes)})***REMOVED***);
  console.log(***REMOVED***  pages              ${fmt(pageCount).padStart(14)} × ${pageSize} B***REMOVED***);
  console.log(***REMOVED***  free pages         ${fmt(freelist).padStart(14)}  (${pct.toFixed(1)}% of file)***REMOVED***);
  console.log(***REMOVED***  reclaimable        ${fmt(freeBytes).padStart(14)} B  (${mb(freeBytes)})***REMOVED***);
  console.log(***REMOVED***  after VACUUM ~     ${fmt((pageCount - freelist) * pageSize).padStart(14)} B  (${mb((pageCount - freelist) * pageSize)})***REMOVED***);
  return { freeBytes, pct };
}

const db = new Database(dbPath, { fileMustExist: true });

try {
  const before = report(db, "BEFORE");

  let didSomething = false;

  // ── Retention prune ──────────────────────────────────────────────────────
  const pruneDays = Number(valueOf("--prune-readings"));
  if (Number.isFinite(pruneDays) && pruneDays > 0) {
    didSomething = true;
    const cutoff = new Date(Date.now() - pruneDays * 86_400_000).toISOString();
    const count = db
      .prepare("SELECT COUNT(*) c FROM sensor_readings WHERE recorded_at < ?")
      .get(cutoff).c;
    console.log(***REMOVED***\n▶ Retention: deleting ${fmt(count)} sensor_readings older than ${pruneDays} days (before ${cutoff})***REMOVED***);
    const deleted = db.prepare("DELETE FROM sensor_readings WHERE recorded_at < ?").run(cutoff);
    console.log(***REMOVED***  deleted ${fmt(deleted.changes)} row(s)***REMOVED***);
  }

  // ── Confidence unit backfill ─────────────────────────────────────────────
  // Legacy rows written by the old ***REMOVED***inspectionAI***REMOVED*** bug store a PERCENT (50–100)
  // instead of a fraction (0–1). New writes are canonical, but existing rows
  // would keep ***REMOVED***AVG(confidence)***REMOVED*** meaningless until normalised. Each row stores
  // the SAME thing at 100x scale, so dividing by 100 is lossless.
  // Run with --report to see the count without changing anything.
  const backfill = has("--fix-confidence") || has("--report");
  if (backfill) {
    const bad = db
      .prepare("SELECT COUNT(*) c FROM inspection_evidence WHERE confidence > 1.5")
      .get().c;
    const good = db
      .prepare("SELECT COUNT(*) c FROM inspection_evidence WHERE confidence IS NOT NULL AND confidence <= 1.5")
      .get().c;
    console.log(***REMOVED***\n▶ Confidence units: ${fmt(good)} fraction row(s), ${fmt(bad)} percent row(s)***REMOVED***);
    if (has("--fix-confidence") && bad > 0) {
      didSomething = true;
      const res = db
        .prepare("UPDATE inspection_evidence SET confidence = confidence / 100.0 WHERE confidence > 1.5")
        .run();
      console.log(***REMOVED***  normalised ${fmt(res.changes)} row(s) to fractions***REMOVED***);
    } else if (has("--report")) {
      console.log("  (report only — pass --fix-confidence to normalise)");
    }
  }

  // ── VACUUM ───────────────────────────────────────────────────────────────
  if (has("--vacuum")) {
    didSomething = true;
    // VACUUM cannot run inside a transaction; better-sqlite3 runs statements
    // outside one by default, so no explicit transaction is opened here.
    console.log("\n▶ VACUUM (rewrites the file; needs ~current-size free disk)…");
    // SECURE_DELETE = OFF: we are reclaiming space, not scrubbing deleted
    // content. Set it to ON only if the file previously held real secrets.
    db.exec("PRAGMA secure_delete = OFF");
    db.exec("VACUUM");
    db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    console.log("  VACUUM complete");
  }

  if (!didSomething) {
    console.log("\n(no action requested — pass --vacuum and/or --prune-readings <days>)");
    db.close();
    process.exit(0);
  }

  const after = report(db, "AFTER");
  console.log(***REMOVED***\n✅ reclaimed ${mb(before.freeBytes - after.freeBytes)}  (${before.pct.toFixed(1)}% → ${after.pct.toFixed(1)}% free)***REMOVED***);
} catch (err) {
  console.error(***REMOVED***\n✗ Maintenance failed: ${err.message}***REMOVED***);
  process.exitCode = 1;
} finally {
  db.close();
}
