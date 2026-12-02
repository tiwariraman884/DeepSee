#!/usr/bin/env node
"use strict";
// Explicit operator action; never called by server startup or an HTTP route.
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const { Client } = require("pg");
function bcryptImplementation() {
  for (const name of ["bcrypt", "bcryptjs"]) {
    try { return require(name); }
    catch (e) { if (e.code !== "MODULE_NOT_FOUND") throw e; }
  }
  throw new Error("bcrypt unavailable");
}
class Refusal extends Error { constructor(message, code = 2) { super(message); this.exitCode = code; } }
async function main() {
  if (process.argv.slice(2).join(" ") !== "--confirm-first-admin")
    throw new Refusal("Explicit --confirm-first-admin required");
  const url = process.env.BOOTSTRAP_DATABASE_URL;
  const expected = process.env.BOOTSTRAP_EXPECTED_DATABASE;
  if (!url || !expected) throw new Refusal("Explicit bootstrap database URL and expected database required");
  let parsed;
  try { parsed = new URL(url); }
  catch { throw new Refusal("Invalid database URL"); }
  if (!["postgres:", "postgresql:"].includes(parsed.protocol) || !parsed.hostname ||
      !parsed.username || decodeURIComponent(parsed.pathname.slice(1)) !== expected)
    throw new Refusal("Database URL does not match expected database");
  if (process.stdin.isTTY) throw new Refusal("Supply JSON credentials through stdin, not command arguments");
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8").replace(/^\uFEFF/, "")); }
  catch { throw new Refusal("Expected JSON with email and password on stdin"); }
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = input?.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    throw new Refusal("Valid admin email required");
  if (typeof password !== "string" || password.length < 16 || !password.trim() ||
      Buffer.byteLength(password, "utf8") > 72 || password.includes("\0"))
    throw new Refusal("Password must be at least 16 characters and at most 72 UTF-8 bytes");
  const bcrypt = bcryptImplementation();
  const hash = await bcrypt.hash(password, 12);
  if (!await bcrypt.compare(password, hash)) throw new Error("Hash self-check failed");
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 10000 });
  let inTx = false;
  try {
    await client.connect();
    const db = (await client.query("SELECT current_database() AS name")).rows[0].name;
    if (db !== expected) throw new Refusal("Connected database does not match expected database");
    await client.query("BEGIN ISOLATION LEVEL READ COMMITTED"); inTx = true;
    await client.query("SET LOCAL lock_timeout = '10s'");
    await client.query("SET LOCAL statement_timeout = '15s'");
    // Serialize first-admin creation even for different email addresses.
    await client.query("LOCK TABLE public.users IN SHARE ROW EXCLUSIVE MODE");
    const existing = await client.query("SELECT 1 FROM public.users WHERE lower(role::text) = 'admin' OR lower(email) = $1 LIMIT 1", [email]);
    if (existing.rowCount) throw new Refusal("Existing admin or matching account; no changes made", 3);
    const id = randomUUID();
    const result = await client.query(
      "INSERT INTO public.users (id,name,email,password,password_hash,role,created_at,session_version) VALUES ($1,$2,$3,'',$4,'admin',now(),0) RETURNING id,role,session_version",
      [id, "DeepSea Administrator", email, hash]);
    if (result.rowCount !== 1 || result.rows[0].id !== id || result.rows[0].role !== "admin" || Number(result.rows[0].session_version) !== 0)
      throw new Error("Unexpected insertion result");
    await client.query("COMMIT"); inTx = false;
    console.log(JSON.stringify({status:"CREATED", id, role:"admin", sessionVersion:0, bcryptCost:12, database:db, at:new Date().toISOString()}));
  } finally {
    if (inTx) await client.query("ROLLBACK").catch(() => {});
    await client.end().catch(() => {});
  }
}
main().catch(e => {
  // Never echo a database URL, password, hash, SQL parameters, or driver error text.
  console.error(e instanceof Refusal ? e.message : "Bootstrap failed; inspect database availability and migrated schema without exposing secrets.");
  process.exitCode = e instanceof Refusal ? e.exitCode : 1;
});
