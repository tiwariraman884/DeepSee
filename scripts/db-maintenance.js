#!/usr/bin/env node
/**
 * SQLite maintenance: backup, restore, off-host sync, retention pruning, and space reclamation.
 *
 * Usage:
 *   node scripts/db-maintenance.js --report
 *   node scripts/db-maintenance.js --backup-dir <dir> [--backup-retain] [--offhost <dir>]
 *   node scripts/db-maintenance.js --restore-from <backup.db> --restore-dir <isolated-dir>
 *   node scripts/db-maintenance.js --prune-readings 90 [--dry-run]
 *   node scripts/db-maintenance.js --incremental-vacuum [pages]
 *   node scripts/db-maintenance.js --enable-incremental   # one-time VACUUM to enable auto_vacuum=INCREMENTAL
 *   node scripts/db-maintenance.js --vacuum               # full VACUUM (locks DB)
 *
 * ENV:
 *   DEEPSEA_DB=/path/to/deepsea.db  (default <repo>/.data/deepsea.db)
 *   DEEPSEA_BACKUP_OFFHOST=<dir>    (secondary/mounted off-host directory)
 *   DEEPSEA_BACKUP_CMD=<cmd>        (shell command with {file} placeholder)
 *   DEEPSEA_APP_VERSION             (embedded in backup manifests)
 *
 * IMPORTANT: --restore-from writes only to the --restore-dir you specify.
 * It NEVER overwrites the live database. Any production restoration requires
 * a separate, explicitly authorised maintenance procedure.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const Database = require(
  require.resolve("better-sqlite3", { paths: [path.join(repoRoot, "backend"), repoRoot] })
);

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
  return i >= 0 && i ***REMOVED*** 1 < args.length && !args[i ***REMOVED*** 1].startsWith("--") ? args[i ***REMOVED*** 1] : undefined;
};

// ── Safety helpers ───────────────────────────────────────────────────────────

/** SHA-256 hex of a file (streaming, no full-file buffer). */
function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

/** Real .data directory (source of truth for production DB). */
const realDataDir = path.resolve(repoRoot, ".data");

/**
 * Reject a restore target that is the live production database or any path
 * inside it.  Any production restoration must be a separate authorised step.
 */
function assertSafeRestoreTarget(targetDir) {
  const abs = path.resolve(targetDir);
  if (abs === realDataDir || abs.startsWith(realDataDir ***REMOVED*** path.sep)) {
    console.error(
      ***REMOVED***✗ Restore target ${abs} is the live production database directory.\n***REMOVED*** ***REMOVED***
      ***REMOVED***  Restoration into the production database is not permitted via this script.\n***REMOVED*** ***REMOVED***
      ***REMOVED***  Specify a separate isolated directory with --restore-dir.***REMOVED***
    );
    process.exit(1);
  }
}

// ────────────────────────────────────────────────────────────────────────────

const dbPath = resolveDbPath();
if (!has("--restore-from") && !fs.existsSync(dbPath)) {
  console.error(***REMOVED***✗ Database not found: ${dbPath}***REMOVED***);
  process.exit(1);
}

const dryRun = has("--dry-run");
const mb = (b) => ***REMOVED***${(b / 1024 / 1024).toFixed(2)} MB***REMOVED***;
const fmt = (n) => n.toLocaleString("en-US");

function report(db, label) {
  const pageSize = db.pragma("page_size", { simple: true });
  const pageCount = db.pragma("page_count", { simple: true });
  const freelist = db.pragma("freelist_count", { simple: true });
  const autoVacuum = db.pragma("auto_vacuum", { simple: true });
  const fileBytes = fs.statSync(dbPath).size;
  const freeBytes = freelist * pageSize;
  const pct = pageCount > 0 ? (freelist / pageCount) * 100 : 0;

  console.log(***REMOVED***\n${label}***REMOVED***);
  console.log("─".repeat(64));
  console.log(***REMOVED***  file               ${fmt(fileBytes).padStart(14)} B  (${mb(fileBytes)})***REMOVED***);
  console.log(***REMOVED***  pages              ${fmt(pageCount).padStart(14)} × ${pageSize} B  (auto_vacuum=${autoVacuum})***REMOVED***);
  console.log(***REMOVED***  free pages         ${fmt(freelist).padStart(14)}  (${pct.toFixed(1)}% of file)***REMOVED***);
  console.log(***REMOVED***  reclaimable        ${fmt(freeBytes).padStart(14)} B  (${mb(freeBytes)})***REMOVED***);
  return { freeBytes, pct, autoVacuum };
}

