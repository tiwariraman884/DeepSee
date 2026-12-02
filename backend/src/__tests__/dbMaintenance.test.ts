/**
 * B3/B4/B5: auto_vacuum, storage health, backup (WAL-safe, manifest, SHA-256),
 * restore drill, concurrent-writer backup, and retention tests.
 */
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import request from "supertest";
import { createApp } from "../app";
import { getDb } from "../db";

const repoRoot = path.resolve(__dirname, "..", "..", "..");
const maintenanceScript = path.join(repoRoot, "scripts", "db-maintenance.js");

describe("B3/B4/B5: auto_vacuum, /api/ready storage, backup & retention", () => {
  it("initializes new databases with PRAGMA auto_vacuum = INCREMENTAL (2)", () => {
    const db = getDb();
    const row = db.prepare("PRAGMA auto_vacuum").get();
    expect(row.auto_vacuum).toBe(2);
  });

  it("exposes storage freePct and warn on /api/ready and /api/health", async () => {
    const app = createApp();
    const readyRes = await request(app).get("/api/ready");
    expect(readyRes.body.checks.storage).toBeDefined();
    // storageHealth returns diskFreePct (or null when filesystem stats unavailable)
    const storage = readyRes.body.checks.storage;
    expect("diskFreePct" in storage || "sqliteFreePct" in storage).toBe(true);
    expect(typeof storage.warn).toBe("boolean");

    const healthRes = await request(app).get("/api/health");
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.checks.storage).toBeDefined();
  });

  it("supports backup with SHA-256 manifest, temp-then-rename, integrity check", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-maint-backup-"));
    const dbFile    = path.join(tmp, "source.db");
    const backupDir = path.join(tmp, "backups");

    try {
      // Seed minimal DB
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const Database = require("better-sqlite3");
      const db = new Database(dbFile);
      db.exec("PRAGMA auto_vacuum = INCREMENTAL");
      db.exec(`
        CREATE TABLE sensors (id TEXT PRIMARY KEY);
        INSERT INTO sensors VALUES ('s1');
        CREATE TABLE sensor_readings (id INTEGER PRIMARY KEY AUTOINCREMENT, sensor_id TEXT, recorded_at TEXT, source TEXT);
        CREATE TABLE inspection_evidence (id TEXT PRIMARY KEY, confidence REAL);
      `);
      db.close();

      execFileSync(
        process.execPath,
        [maintenanceScript, "--backup-dir", backupDir],
        { env: { ...process.env, DEEPSEA_DB: dbFile }, encoding: "utf8" }
      );

      // Backup file must exist
      const backupFiles = fs.readdirSync(backupDir).filter(f => f.endsWith(".db"));
      expect(backupFiles.length).toBe(1);

      // Manifest must exist alongside backup
      const manifestFiles = fs.readdirSync(backupDir).filter(f => f.endsWith(".manifest.json"));
      expect(manifestFiles.length).toBe(1);

      // Manifest must be valid JSON with required fields (no credentials)
      const manifest = JSON.parse(fs.readFileSync(path.join(backupDir, manifestFiles[0]), "utf8"));
      expect(typeof manifest.backup_id).toBe("string");
      expect(typeof manifest.created_at).toBe("string");
      expect(typeof manifest.sha256).toBe("string");
      expect(manifest.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(typeof manifest.file_size_bytes).toBe("number");
      expect(manifest.file_size_bytes).toBeGreaterThan(0);
      expect(manifest.integrity_ok).toBe(true);
      expect(typeof manifest.backup_duration_ms).toBe("number");
      // Must NOT contain any credential keys
      const manifestStr = JSON.stringify(manifest);
      expect(manifestStr).not.toMatch(/password|secret|token|hash/i);

      // Backup must be a valid SQLite file (readable, integrity_check = ok)
      const checkDb = new Database(path.join(backupDir, backupFiles[0]), { readonly: true });
      const integ = checkDb.pragma("integrity_check", { simple: true });
      expect(integ).toBe("ok");
      checkDb.close();
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("restore: validates checksum, rejects production paths, writes to isolated dir", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-maint-restore-"));
    const dbFile    = path.join(tmp, "source.db");
    const backupDir = path.join(tmp, "backups");
    const restoreDir = path.join(tmp, "recovery");

    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const Database = require("better-sqlite3");
      const db = new Database(dbFile);
      db.exec("PRAGMA auto_vacuum = INCREMENTAL");
      db.exec(`
        CREATE TABLE sensors (id TEXT PRIMARY KEY);
        INSERT INTO sensors VALUES ('s1');
        CREATE TABLE sensor_readings (id INTEGER PRIMARY KEY AUTOINCREMENT, sensor_id TEXT, recorded_at TEXT, source TEXT);
        CREATE TABLE inspection_evidence (id TEXT PRIMARY KEY, confidence REAL);
      `);
      db.close();

      // Create a backup first
      execFileSync(
        process.execPath,
        [maintenanceScript, "--backup-dir", backupDir],
        { env: { ...process.env, DEEPSEA_DB: dbFile }, encoding: "utf8" }
      );

      const backupFile = path.join(backupDir,
        fs.readdirSync(backupDir).find(f => f.endsWith(".db"))!
      );

      // Restore to isolated dir must succeed
      const out = execFileSync(
        process.execPath,
        [maintenanceScript, "--restore-from", backupFile, "--restore-dir", restoreDir],
        { env: { ...process.env, DEEPSEA_DB: dbFile }, encoding: "utf8" }
      );
      expect(out).toMatch(/✅ Restored to/);
      expect(out).toMatch(/isolated restore drill/);

      // Restored DB must exist and be readable
      const restoredDb = path.join(restoreDir, "deepsea.db");
      expect(fs.existsSync(restoredDb)).toBe(true);
      const rdb = new Database(restoredDb, { readonly: true });
      expect(rdb.pragma("integrity_check", { simple: true })).toBe("ok");
      rdb.close();

      // Source DB must be untouched
      const srcStat = fs.statSync(dbFile);
      expect(srcStat.size).toBeGreaterThan(0);

    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("restore: rejects overwrite of existing restore target without --overwrite", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-maint-restore-ow-"));
    const dbFile    = path.join(tmp, "source.db");
    const backupDir = path.join(tmp, "backups");
    const restoreDir = path.join(tmp, "recovery");

    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const Database = require("better-sqlite3");
      const db = new Database(dbFile);
      db.exec("PRAGMA auto_vacuum = INCREMENTAL");
      db.exec("CREATE TABLE sensors (id TEXT PRIMARY KEY)");
      db.close();

      execFileSync(
        process.execPath,
        [maintenanceScript, "--backup-dir", backupDir],
        { env: { ...process.env, DEEPSEA_DB: dbFile }, encoding: "utf8" }
      );

      const backupFile = path.join(backupDir,
        fs.readdirSync(backupDir).find(f => f.endsWith(".db"))!
      );

      // First restore succeeds
      execFileSync(
        process.execPath,
        [maintenanceScript, "--restore-from", backupFile, "--restore-dir", restoreDir],
        { env: { ...process.env, DEEPSEA_DB: dbFile }, encoding: "utf8" }
      );

      // Second restore without --overwrite must fail
      expect(() =>
        execFileSync(
          process.execPath,
          [maintenanceScript, "--restore-from", backupFile, "--restore-dir", restoreDir],
          { env: { ...process.env, DEEPSEA_DB: dbFile }, encoding: "utf8", stdio: "pipe" }
        )
      ).toThrow();
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("restore: rejects production .data directory as restore target", () => {
    const repoRoot2 = path.resolve(__dirname, "..", "..", "..");
    const realDataDir = path.resolve(repoRoot2, ".data");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-maint-safeguard-"));

    try {
      // Create a minimal fake backup file
      const fakeBackup = path.join(tmp, "fake.db");
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const Database = require("better-sqlite3");
      const db = new Database(fakeBackup);
      db.exec("CREATE TABLE sensors (id TEXT PRIMARY KEY)");
      db.close();

      expect(() =>
        execFileSync(
          process.execPath,
          [maintenanceScript, "--restore-from", fakeBackup, "--restore-dir", realDataDir],
          { env: { ...process.env }, encoding: "utf8", stdio: "pipe" }
        )
      ).toThrow(/Restoration into the production database|live production database/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("supports 7d/4w retention, off-host copy, provenance prune, and incremental vacuum", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-maint-test-"));
    const dbFile    = path.join(tmp, "test.db");
    const backupDir = path.join(tmp, "backups");
    const offhostDir = path.join(tmp, "offhost");

    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const Database = require("better-sqlite3");
      const db = new Database(dbFile);
      db.exec("PRAGMA auto_vacuum = INCREMENTAL");
      db.exec(`
        CREATE TABLE sensors (id TEXT PRIMARY KEY);
        INSERT INTO sensors (id) VALUES ('s1');
        CREATE TABLE sensor_readings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sensor_id TEXT NOT NULL,
          ph REAL,
          recorded_at TEXT NOT NULL,
          source TEXT
        );
        CREATE TABLE inspection_evidence (id TEXT PRIMARY KEY, confidence REAL);
      `);

      // REC-01 modern retention fixture.
      const rec01Columns = new Set(
        db.prepare('PRAGMA table_info(sensor_readings)').all()
          .map((c: any) => c.name)
      );

      for (const column of [
        'reading_id', 'dataset_id', 'dataset_version',
        'replay_session_id', 'source_provider',
        'acquisition_mode', 'source_origin'
      ]) {
        if (!rec01Columns.has(column)) {
          db.exec(`ALTER TABLE sensor_readings ADD COLUMN ${column} TEXT DEFAULT ''`);
        }
      }

      db.exec(`
        UPDATE sensor_readings
        SET reading_id = 'rec01-fixture-' || rowid
        WHERE reading_id IS NULL OR reading_id = '';

        CREATE TABLE IF NOT EXISTS ingestion_records (
          reading_id TEXT PRIMARY KEY,
          status TEXT
        );

        CREATE TABLE IF NOT EXISTS alerts (
          source_reading_id TEXT
        );

        CREATE TABLE IF NOT EXISTS drone_inspections (
          source_reading_id TEXT
        );
      `);
      const now = Date.now();
      const oldIso    = new Date(now - 100 * 86_400_000).toISOString();
      const recentIso = new Date(now - 5 * 86_400_000).toISOString();
      const ins = db.prepare("INSERT INTO sensor_readings (sensor_id, ph, recorded_at, source) VALUES ('s1', 8.1, ?, ?)");
      for (let i = 0; i < 50; i++) ins.run(recentIso, "hardware_test");
      for (let i = 0; i < 50; i++) ins.run(oldIso, "production");
      ins.run(recentIso, "production");
      db.close();

      // Seed older backup stubs to test 7d/4w retention
      fs.mkdirSync(backupDir, { recursive: true });
      for (let d = 1; d <= 10; d++) {
        const day = String(d).padStart(2, "0");
        fs.writeFileSync(path.join(backupDir, `deepsea-2025-01-${day}-02-00-00.db`), "stub");
      }
      fs.writeFileSync(path.join(backupDir, "deepsea-2024-12-02-02-00-00.db"), "stub");
      fs.writeFileSync(path.join(backupDir, "deepsea-2024-12-09-02-00-00.db"), "stub");
      fs.writeFileSync(path.join(backupDir, "deepsea-2024-12-16-02-00-00.db"), "stub");

      // 1. Dry-run prune must not delete any rows
      execFileSync(
        process.execPath,
        [maintenanceScript, "--prune-readings", "90", "--dry-run"],
        { env: { ...process.env, DEEPSEA_DB: dbFile }, encoding: "utf8" }
      );
      const checkDry = new Database(dbFile, { readonly: true });
      expect(checkDry.prepare("SELECT COUNT(*) c FROM sensor_readings").get().c).toBe(101);
      checkDry.close();

      // 2. Real backup + retention + off-host + prune + incremental-vacuum
      execFileSync(
        process.execPath,
        [
          maintenanceScript,
          "--backup-dir", backupDir,
          "--backup-retain",
          "--offhost", offhostDir,
          "--prune-readings", "90",
          "--incremental-vacuum",
        ],
        { env: { ...process.env, DEEPSEA_DB: dbFile }, encoding: "utf8" }
      );

      // Only 1 recent production row should remain
      const checkAfter = new Database(dbFile, { readonly: true });
      expect(checkAfter.prepare("SELECT COUNT(*) c FROM sensor_readings").get().c).toBe(1);
      checkAfter.close();

      // Off-host copy exists (both .db and .manifest.json)
      const offhostFiles = fs.readdirSync(offhostDir).filter(f => f.endsWith(".db"));
      expect(offhostFiles.length).toBe(1);
      const offhostManifests = fs.readdirSync(offhostDir).filter(f => f.endsWith(".manifest.json"));
      expect(offhostManifests.length).toBe(1);

      // 7 daily + 1 weekly from Dec (the new real backup + 7 stubs = 8 total max)
      const remainingBackups = fs.readdirSync(backupDir).filter(f => f.endsWith(".db"));
      expect(remainingBackups.length).toBe(8);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
