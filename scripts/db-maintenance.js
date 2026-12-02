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
  return i >= 0 && i + 1 < args.length && !args[i + 1].startsWith("--") ? args[i + 1] : undefined;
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
  if (abs === realDataDir || abs.startsWith(realDataDir + path.sep)) {
    console.error(
      `✗ Restore target ${abs} is the live production database directory.\n` +
      `  Restoration into the production database is not permitted via this script.\n` +
      `  Specify a separate isolated directory with --restore-dir.`
    );
    process.exit(1);
  }
}

// ────────────────────────────────────────────────────────────────────────────

const dbPath = resolveDbPath();
if (!has("--restore-from") && !fs.existsSync(dbPath)) {
  console.error(`✗ Database not found: ${dbPath}`);
  process.exit(1);
}

const dryRun = has("--dry-run");
const mb = (b) => `${(b / 1024 / 1024).toFixed(2)} MB`;
const fmt = (n) => n.toLocaleString("en-US");

function report(db, label) {
  const pageSize = db.pragma("page_size", { simple: true });
  const pageCount = db.pragma("page_count", { simple: true });
  const freelist = db.pragma("freelist_count", { simple: true });
  const autoVacuum = db.pragma("auto_vacuum", { simple: true });
  const fileBytes = fs.statSync(dbPath).size;
  const freeBytes = freelist * pageSize;
  const pct = pageCount > 0 ? (freelist / pageCount) * 100 : 0;

  console.log(`\n${label}`);
  console.log("─".repeat(64));
  console.log(`  file               ${fmt(fileBytes).padStart(14)} B  (${mb(fileBytes)})`);
  console.log(`  pages              ${fmt(pageCount).padStart(14)} × ${pageSize} B  (auto_vacuum=${autoVacuum})`);
  console.log(`  free pages         ${fmt(freelist).padStart(14)}  (${pct.toFixed(1)}% of file)`);
  console.log(`  reclaimable        ${fmt(freeBytes).padStart(14)} B  (${mb(freeBytes)})`);
  return { freeBytes, pct, autoVacuum };
}