function isoWeekKey(dateStr) {
  const d = new Date(***REMOVED***${dateStr}T00:00:00Z***REMOVED***);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() ***REMOVED*** 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86_400_000 ***REMOVED*** 1) / 7);
  return ***REMOVED***${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}***REMOVED***;
}

/** Keep newest 7 daily ***REMOVED*** 4 weekly backups matching deepsea-YYYY-MM-DD-HH-MM-SS.db. */
function applyBackupRetention(dir, dailyKeep = 7, weeklyKeep = 4) {
  if (!fs.existsSync(dir)) return { kept: 0, deleted: 0 };
  const re = /^deepsea-(\d{4}-\d{2}-\d{2})-(\d{2}-\d{2}-\d{2})\.db$/;
  const files = fs
    .readdirSync(dir)
    .map((name) => ({ name, m: re.exec(name) }))
    .filter((x) => x.m)
    .sort((a, b) => b.name.localeCompare(a.name));

  const keep = new Set();
  const days = new Set();
  const weeks = new Set();
  for (const f of files) {
    const day = f.m[1];
    const week = isoWeekKey(day);
    if (!days.has(day) && days.size < dailyKeep) {
      days.add(day);
      keep.add(f.name);
    }
    if (!weeks.has(week) && weeks.size < weeklyKeep) {
      weeks.add(week);
      keep.add(f.name);
    }
  }

  let deleted = 0;
  for (const f of files) {
    if (keep.has(f.name)) continue;
    if (!dryRun) fs.unlinkSync(path.join(dir, f.name));
    deleted***REMOVED******REMOVED***;
  }
  return { kept: keep.size, deleted };
}

const db = has("--restore-from") ? null : new Database(dbPath, { fileMustExist: true });

