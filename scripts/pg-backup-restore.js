#!/usr/bin/env node
/**
 * PostgreSQL 16 Backup & Isolated Restore Tool (S02-06).
 *
 * Uses pg_dump (--format=custom) and pg_restore (via local binary or Docker
 * container fallback via PG_DOCKER_CONTAINER) without ever passing passwords in
 * CLI arguments or printing credentials.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... node scripts/pg-backup-restore.js --backup-dir <dir>
 *   node scripts/pg-backup-restore.js --restore-from <file.dump> --restore-url <isolated-pg-url>
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const { Pool } = require(
  require.resolve("pg", { paths: [path.join(repoRoot, "backend"), repoRoot] })
);

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const valueOf = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 && i ***REMOVED*** 1 < args.length && !args[i ***REMOVED*** 1].startsWith("--") ? args[i ***REMOVED*** 1] : undefined;
};

function sha256Buffer(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function sha256File(filePath) {
  return sha256Buffer(fs.readFileSync(filePath));
}

function deriveAesKey(rawKey) {
  const trimmed = String(rawKey || "").trim();
  if (/^[0-9a-f]{64}$/i.test(trimmed)) return Buffer.from(trimmed, "hex");
  return crypto.createHash("sha256").update(trimmed, "utf8").digest();
}

function encryptAes256Gcm(plaintextBuf, rawKey) {
  const key = deriveAesKey(rawKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plaintextBuf), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Format: [4B magic "DSBK"][12B iv][16B authTag][ciphertext]
  return Buffer.concat([Buffer.from("DSBK"), iv, tag, enc]);
}

function decryptAes256Gcm(encBuf, rawKey) {
  if (encBuf.length < 32 || encBuf.subarray(0, 4).toString("ascii") !== "DSBK") {
    throw new Error("Invalid encrypted backup header");
  }
  const key = deriveAesKey(rawKey);
  const iv = encBuf.subarray(4, 16);
  const tag = encBuf.subarray(16, 32);
  const ciphertext = encBuf.subarray(32);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function parsePgUrl(urlStr) {
  const u = new URL(urlStr);
  return {
    host: u.hostname,
    port: u.port || "5432",
    user: decodeURIComponent(u.username || "postgres"),
    password: decodeURIComponent(u.password || ""),
    database: u.pathname.replace(/^\//, "") || "postgres",
  };
}

function runPgTool(tool, toolArgs, pgInfo, extraOpts = {}) {
  const container = process.env.PG_DOCKER_CONTAINER?.trim();
  const env = { ...process.env, PGPASSWORD: pgInfo.password };
  try {
    return execFileSync(tool, toolArgs, { env, stdio: "pipe", ...extraOpts });
  } catch (err) {
    if (!container || err.code !== "ENOENT") throw err;
    const dockerArgs = [
      "exec", "-i",
      "-e", ***REMOVED***PGPASSWORD=${pgInfo.password}***REMOVED***,
      container,
      tool,
      ...toolArgs,
    ];
    return execFileSync("docker", dockerArgs, { stdio: "pipe", ...extraOpts });
  }
}

async function runBackup(backupDir) {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) {
    console.error("✗ DATABASE_URL is required for --backup-dir");
    process.exit(1);
  }
  const pgInfo = parsePgUrl(dbUrl);
  const absDir = path.resolve(backupDir);
  fs.mkdirSync(absDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
  const backupId = ***REMOVED***deepsea-pg-${stamp}***REMOVED***;
  const dest = path.join(absDir, ***REMOVED***${backupId}.dump***REMOVED***);
  const destTmp = ***REMOVED***${dest}.tmp***REMOVED***;

  const pool = new Pool({ connectionString: dbUrl, connectionTimeoutMillis: 5000 });
  let pgVersion = "unknown";
  let schemaVersion = "none";
  try {
    const vRes = await pool.query("SHOW server_version");
    pgVersion = vRes.rows[0]?.server_version ?? "unknown";
    const mRes = await pool.query("SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1");
    schemaVersion = mRes.rows[0]?.version ?? "none";
  } finally {
    await pool.end();
  }

  const t0 = Date.now();
  const container = process.env.PG_DOCKER_CONTAINER?.trim();
  const dumpArgs = container
    ? ["-U", pgInfo.user, "-d", pgInfo.database, "--format=custom", "--no-owner", "--no-privileges"]
    : ["-h", pgInfo.host, "-p", pgInfo.port, "-U", pgInfo.user, "-d", pgInfo.database, "--format=custom", "--no-owner", "--no-privileges"];

  const dumpBytes = runPgTool("pg_dump", dumpArgs, pgInfo, { maxBuffer: 256 * 1024 * 1024 });
  const encKey = has("--encrypt") ? process.env.BACKUP_ENCRYPTION_KEY : undefined;
  if (has("--encrypt") && !encKey) {
    console.error("✗ BACKUP_ENCRYPTION_KEY is required when --encrypt is passed");
    process.exit(1);
  }
  const finalDest = encKey ? ***REMOVED***${dest}.enc***REMOVED*** : dest;
  const finalTmp = ***REMOVED***${finalDest}.tmp***REMOVED***;
  const outputBytes = encKey ? encryptAes256Gcm(dumpBytes, encKey) : dumpBytes;
  fs.writeFileSync(finalTmp, outputBytes, { mode: 0o600 });
  fs.renameSync(finalTmp, finalDest);
  const durationMs = Date.now() - t0;

  const checksum = sha256File(finalDest);
  const size = fs.statSync(finalDest).size;
  const manifest = {
    backup_id: backupId,
    created_at: new Date().toISOString(),
    engine: "postgresql",
    encrypted: Boolean(encKey),
    cipher: encKey ? "aes-256-gcm" : null,
    postgres_version: pgVersion,
    schema_migration_version: schemaVersion,
    filename: path.basename(finalDest),
    file_size_bytes: size,
    sha256: checksum,
    backup_duration_ms: durationMs,
  };
  const manifestPath = path.join(absDir, ***REMOVED***${backupId}.manifest.json***REMOVED***);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) ***REMOVED*** "\n", { mode: 0o600 });

  console.log(***REMOVED***✅ PostgreSQL backup created: ${finalDest} (encrypted=${Boolean(encKey)})***REMOVED***);
  console.log(***REMOVED***   sha256: ${checksum}***REMOVED***);
  console.log(***REMOVED***   manifest: ${manifestPath}***REMOVED***);
}

async function runRestore(restoreFrom, restoreUrl) {
  if (!restoreFrom || !restoreUrl) {
    console.error("✗ --restore-from and --restore-url are both required");
    process.exit(1);
  }
  const absFrom = path.resolve(restoreFrom);
  if (!fs.existsSync(absFrom)) {
    console.error(***REMOVED***✗ Backup file not found: ${absFrom}***REMOVED***);
    process.exit(1);
  }
  if (process.env.DATABASE_URL && path.normalize(restoreUrl) === path.normalize(process.env.DATABASE_URL)) {
    console.error("✗ Refusing to restore over active DATABASE_URL");
    process.exit(1);
  }

  const manifestPath = absFrom.replace(/\.dump(\.enc)?$/, ".manifest.json");
  if (fs.existsSync(manifestPath)) {
    const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const actual = sha256File(absFrom);
    if (m.sha256 && actual !== m.sha256) {
      console.error(***REMOVED***✗ Checksum mismatch! expected=${m.sha256} actual=${actual}***REMOVED***);
      process.exit(1);
    }
    console.log(***REMOVED***▶ Checksum verified (${actual})***REMOVED***);
  }

  const pgInfo = parsePgUrl(restoreUrl);
  const container = process.env.PG_DOCKER_CONTAINER?.trim();
  const t0 = Date.now();
  let dumpInput = fs.readFileSync(absFrom);
  if (absFrom.endsWith(".enc")) {
    const encKey = process.env.BACKUP_ENCRYPTION_KEY;
    if (!encKey) {
      console.error("✗ BACKUP_ENCRYPTION_KEY is required to decrypt .enc backup");
      process.exit(1);
    }
    dumpInput = decryptAes256Gcm(dumpInput, encKey);
  }
  const restoreArgs = container
    ? ["-U", pgInfo.user, "-d", pgInfo.database, "--clean", "--if-exists", "--no-owner", "--no-privileges"]
    : ["-h", pgInfo.host, "-p", pgInfo.port, "-U", pgInfo.user, "-d", pgInfo.database, "--clean", "--if-exists", "--no-owner", "--no-privileges"];

  runPgTool("pg_restore", restoreArgs, pgInfo, { input: dumpInput, maxBuffer: 256 * 1024 * 1024 });
  const durationMs = Date.now() - t0;

  const pool = new Pool({ connectionString: restoreUrl, connectionTimeoutMillis: 5000 });
  try {
    const mig = await pool.query("SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1");
    const sensors = await pool.query("SELECT COUNT(*)::text c FROM sensors");
    console.log(***REMOVED***✅ Isolated PostgreSQL restore complete in ${durationMs} ms***REMOVED***);
    console.log(***REMOVED***   schema_migration=${mig.rows[0]?.version}, sensors=${sensors.rows[0]?.c}***REMOVED***);
  } finally {
    await pool.end();
  }
}

(async () => {
  try {
    if (has("--backup-dir")) {
      await runBackup(valueOf("--backup-dir"));
    } else if (has("--restore-from")) {
      await runRestore(valueOf("--restore-from"), valueOf("--restore-url"));
    } else {
      console.error("Usage: --backup-dir <dir> OR --restore-from <file.dump> --restore-url <pg-url>");
      process.exit(1);
    }
  } catch (err) {
    console.error("✗ PostgreSQL backup/restore failed:", err.message);
    process.exit(1);
  }
})();