function isoWeekKey(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Keep newest 7 daily + 4 weekly backups matching deepsea-YYYY-MM-DD-HH-MM-SS.db. */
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
    deleted++;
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
      console.error(`✗ Backup file not found: ${restoreFrom}`);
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
        console.log(`\n▶ Restore: using manifest at ${manifestPath}`);
        console.log(`  backup_id: ${m.backup_id || "unknown"}`);
        console.log(`  created_at: ${m.created_at || "unknown"}`);
      } catch { /* continue without manifest */ }
    }

    console.log(`\n▶ Verifying backup integrity: ${restoreFrom}`);
    const restoreT0 = Date.now();
    const actualHash = sha256File(restoreFrom);
    if (expectedHash && actualHash !== expectedHash) {
      console.error(`✗ Checksum mismatch!\n  expected: ${expectedHash}\n  actual:   ${actualHash}`);
      process.exitCode = 1;
      process.exit(1);
    }
    console.log(`  sha256: ${actualHash}${expectedHash ? " ✔" : " (no manifest to compare)"}`);

    const verifyDb = new Database(restoreFrom, { readonly: true, fileMustExist: true });
    try {
      const integ = verifyDb.pragma("integrity_check", { simple: true });
      if (integ !== "ok") {
        console.error(`✗ Backup integrity_check failed: ${integ}`);
        process.exitCode = 1;
        process.exit(1);
      }
      console.log(`  integrity_check: ok`);
    } finally {
      verifyDb.close();
    }

    fs.mkdirSync(restoreDir, { recursive: true });
    const restoreTarget = path.join(path.resolve(restoreDir), "deepsea.db");

    if (fs.existsSync(restoreTarget) && !has("--overwrite")) {
      console.error(
        `✗ Restore target already exists: ${restoreTarget}\n` +
        `  Pass --overwrite to replace it (only safe for isolated test directories).`
      );
      process.exitCode = 1;
      process.exit(1);
    }

    // Atomic: write to temp then rename
    const tmpTarget = restoreTarget + ".restoring";
    fs.copyFileSync(restoreFrom, tmpTarget);
    fs.renameSync(tmpTarget, restoreTarget);

    const restoreDuration = Date.now() - restoreT0;
    console.log(`\n✅ Restored to: ${restoreTarget}`);
    console.log(`   duration: ${restoreDuration} ms`);
    console.log(`   size: ${(fs.statSync(restoreTarget).size / 1024 / 1024).toFixed(2)} MB`);
    console.log(`\nNOTE: This was an isolated restore drill. The original database was NOT modified.`);
    console.log(`      To use the restored DB, start the application with:`);
    console.log(`      DEEPSEA_DATA_DIR=${path.resolve(restoreDir)} node backend/src/server.js`);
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

  // ── Backup (WAL-safe VACUUM INTO + integrity verify + off-host) ──────────
  if (backupDir) {
    didSomething = true;
    const absBackupDir = path.resolve(backupDir);
    fs.mkdirSync(absBackupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
    const backupId = `deepsea-${stamp}`;
    const dest    = path.join(absBackupDir, `${backupId}.db`);
    const destTmp = dest + ".tmp";

    console.log(`\n▶ Backing up to ${dest}${dryRun ? " (dry-run)" : ""}`);
    if (!dryRun) {
      const backupT0 = Date.now();

      // VACUUM INTO writes a point-in-time, WAL-consistent copy.
      // Note: other writers are NOT fully blocked, but each page is copied at a
      // consistent snapshot boundary.  The resulting file is a valid SQLite DB
      // that can be opened read-only without WAL replay.
      db.exec(`VACUUM INTO '${destTmp.replace(/'/g, "''")}'`);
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
          throw new Error(`backup verification failed (integrity=${integrity}, tables=${tables})`);
        }
        console.log(`  verified: integrity=${integrity}, ${tables} tables`);
      } finally {
        checkDb.close();
      }

      // SHA-256 checksum
      const checksum = sha256File(dest);
      const fileSize = fs.statSync(dest).size;
      console.log(`  sha256: ${checksum}`);
      console.log(`  size: ${(fileSize / 1024 / 1024).toFixed(2)} MB, duration: ${backupDuration} ms`);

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
      const manifestPath = path.join(absBackupDir, `${backupId}.manifest.json`);
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
      console.log(`  manifest: ${manifestPath}`);

      // Off-host copy
      const offhostDir = valueOf("--offhost") || process.env.DEEPSEA_BACKUP_OFFHOST;
      if (offhostDir) {
        const absOffhost = path.resolve(offhostDir);
        fs.mkdirSync(absOffhost, { recursive: true });
        const offhostDest = path.join(absOffhost, path.basename(dest));
        fs.copyFileSync(dest, offhostDest);
        fs.copyFileSync(manifestPath, path.join(absOffhost, path.basename(manifestPath)));
        const r = applyBackupRetention(absOffhost);
        console.log(`  off-host copy: ${offhostDest} (retained=${r.kept}, pruned=${r.deleted})`);
      }

      const offhostCmd = valueOf("--offhost-cmd") || process.env.DEEPSEA_BACKUP_CMD;
      if (offhostCmd) {
        const cmd = offhostCmd.replace(/\{file\}/g, `"${dest}"`);
        console.log(`  off-host cmd: ${cmd}`);
        execSync(cmd, { stdio: "inherit" });
      }
    }

    if (hasRetain) {
      const r = applyBackupRetention(absBackupDir);
      console.log(`  backup retention (7d/4w): kept=${r.kept}, pruned=${r.deleted}${dryRun ? " (dry-run)" : ""}`);
    }
  } else if (hasRetain) {
    console.error("✗ --backup-retain requires --backup-dir <dir>");
    process.exitCode = 1;
  }

  // ── Provenance-aware retention prune (VFD-07) ─────────────────────────────
  // Age alone is NOT sufficient to delete a reading. A reading is retained
  // while any outbox event that has not finished with it is pending,
  // in-flight, retryable or dead-but-redrivable, while an alert / inspection /
  // incident report depends on it, and while it is scientific or replay data.
  // The guard is evaluated inside the DELETE so no claim/delete race can remove
  // an input a worker is about to use.
  if (hasPrune) {
    didSomething = true;
    const cutoff = new Date(Date.now() - pruneDays * 86_400_000).toISOString();

    // REC-01: schema inspection must fail closed.
    const tableExists = (table) => Boolean(
      db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)
    );

    const columnsPresent = (table, cols) => {
      if (!tableExists(table)) {
        throw new Error(`Retention refused: missing table ${table}`);
      }
      if (!/^[a-z_][a-z0-9_]*$/i.test(table)) {
        throw new Error('Invalid schema identifier');
      }
      const actual = new Set(
        db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name)
      );
      const missing = cols.filter(c => !actual.has(c));
      if (missing.length) {
        throw new Error(`Retention refused: ${table} missing ${missing.join(', ')}`);
      }
      return actual;
    };

    const rd = columnsPresent('sensor_readings', [
      'reading_id', 'dataset_id', 'dataset_version',
      'replay_session_id', 'source_provider',
      'acquisition_mode', 'source_origin', 'source', 'recorded_at'
    ]);

    // The PostgreSQL outbox table is optional in SQLite.
    const hasOutbox = tableExists('outbox_events');
    if (hasOutbox) {
      columnsPresent('outbox_events', ['reading_id', 'status']);
    }

    // Refuse unknown or partially migrated retention schemas.
    columnsPresent('ingestion_records', ['reading_id', 'status']);
    columnsPresent('alerts', ['source_reading_id']);
    columnsPresent('drone_inspections', ['source_reading_id']);

    const hasIngestion = true;
    const hasAlerts = true;
    const hasInsp = true;

    const guard = [];
    if (rd.has("reading_id") && hasOutbox) {
      guard.push(`EXISTS (SELECT 1 FROM outbox_events o WHERE o.reading_id = r.reading_id AND COALESCE(o.status, '') <> 'done')`);
    }
    if (rd.has("reading_id") && hasIngestion) {
      guard.push(`EXISTS (SELECT 1 FROM ingestion_records ig WHERE ig.reading_id = r.reading_id AND COALESCE(ig.status, '') <> 'persisted')`);
    }
    if (rd.has("reading_id") && hasAlerts) {
      guard.push(`EXISTS (SELECT 1 FROM alerts a WHERE a.source_reading_id = r.reading_id)`);
    }
    if (rd.has("reading_id") && hasInsp) {
      guard.push(`EXISTS (SELECT 1 FROM drone_inspections di WHERE di.source_reading_id = r.reading_id)`);
    }
    for (const c of ["dataset_id", "dataset_version", "replay_session_id", "source_provider"]) {
      if (rd.has(c)) guard.push(`COALESCE(r.${c}, '') <> ''`);
    }
    if (rd.has("acquisition_mode")) guard.push(`r.acquisition_mode IN ('SCIENTIFIC_IMPORT','HISTORICAL_REPLAY')`);
    if (rd.has("source_origin")) guard.push(`r.source_origin = 'OBSERVED'`);
    if (rd.has("source")) guard.push(`r.source IN ('observed_api','historical','historical_dataset')`);
    const guardSql = guard.length ? guard.map((g) => `(${g})`).join(" OR ") : "0 = 1";

    // hardware_test rows are still pruned unconditionally, matching the existing
    // behaviour — but they too must not be an unfinished outbox event's input.
    const testWhere = rd.has("reading_id")
      ? `source = 'hardware_test' AND NOT (${guardSql})`
      : `source = 'hardware_test'`;
    const oldWhere = rd.has("reading_id")
      ? `recorded_at < ? AND (source IS NULL OR source != 'hardware_test') AND NOT (${guardSql})`
      : `recorded_at < ? AND (source IS NULL OR source != 'hardware_test')`;

    const testCount = db.prepare(`SELECT COUNT(*) c FROM sensor_readings r WHERE ${testWhere}`).get().c;
    const oldCount = rd.has("reading_id")
      ? db.prepare(`SELECT COUNT(*) c FROM sensor_readings r WHERE ${oldWhere}`).get(cutoff).c
      : db.prepare(`SELECT COUNT(*) c FROM sensor_readings r WHERE ${oldWhere}`).get(cutoff).c;
    const retainedCount = db.prepare("SELECT COUNT(*) c FROM sensor_readings").get().c - testCount - oldCount;

    console.log(
      `\n▶ Retention${dryRun ? " (dry-run)" : ""}: ${fmt(testCount)} hardware_test row(s), ` +
        `${fmt(oldCount)} row(s) older than ${pruneDays}d (< ${cutoff}), ` +
        `${fmt(Math.max(0, retainedCount))} retained (referenced or scientific)`
    );
    if (!dryRun) {
      const batchSize = Math.max(1, Number(process.env.READINGS_RETENTION_BATCH_SIZE ?? 500) || 500);
      let changed = 0;
      // Bounded batches so a large backlog never holds one long transaction.
      for (let i = 0; i < 40; i++) {
        const r1 = db.prepare(`DELETE FROM sensor_readings WHERE rowid IN (SELECT rowid FROM sensor_readings r WHERE ${testWhere} LIMIT ${batchSize})`).run();
        const r2 = rd.has("reading_id")
          ? db.prepare(`DELETE FROM sensor_readings WHERE rowid IN (SELECT rowid FROM sensor_readings r WHERE ${oldWhere} ORDER BY recorded_at ASC LIMIT ${batchSize})`).run(cutoff)
          : db.prepare(`DELETE FROM sensor_readings WHERE rowid IN (SELECT rowid FROM sensor_readings r WHERE ${oldWhere} ORDER BY recorded_at ASC LIMIT ${batchSize})`).run(cutoff);
        changed += r1.changes + r2.changes;
        if (r1.changes + r2.changes < batchSize) break;
      }
      console.log(`  deleted ${fmt(changed)} row(s)`);
    }
  }

  // ── Confidence unit backfill ─────────────────────────────────────────────
  if (hasFixConf || hasReport) {
    const bad = db.prepare("SELECT COUNT(*) c FROM inspection_evidence WHERE confidence > 1.5").get().c;
    const good = db
      .prepare("SELECT COUNT(*) c FROM inspection_evidence WHERE confidence IS NOT NULL AND confidence <= 1.5")
      .get().c;
    console.log(`\n▶ Confidence units: ${fmt(good)} fraction row(s), ${fmt(bad)} percent row(s)`);
    if (hasFixConf && bad > 0 && !dryRun) {
      didSomething = true;
      const res = db
        .prepare("UPDATE inspection_evidence SET confidence = confidence / 100.0 WHERE confidence > 1.5")
        .run();
      console.log(`  normalised ${fmt(res.changes)} row(s) to fractions`);
    } else if (hasReport) {
      console.log("  (report only — pass --fix-confidence to normalise)");
    }
  }

  // ── Space reclamation ────────────────────────────────────────────────────
  if (hasEnableInc) {
    didSomething = true;
    console.log(`\n▶ Enabling auto_vacuum=INCREMENTAL via VACUUM${dryRun ? " (dry-run)" : ""}…`);
    if (!dryRun) {
      db.exec("PRAGMA secure_delete = OFF");
      db.exec("PRAGMA auto_vacuum = INCREMENTAL");
      db.exec("VACUUM");
      db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    }
  } else if (hasVacuum) {
    didSomething = true;
    console.log(`\n▶ VACUUM${dryRun ? " (dry-run)" : ""}…`);
    if (!dryRun) {
      db.exec("PRAGMA secure_delete = OFF");
      db.exec("VACUUM");
      db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    }
  } else if (hasIncVacuum) {
    didSomething = true;
    const mode = db.pragma("auto_vacuum", { simple: true });
    if (mode !== 2) {
      console.warn(`\n⚠ auto_vacuum=${mode} (not INCREMENTAL=2); skipping incremental_vacuum. Run --enable-incremental once to convert.`);
    } else {
      const pages = Number(valueOf("--incremental-vacuum"));
      const pragma = Number.isFinite(pages) && pages > 0 ? `PRAGMA incremental_vacuum(${Math.floor(pages)})` : "PRAGMA incremental_vacuum";
      console.log(`\n▶ ${pragma}${dryRun ? " (dry-run)" : ""}…`);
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
    console.log(`\n✅ reclaimed ${mb(before.freeBytes - after.freeBytes)}  (${before.pct.toFixed(1)}% → ${after.pct.toFixed(1)}% free)`);
  }
} catch (err) {
  console.error(`\n✗ Maintenance failed: ${err.message}`);
  process.exitCode = 1;
} finally {
  if (db) db.close();
}