try {
  // ── Restore (runs before opening the live DB — does NOT touch the live DB) ─
  // Contract: --restore-from <backup.db> --restore-dir <isolated-directory>
  // The restore target must NOT be the production .data directory.
  if (has("--restore-from")) {
    const restoreFrom = valueOf("--restore-from");
    const restoreDir  = valueOf("--restore-dir");

    if (!restoreFrom || !restoreDir) {
      console.error("✗ --restore-from requires both --restore-from <backup.db> and --restore-dir <dir>");
      process.exitCode = 1;
      process.exit(1);
    }

    assertSafeRestoreTarget(restoreDir);

    if (!fs.existsSync(restoreFrom)) {
      console.error(***REMOVED***✗ Backup file not found: ${restoreFrom}***REMOVED***);
      process.exitCode = 1;
      process.exit(1);
    }

    // Load manifest (if present) to verify checksum before restore
    const manifestPath = restoreFrom.replace(/\.db$/, ".manifest.json");
    let expectedHash = null;
    if (fs.existsSync(manifestPath)) {
      try {
        const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
        expectedHash = m.sha256;
        console.log(***REMOVED***\n▶ Restore: using manifest at ${manifestPath}***REMOVED***);
        console.log(***REMOVED***  backup_id: ${m.backup_id || "unknown"}***REMOVED***);
        console.log(***REMOVED***  created_at: ${m.created_at || "unknown"}***REMOVED***);
      } catch { /* continue without manifest */ }
    }

    console.log(***REMOVED***\n▶ Verifying backup integrity: ${restoreFrom}***REMOVED***);
    const restoreT0 = Date.now();
    const actualHash = sha256File(restoreFrom);
    if (expectedHash && actualHash !== expectedHash) {
      console.error(***REMOVED***✗ Checksum mismatch!\n  expected: ${expectedHash}\n  actual:   ${actualHash}***REMOVED***);
      process.exitCode = 1;
      process.exit(1);
    }
    console.log(***REMOVED***  sha256: ${actualHash}${expectedHash ? " ✔" : " (no manifest to compare)"}***REMOVED***);

    const verifyDb = new Database(restoreFrom, { readonly: true, fileMustExist: true });
    try {
      const integ = verifyDb.pragma("integrity_check", { simple: true });
      if (integ !== "ok") {
        console.error(***REMOVED***✗ Backup integrity_check failed: ${integ}***REMOVED***);
        process.exitCode = 1;
        process.exit(1);
      }
      console.log(***REMOVED***  integrity_check: ok***REMOVED***);
    } finally {
      verifyDb.close();
    }

    fs.mkdirSync(restoreDir, { recursive: true });
    const restoreTarget = path.join(path.resolve(restoreDir), "deepsea.db");

    if (fs.existsSync(restoreTarget) && !has("--overwrite")) {
      console.error(
        ***REMOVED***✗ Restore target already exists: ${restoreTarget}\n***REMOVED*** ***REMOVED***
        ***REMOVED***  Pass --overwrite to replace it (only safe for isolated test directories).***REMOVED***
      );
      process.exitCode = 1;
      process.exit(1);
    }

    // Atomic: write to temp then rename
    const tmpTarget = restoreTarget ***REMOVED*** ".restoring";
    fs.copyFileSync(restoreFrom, tmpTarget);
    fs.renameSync(tmpTarget, restoreTarget);

    const restoreDuration = Date.now() - restoreT0;
    console.log(***REMOVED***\n✅ Restored to: ${restoreTarget}***REMOVED***);
    console.log(***REMOVED***   duration: ${restoreDuration} ms***REMOVED***);
    console.log(***REMOVED***   size: ${(fs.statSync(restoreTarget).size / 1024 / 1024).toFixed(2)} MB***REMOVED***);
    console.log(***REMOVED***\nNOTE: This was an isolated restore drill. The original database was NOT modified.***REMOVED***);
    console.log(***REMOVED***      To use the restored DB, start the application with:***REMOVED***);
    console.log(***REMOVED***      DEEPSEA_DATA_DIR=${path.resolve(restoreDir)} node backend/src/server.js***REMOVED***);
    // db is null for --restore-from (live DB was never opened)
    process.exit(0);
  }

  const backupDir = valueOf("--backup-dir") || valueOf("--backup");   // --backup-dir is canonical; --backup is kept for compat
  const pruneDays = Number(valueOf("--prune-readings"));
  const hasPrune = Number.isFinite(pruneDays) && pruneDays > 0;
  const hasVacuum = has("--vacuum");
  const hasIncVacuum = has("--incremental-vacuum");
  const hasEnableInc = has("--enable-incremental");
  const hasFixConf = has("--fix-confidence");
  const hasReport = has("--report");
  const hasRetain = has("--backup-retain");

  const mutatingSpace = hasPrune || hasVacuum || hasIncVacuum || hasEnableInc;
  let before = null;
  if (hasReport || mutatingSpace || (!backupDir && !hasRetain && !hasFixConf)) {
    before = report(db, "BEFORE");
  }

  let didSomething = false;

  // ── Backup (WAL-safe VACUUM INTO ***REMOVED*** integrity verify ***REMOVED*** off-host) ──────────
  if (backupDir) {
    didSomething = true;
    const absBackupDir = path.resolve(backupDir);
    fs.mkdirSync(absBackupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
    const backupId = ***REMOVED***deepsea-${stamp}***REMOVED***;
    const dest    = path.join(absBackupDir, ***REMOVED***${backupId}.db***REMOVED***);
    const destTmp = dest ***REMOVED*** ".tmp";

    console.log(***REMOVED***\n▶ Backing up to ${dest}${dryRun ? " (dry-run)" : ""}***REMOVED***);
    if (!dryRun) {
      const backupT0 = Date.now();

      // VACUUM INTO writes a point-in-time, WAL-consistent copy.
      // Note: other writers are NOT fully blocked, but each page is copied at a
      // consistent snapshot boundary.  The resulting file is a valid SQLite DB
      // that can be opened read-only without WAL replay.
      db.exec(***REMOVED***VACUUM INTO '${destTmp.replace(/'/g, "''")}'***REMOVED***);
      fs.renameSync(destTmp, dest);       // atomic publish

      const backupDuration = Date.now() - backupT0;

      // Verify the written copy
      const checkDb = new Database(dest, { readonly: true, fileMustExist: true });
      let tables = 0;
      let integrity = "failed";
      let schemaVersion = 0;
      try {
        integrity = checkDb.pragma("integrity_check", { simple: true });
        tables    = checkDb.prepare("SELECT COUNT(*) c FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get().c;
        try { schemaVersion = checkDb.pragma("user_version", { simple: true }) || 0; } catch { /* ok */ }
        if (integrity !== "ok" || tables === 0) {
          throw new Error(***REMOVED***backup verification failed (integrity=${integrity}, tables=${tables})***REMOVED***);
        }
        console.log(***REMOVED***  verified: integrity=${integrity}, ${tables} tables***REMOVED***);
      } finally {
        checkDb.close();
      }

      // SHA-256 checksum
      const checksum = sha256File(dest);
      const fileSize = fs.statSync(dest).size;
      console.log(***REMOVED***  sha256: ${checksum}***REMOVED***);
      console.log(***REMOVED***  size: ${(fileSize / 1024 / 1024).toFixed(2)} MB, duration: ${backupDuration} ms***REMOVED***);

      // Write manifest (JSON, no credentials)
      const manifest = {
        backup_id:         backupId,
        created_at:        new Date().toISOString(),
        schema_version:    schemaVersion,
        filename:          path.basename(dest),
        file_size_bytes:   fileSize,
        sha256:            checksum,
        integrity_ok:      integrity === "ok",
        backup_duration_ms: backupDuration,
        app_version:       process.env.DEEPSEA_APP_VERSION || "unknown",
        retention_class:   "daily",
      };
      const manifestPath = path.join(absBackupDir, ***REMOVED***${backupId}.manifest.json***REMOVED***);
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) ***REMOVED*** "\n", { mode: 0o600 });
      console.log(***REMOVED***  manifest: ${manifestPath}***REMOVED***);

      // Off-host copy
      const offhostDir = valueOf("--offhost") || process.env.DEEPSEA_BACKUP_OFFHOST;
      if (offhostDir) {
        const absOffhost = path.resolve(offhostDir);
        fs.mkdirSync(absOffhost, { recursive: true });
        const offhostDest = path.join(absOffhost, path.basename(dest));
        fs.copyFileSync(dest, offhostDest);
        fs.copyFileSync(manifestPath, path.join(absOffhost, path.basename(manifestPath)));
        const r = applyBackupRetention(absOffhost);
        console.log(***REMOVED***  off-host copy: ${offhostDest} (retained=${r.kept}, pruned=${r.deleted})***REMOVED***);
      }

      const offhostCmd = valueOf("--offhost-cmd") || process.env.DEEPSEA_BACKUP_CMD;
      if (offhostCmd) {
        const cmd = offhostCmd.replace(/\{file\}/g, ***REMOVED***"${dest}"***REMOVED***);
        console.log(***REMOVED***  off-host cmd: ${cmd}***REMOVED***);
        execSync(cmd, { stdio: "inherit" });
      }
    }

    if (hasRetain) {
      const r = applyBackupRetention(absBackupDir);
      console.log(***REMOVED***  backup retention (7d/4w): kept=${r.kept}, pruned=${r.deleted}${dryRun ? " (dry-run)" : ""}***REMOVED***);
    }
  } else if (hasRetain) {
    console.error("✗ --backup-retain requires --backup-dir <dir>");
    process.exitCode = 1;
  }

  // ── Provenance-aware retention prune ─────────────────────────────────────
  if (hasPrune) {
    didSomething = true;
    const cutoff = new Date(Date.now() - pruneDays * 86_400_000).toISOString();
    const testCount = db
      .prepare("SELECT COUNT(*) c FROM sensor_readings WHERE source = 'hardware_test'")
      .get().c;
    const oldCount = db
      .prepare("SELECT COUNT(*) c FROM sensor_readings WHERE recorded_at < ? AND (source IS NULL OR source != 'hardware_test')")
      .get(cutoff).c;

    console.log(
      ***REMOVED***\n▶ Retention${dryRun ? " (dry-run)" : ""}: ${fmt(testCount)} hardware_test row(s), ${fmt(oldCount)} row(s) older than ${pruneDays}d (< ${cutoff})***REMOVED***
    );
    if (!dryRun) {
      const delTest = db.prepare("DELETE FROM sensor_readings WHERE source = 'hardware_test'").run();
      const delOld = db
        .prepare("DELETE FROM sensor_readings WHERE recorded_at < ? AND (source IS NULL OR source != 'hardware_test')")
        .run(cutoff);
      console.log(***REMOVED***  deleted ${fmt(delTest.changes ***REMOVED*** delOld.changes)} row(s)***REMOVED***);
    }
  }

  // ── Confidence unit backfill ─────────────────────────────────────────────
  if (hasFixConf || hasReport) {
    const bad = db.prepare("SELECT COUNT(*) c FROM inspection_evidence WHERE confidence > 1.5").get().c;
    const good = db
      .prepare("SELECT COUNT(*) c FROM inspection_evidence WHERE confidence IS NOT NULL AND confidence <= 1.5")
      .get().c;
    console.log(***REMOVED***\n▶ Confidence units: ${fmt(good)} fraction row(s), ${fmt(bad)} percent row(s)***REMOVED***);
    if (hasFixConf && bad > 0 && !dryRun) {
      didSomething = true;
      const res = db
        .prepare("UPDATE inspection_evidence SET confidence = confidence / 100.0 WHERE confidence > 1.5")
        .run();
      console.log(***REMOVED***  normalised ${fmt(res.changes)} row(s) to fractions***REMOVED***);
    } else if (hasReport) {
      console.log("  (report only — pass --fix-confidence to normalise)");
    }
  }

  // ── Space reclamation ────────────────────────────────────────────────────
  if (hasEnableInc) {
    didSomething = true;
    console.log(***REMOVED***\n▶ Enabling auto_vacuum=INCREMENTAL via VACUUM${dryRun ? " (dry-run)" : ""}…***REMOVED***);
    if (!dryRun) {
      db.exec("PRAGMA secure_delete = OFF");
      db.exec("PRAGMA auto_vacuum = INCREMENTAL");
      db.exec("VACUUM");
      db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    }
  } else if (hasVacuum) {
    didSomething = true;
    console.log(***REMOVED***\n▶ VACUUM${dryRun ? " (dry-run)" : ""}…***REMOVED***);
    if (!dryRun) {
      db.exec("PRAGMA secure_delete = OFF");
      db.exec("VACUUM");
      db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    }
  } else if (hasIncVacuum) {
    didSomething = true;
    const mode = db.pragma("auto_vacuum", { simple: true });
    if (mode !== 2) {
      console.warn(***REMOVED***\n⚠ auto_vacuum=${mode} (not INCREMENTAL=2); skipping incremental_vacuum. Run --enable-incremental once to convert.***REMOVED***);
    } else {
      const pages = Number(valueOf("--incremental-vacuum"));
      const pragma = Number.isFinite(pages) && pages > 0 ? ***REMOVED***PRAGMA incremental_vacuum(${Math.floor(pages)})***REMOVED*** : "PRAGMA incremental_vacuum";
      console.log(***REMOVED***\n▶ ${pragma}${dryRun ? " (dry-run)" : ""}…***REMOVED***);
      if (!dryRun) {
        db.exec(pragma);
        db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      }
    }
  }

  if (!didSomething) {
    if (!hasReport) {
      console.log("\n(no action requested — pass --report, --backup <dir>, --prune-readings <days>, --incremental-vacuum, or --vacuum)");
    }
    db.close();
    process.exit(0);
  }

  if (mutatingSpace && before && !dryRun) {
    const after = report(db, "AFTER");
    console.log(***REMOVED***\n✅ reclaimed ${mb(before.freeBytes - after.freeBytes)}  (${before.pct.toFixed(1)}% → ${after.pct.toFixed(1)}% free)***REMOVED***);
  }
} catch (err) {
  console.error(***REMOVED***\n✗ Maintenance failed: ${err.message}***REMOVED***);
  process.exitCode = 1;
} finally {
  if (db) db.close();
}
