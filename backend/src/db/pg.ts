/**
 * PostgreSQL 16 Connection Pool & Transaction Boundary (S02-01).
 *
 * Uses ***REMOVED***pg.Pool***REMOVED*** directly (no ORM). Every transactional operation shares a
 * single checked-out PoolClient with guaranteed ROLLBACK on failure.
 */
import { Pool, PoolClient, PoolConfig, QueryResultRow } from "pg";

let _pool: Pool | null = null;
let _activeSchema: string | null = null;

export interface PgHealthResult {
  ok: boolean;
  latencyMs: number | null;
  migrationsApplied?: number;
  error?: string;
}

/** Redact credentials from any connection string or driver error message. */
export function redactDbError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "database error");
  return msg.replace(/postgres(?:ql)?:\/\/[^@\s]***REMOVED***@/gi, "postgresql://***:***@");
}

function buildPoolConfig(): PoolConfig {
  const connectionString = process.env.DATABASE_URL?.trim();
  const max = Math.max(1, Number(process.env.PG_POOL_MAX ?? 20) || 20);
  const connectionTimeoutMillis = Math.max(500, Number(process.env.PG_CONNECT_TIMEOUT_MS ?? 5000) || 5000);
  const statement_timeout = Math.max(1000, Number(process.env.PG_QUERY_TIMEOUT_MS ?? 10000) || 10000);

  if (connectionString) {
    return {
      connectionString,
      max,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis,
      statement_timeout,
      query_timeout: statement_timeout,
    };
  }

  const host = process.env.PGHOST?.trim();
  const database = process.env.PGDATABASE?.trim();
  const user = process.env.PGUSER?.trim();
  if (!host || !database || !user) {
    throw new Error(
      "PostgreSQL configuration missing: set DATABASE_URL or PGHOST/PGDATABASE/PGUSER."
    );
  }

  return {
    host,
    port: Number(process.env.PGPORT ?? 5432) || 5432,
    database,
    user,
    password: process.env.PGPASSWORD ?? "",
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis,
    statement_timeout,
    query_timeout: statement_timeout,
  };
}

/** Optional test-schema isolation (set via PG_TEST_SCHEMA in Jest workers). */
export function setPgTestSchema(schemaName: string | null): void {
  _activeSchema = schemaName;
}

export function getPgPool(): Pool {
  if (_pool) return _pool;
  const cfg = buildPoolConfig();
  _pool = new Pool(cfg);

  // If PG_TEST_SCHEMA is active, pin search_path on every acquired connection.
  const schema = _activeSchema ?? process.env.PG_TEST_SCHEMA?.trim() ?? null;
  if (schema) {
    if (!/^[a-z_][a-z0-9_]*$/i.test(schema)) {
      throw new Error(***REMOVED***Invalid PG_TEST_SCHEMA identifier: ${schema}***REMOVED***);
    }
    _pool.on("connect", (client) => {
      client.query(***REMOVED***SET search_path TO "${schema}", public***REMOVED***).catch(() => {});
    });
  }

  _pool.on("error", (err) => {
    console.error("[PG Pool] Unexpected idle client error:", redactDbError(err));
  });

  return _pool;
}

export async function pgQuery<T extends QueryResultRow = any>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const pool = getPgPool();
  const schema = _activeSchema ?? process.env.PG_TEST_SCHEMA?.trim() ?? null;
  if (schema) {
    const client = await pool.connect();
    try {
      await client.query(***REMOVED***SET search_path TO "${schema}", public***REMOVED***);
      const res = await client.query<T>(sql, params);
      return res.rows;
    } finally {
      client.release();
    }
  }
  const res = await pool.query<T>(sql, params);
  return res.rows;
}

export async function pgQueryOne<T extends QueryResultRow = any>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await pgQuery<T>(sql, params);
  return rows[0] ?? null;
}

export async function pgExecute(
  sql: string,
  params: unknown[] = []
): Promise<{ rowCount: number }> {
  const pool = getPgPool();
  const schema = _activeSchema ?? process.env.PG_TEST_SCHEMA?.trim() ?? null;
  if (schema) {
    const client = await pool.connect();
    try {
      await client.query(***REMOVED***SET search_path TO "${schema}", public***REMOVED***);
      const res = await client.query(sql, params);
      return { rowCount: res.rowCount ?? 0 };
    } finally {
      client.release();
    }
  }
  const res = await pool.query(sql, params);
  return { rowCount: res.rowCount ?? 0 };
}

/**
 * Execute ***REMOVED***fn***REMOVED*** inside a single ACID transaction on one checked-out PoolClient.
 * Guarantees ROLLBACK on any error and client release in ***REMOVED***finally***REMOVED***.
 */
export async function withPgTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const pool = getPgPool();
  const client = await pool.connect();
  const schema = _activeSchema ?? process.env.PG_TEST_SCHEMA?.trim() ?? null;
  try {
    if (schema) {
      await client.query(***REMOVED***SET search_path TO "${schema}", public***REMOVED***);
    }
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch { /* connection may already be closed */ }
    throw err;
  } finally {
    client.release();
  }
}

export async function checkPgReady(): Promise<PgHealthResult> {
  const t0 = process.hrtime.bigint();
  try {
    await pgQuery("SELECT 1 AS ok");
    const mig = await pgQueryOne<{ c: string }>(
      "SELECT COUNT(*)::text AS c FROM schema_migrations"
    );
    const latencyMs = Math.round((Number(process.hrtime.bigint() - t0) / 1e6) * 100) / 100;
    const migrationsApplied = Number(mig?.c ?? 0);
    if (migrationsApplied === 0) {
      return { ok: false, latencyMs, migrationsApplied, error: "no schema migrations applied" };
    }
    return { ok: true, latencyMs, migrationsApplied };
  } catch (err) {
    return { ok: false, latencyMs: null, error: redactDbError(err) };
  }
}

export async function closePgPool(): Promise<void> {
  if (_pool) {
    const p = _pool;
    _pool = null;
    await p.end();
  }
}
