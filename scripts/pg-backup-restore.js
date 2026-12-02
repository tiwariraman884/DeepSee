#!/usr/bin/env node
/**
 * PostgreSQL 16 Backup & Isolated Restore Tool (S02-06).
 *
 * Uses local pg_dump and pg_restore binaries with scoped PGPASSWORD.
 * Legacy Docker fallback is prohibited.
 * Prefer RESTORE_DATABASE_URL over --restore-url to avoid credentials in argv.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... node scripts/pg-backup-restore.js --backup-dir <dir>
 *   Configure DATABASE_URL, RESTORE_DATABASE_URL and BACKUP_ENCRYPTION_KEY.
 *   node scripts/pg-backup-restore.js --restore-from <file.dump.enc> --confirm-isolated-target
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
  return i >= 0 && i + 1 < args.length && !args[i + 1].startsWith("--") ? args[i + 1] : undefined;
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
  const database = decodeURIComponent(u.pathname.slice(1));
  const user = decodeURIComponent(u.username);
  const password = decodeURIComponent(u.password);
  const port = Number(u.port || 5432);

  if (
    !["postgres:", "postgresql:"].includes(u.protocol) ||
    !/^[A-Za-z0-9_.-]+$/.test(u.hostname) ||
    !/^[A-Za-z0-9_-]{1,63}$/.test(database) ||
    !user ||
    !password ||
    u.search ||
    u.hash ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error("Ambiguous or unsupported PostgreSQL backup URL");
  }

  return {
    host: u.hostname,
    port,
    user,
    password,
    database
  };
}

function runPgTool(tool, toolArgs, pgInfo, extraOpts = {}) {
  if (process.env.PG_DOCKER_CONTAINER?.trim()) {
    throw new Error("Legacy Docker fallback is prohibited");
  }

  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !name.toUpperCase().startsWith("PG")
    )
  );

  env.PGPASSWORD = pgInfo.password;

  return execFileSync(tool, toolArgs, {
    env,
    stdio: "pipe",
    ...extraOpts
  });
}

async function runBackup(backupDir) {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) {
    console.error("✗ DATABASE_URL is required for --backup-dir");
    process.exit(1);
  }
  if (process.env.PG_DOCKER_CONTAINER?.trim()) {
    throw new Error("Legacy Docker fallback is prohibited");
  }

  const encKey = has("--encrypt")
    ? process.env.BACKUP_ENCRYPTION_KEY?.trim()
    : undefined;

  if (has("--encrypt") && !encKey) {
    throw new Error("A non-empty BACKUP_ENCRYPTION_KEY is required");
  }

  const pgInfo = parsePgUrl(dbUrl);
  const absDir = path.resolve(backupDir);
  fs.mkdirSync(absDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
  const backupId = `deepsea-pg-${stamp}`;
  const dest = path.join(absDir, `${backupId}.dump`);
  const destTmp = `${dest}.tmp`;

  const pool = new Pool({ ...pgInfo, connectionTimeoutMillis: 5000 });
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
  const dumpArgs = [
    "-h", pgInfo.host,
    "-p", String(pgInfo.port),
    "-U", pgInfo.user,
    "-d", pgInfo.database,
    "--no-password",
    "--format=custom",
    "--no-owner",
    "--no-privileges"
  ];

  const dumpBytes = runPgTool(
    "pg_dump",
    dumpArgs,
    pgInfo,
    { maxBuffer: 256 * 1024 * 1024 }
  );
  const finalDest = encKey ? `${dest}.enc` : dest;
  const finalTmp = `${finalDest}.tmp`;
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
  const manifestPath = path.join(absDir, `${backupId}.manifest.json`);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });

  console.log(`✅ PostgreSQL backup created: ${finalDest} (encrypted=${Boolean(encKey)})`);
  console.log(`   sha256: ${checksum}`);
  console.log(`   manifest: ${manifestPath}`);

  const offsiteTarget = valueOf("--offsite-target") || process.env.BACKUP_OFFSITE_TARGET?.trim();
  if (offsiteTarget) {
    if (!encKey) {
      throw new Error("Refusing off-site transfer of unencrypted backup; pass --encrypt");
    }
    await transferOffsiteWithRetry(finalDest, manifestPath, checksum, offsiteTarget);
  }

  const retentionDays = Number(valueOf("--retention-days") || process.env.BACKUP_RETENTION_DAYS || 0);
  if (retentionDays > 0) {
    const pruned = applyRetention(absDir, retentionDays);
    console.log(`   retention (${retentionDays}d): pruned ${pruned} expired file(s)`);
  }
}

async function transferOffsiteWithRetry(encPath, manifestPath, expectedSha, target, maxAttempts = 3) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (target.startsWith("s3://")) {
        const base = target.replace(/\/+$/, "");
        execFileSync("aws", ["s3", "cp", encPath, `${base}/${path.basename(encPath)}`, "--sse", "AES256"], { stdio: "pipe" });
        execFileSync("aws", ["s3", "cp", manifestPath, `${base}/${path.basename(manifestPath)}`, "--sse", "AES256"], { stdio: "pipe" });
      } else if (target.startsWith("https://") || (has("--allow-insecure-local-http") && target.startsWith("http://127.0.0.1"))) {
        const base = target.replace(/\/+$/, "");
        const token = process.env.BACKUP_OFFSITE_TOKEN?.trim();
        const hdrs = token ? { Authorization: `Bearer ${token}` } : {};
        for (const f of [encPath, manifestPath]) {
          const res = await fetch(`${base}/${path.basename(f)}`, { method: "PUT", headers: hdrs, body: fs.readFileSync(f) });
          if (!res.ok) throw new Error(`HTTP ${res.status} uploading ${path.basename(f)}`);
        }
      } else if (target.startsWith("http://")) {
        throw new Error("Refusing plaintext http:// off-site backup transfer; TLS (https://) is required");
      } else {
        const destDir = path.resolve(target.replace(/^file:\/\//, ""));
        fs.mkdirSync(destDir, { recursive: true });
        const destEnc = path.join(destDir, path.basename(encPath));
        const destMan = path.join(destDir, path.basename(manifestPath));
        fs.copyFileSync(encPath, destEnc);
        fs.copyFileSync(manifestPath, destMan);
        if (sha256File(destEnc) !== expectedSha) throw new Error("Off-site copy SHA-256 mismatch");
      }
      console.log(`✅ Off-site transfer verified (${target}, attempt ${attempt}/${maxAttempts})`);
      return;
    } catch (err) {
      if (attempt === maxAttempts) throw err;
      await new Promise((r) => setTimeout(r, 250 * attempt));
    }
  }
}

function applyRetention(dir, retentionDays) {
  const cutoffMs = Date.now() - retentionDays * 86400_000;
  let pruned = 0;
  for (const name of fs.readdirSync(dir)) {
    if (!/^deepsea-pg-.*\.(dump(\.enc)?|manifest\.json)$/.test(name)) continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).mtimeMs < cutoffMs) {
      fs.unlinkSync(full);
      pruned++;
    }
  }
  return pruned;
}

async function runRestore(restoreFrom, restoreUrl) {
  if (!restoreFrom || !restoreUrl) {
    console.error("✗ --restore-from and --restore-url are both required");
    process.exit(1);
  }
  const absFrom = path.resolve(restoreFrom);
  if (!fs.existsSync(absFrom)) {
    console.error(`✗ Backup file not found: ${absFrom}`);
    process.exit(1);
  }
  const activeUrl = process.env.DATABASE_URL?.trim();

  if (!activeUrl) {
    throw new Error("DATABASE_URL is required for isolated restore");
  }

  if (process.env.PG_DOCKER_CONTAINER?.trim()) {
    throw new Error("Docker fallback is prohibited for isolated restore");
  }

  function validatedIdentity(rawUrl) {
    const u = new URL(rawUrl);
    const database = decodeURIComponent(u.pathname.slice(1));

    if (
      !["postgres:", "postgresql:"].includes(u.protocol) ||
      !u.hostname ||
      !u.username ||
      u.search ||
      u.hash ||
      !/^[A-Za-z0-9_.-]+$/.test(u.hostname) ||
      !/^[A-Za-z0-9_-]{1,63}$/.test(database)
    ) {
      throw new Error("Ambiguous or unsupported PostgreSQL URL");
    }

    return {
      host: u.hostname,
      port: Number(u.port || 5432),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database
    };
  }

  const active = validatedIdentity(activeUrl);
  const target = validatedIdentity(restoreUrl);

  const reserved = new Set([
    "postgres",
    "template0",
    "template1",
    "information_schema",
    "pg_catalog"
  ]);

  if (
    active.database.toLowerCase() === target.database.toLowerCase() ||
    reserved.has(target.database.toLowerCase())
  ) {
    throw new Error("Refusing restore into active or reserved database");
  }

  if (!has("--confirm-isolated-target")) {
    throw new Error("Explicit isolated target confirmation required");
  }

  const manifestPath = absFrom.replace(/\.dump(\.enc)?$/, ".manifest.json");
  if (fs.existsSync(manifestPath)) {
    const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const actual = sha256File(absFrom);
    if (m.sha256 && actual !== m.sha256) {
      console.error(`✗ Checksum mismatch! expected=${m.sha256} actual=${actual}`);
      process.exit(1);
    }
    console.log(`▶ Checksum verified (${actual})`);
  }

  const pgInfo = target;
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
  const guardPool = new Pool({
    ...target,
    connectionTimeoutMillis: 5000
  });

  try {
    const guard = await guardPool.query(`
      SELECT
        current_database() AS database_name,
        (
          EXISTS (
            SELECT 1 FROM pg_namespace
            WHERE left(nspname, 3) <> 'pg_'
              AND nspname NOT IN ('public', 'information_schema')
          )
          OR EXISTS (
            SELECT 1 FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
          )
          OR EXISTS (
            SELECT 1 FROM pg_proc p
            JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public'
          )
          OR EXISTS (
            SELECT 1 FROM pg_type t
            JOIN pg_namespace n ON n.oid = t.typnamespace
            WHERE n.nspname = 'public'
          )
          OR EXISTS (
            SELECT 1 FROM pg_extension
            WHERE extname <> 'plpgsql'
          )
          OR EXISTS (
            SELECT 1 FROM pg_largeobject_metadata
          )
          OR EXISTS (
            SELECT 1 FROM pg_event_trigger
          )
        ) AS populated
    `);

    const row = guard.rows[0];

    if (
      !row ||
      row.database_name !== target.database ||
      row.populated
    ) {
      throw new Error("Refusing restore into non-empty or unexpected database");
    }
  } finally {
    await guardPool.end();
  }

  const restoreArgs = [
    "-h", pgInfo.host,
    "-p", String(pgInfo.port),
    "-U", pgInfo.user,
    "-d", pgInfo.database,
    "--no-password",
    "--single-transaction",
    "--exit-on-error",
    "--no-owner",
    "--no-privileges"
  ];

  const restoreEnv = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !name.toUpperCase().startsWith("PG")
    )
  );

  restoreEnv.PGPASSWORD = pgInfo.password;

  runPgTool("pg_restore", restoreArgs, pgInfo, {
    input: dumpInput,
    maxBuffer: 256 * 1024 * 1024,
    env: restoreEnv
  });

  const durationMs = Date.now() - t0;

  const pool = new Pool({ ...target, connectionTimeoutMillis: 5000 });
  try {
    const mig = await pool.query("SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1");
    const sensors = await pool.query("SELECT COUNT(*)::text c FROM sensors");
    console.log(`✅ Isolated PostgreSQL restore complete in ${durationMs} ms`);
    console.log(`   schema_migration=${mig.rows[0]?.version}, sensors=${sensors.rows[0]?.c}`);
  } finally {
    await pool.end();
  }
}

(async () => {
  try {
    if (has("--backup-dir")) {
      await runBackup(valueOf("--backup-dir"));
    } else if (has("--restore-from")) {
      await runRestore(
        valueOf("--restore-from"),
        valueOf("--restore-url") || process.env.RESTORE_DATABASE_URL?.trim()
      );
    } else {
      console.error("Usage: --backup-dir <dir> OR --restore-from <file.dump> --restore-url <pg-url>");
      process.exit(1);
    }
  } catch (err) {
    console.error("✗ PostgreSQL backup/restore failed:", err.message);
    process.exit(1);
  }
})();
