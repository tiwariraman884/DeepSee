/**
 * Unified Async Database Adapter (S02-01).
 *
 * Primary production/S02 backend: PostgreSQL 16 via ***REMOVED***pg.Pool***REMOVED*** (when DATABASE_URL,
 * PGHOST, or DB_DRIVER=postgres is configured).
 * Rollback/local-without-PG fallback: SQLite via ***REMOVED***getDb()***REMOVED*** when DB_DRIVER=sqlite
 * or no PostgreSQL configuration is present.
 *
 * All application modules use ***REMOVED***dbQuery***REMOVED***, ***REMOVED***dbQueryOne***REMOVED***, ***REMOVED***dbExecute***REMOVED***, and
 * ***REMOVED***withDbTransaction***REMOVED*** with PostgreSQL-style ***REMOVED***$1, $2, ...***REMOVED*** placeholders.
 */
import { PoolClient } from "pg";
import {
  pgQuery,
  pgQueryOne,
  pgExecute,
  withPgTransaction,
  checkPgReady,
  closePgPool,
  redactDbError,
} from "./pg";
import { runPgMigrations } from "./migrate";
import { getDb as getSqliteDb } from "./index";

export { redactDbError };

export function parseJsonField<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

export function toBool(val: unknown): boolean {
  return val === true || val === 1;
}

export function isPostgresEnabled(): boolean {
  const driver = process.env.DB_DRIVER?.trim().toLowerCase();
  if (driver === "sqlite") return false;
  if (driver === "postgres" || driver === "postgresql" || driver === "pg") return true;
  return Boolean(process.env.DATABASE_URL?.trim() || process.env.PGHOST?.trim());
}

/**
 * Convert ***REMOVED***$1, $2, ...***REMOVED*** placeholders to SQLite ***REMOVED***?***REMOVED*** parameters, expanding
 * repeated ***REMOVED***$N***REMOVED*** references in order.
 */
function toSqliteQuery(sql: string, params: unknown[]): { sql: string; params: unknown[] } {
  const outParams: unknown[] = [];
  let normalized = sql
    .replace(/::jsonb\b/gi, "")
    .replace(/::text\b/gi, "")
    .replace(/\bnow\(\)/gi, "datetime('now')")
    .replace(/\bTRUE\b/g, "1")
    .replace(/\bFALSE\b/g, "0");

  normalized = normalized.replace(/\$(\d***REMOVED***)/g, (_m, idxStr) => {
    const idx = Number(idxStr) - 1;
    const val = params[idx];
    if (typeof val === "boolean") outParams.push(val ? 1 : 0);
    else if (val !== null && typeof val === "object" && !(val instanceof Date) && !Buffer.isBuffer(val)) {
      outParams.push(JSON.stringify(val));
    } else if (val instanceof Date) {
      outParams.push(val.toISOString());
    } else {
      outParams.push(val);
    }
    return "?";
  });

  return { sql: normalized, params: outParams };
}

function normalizePgParams(params: unknown[]): unknown[] {
  return params.map((v) => {
    if (v !== null && typeof v === "object" && !(v instanceof Date) && !Buffer.isBuffer(v)) {
      return JSON.stringify(v);
    }
    return v;
  });
}

export async function dbQuery<T extends Record<string, any> = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (isPostgresEnabled()) {
    return pgQuery<T>(sql, normalizePgParams(params));
  }
  const sqlite = getSqliteDb();
  const converted = toSqliteQuery(sql, params);
  return sqlite.prepare(converted.sql).all(...converted.params) as T[];
}

export async function dbQueryOne<T extends Record<string, any> = any>(sql: string, params: unknown[] = []): Promise<T | null> {
  if (isPostgresEnabled()) {
    return pgQueryOne<T>(sql, normalizePgParams(params));
  }
  const sqlite = getSqliteDb();
  const converted = toSqliteQuery(sql, params);
  return (sqlite.prepare(converted.sql).get(...converted.params) as T) ?? null;
}

export async function dbExecute(
  sql: string,
  params: unknown[] = []
): Promise<{ rowCount: number }> {
  if (isPostgresEnabled()) {
    return pgExecute(sql, normalizePgParams(params));
  }
  const sqlite = getSqliteDb();
  const converted = toSqliteQuery(sql, params);
  const res = sqlite.prepare(converted.sql).run(...converted.params);
  return { rowCount: Number(res?.changes ?? 0) };
}

export interface TxClient {
  query: <T = any>(sql: string, params?: unknown[]) => Promise<T[]>;
  queryOne: <T = any>(sql: string, params?: unknown[]) => Promise<T | null>;
  execute: (sql: string, params?: unknown[]) => Promise<{ rowCount: number }>;
  rawPgClient?: PoolClient;
}

export async function withDbTransaction<T>(fn: (tx: TxClient) => Promise<T>): Promise<T> {
  if (isPostgresEnabled()) {
    return withPgTransaction(async (client) => {
      const tx: TxClient = {
        rawPgClient: client,
        async query<R = any>(sql: string, params: unknown[] = []): Promise<R[]> {
          const res = await client.query(sql, normalizePgParams(params));
          return res.rows as R[];
        },
        async queryOne<R = any>(sql: string, params: unknown[] = []): Promise<R | null> {
          const res = await client.query(sql, normalizePgParams(params));
          return (res.rows[0] as R) ?? null;
        },
        async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
          const res = await client.query(sql, normalizePgParams(params));
          return { rowCount: res.rowCount ?? 0 };
        },
      };
      return fn(tx);
    });
  }

  const sqlite = getSqliteDb();
  sqlite.exec("BEGIN");
  try {
    const tx: TxClient = {
      async query<R = any>(sql: string, params: unknown[] = []): Promise<R[]> {
        const c = toSqliteQuery(sql, params);
        return sqlite.prepare(c.sql).all(...c.params) as R[];
      },
      async queryOne<R = any>(sql: string, params: unknown[] = []): Promise<R | null> {
        const c = toSqliteQuery(sql, params);
        return (sqlite.prepare(c.sql).get(...c.params) as R) ?? null;
      },
      async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
        const c = toSqliteQuery(sql, params);
        const res = sqlite.prepare(c.sql).run(...c.params);
        return { rowCount: Number(res?.changes ?? 0) };
      },
    };
    const result = await fn(tx);
    sqlite.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      sqlite.exec("ROLLBACK");
    } catch { /* ignore */ }
    throw err;
  }
}

export async function initDatabase(): Promise<void> {
  if (
    !process.env.JEST_WORKER_ID &&
    process.env.NODE_ENV === "production" &&
    !isPostgresEnabled() &&
    process.env.ALLOW_SQLITE_IN_PRODUCTION !== "true"
  ) {
    throw new Error(
      "Production requires PostgreSQL (DATABASE_URL or PGHOST); silent SQLite fallback is disabled"
    );
  }
  if (isPostgresEnabled()) {
    await runPgMigrations();
    return;
  }
  getSqliteDb();
}

export async function checkDatabaseReady(): Promise<{
  ok: boolean;
  driver: "postgres" | "sqlite";
  latencyMs: number | null;
  migrationsApplied?: number;
  error?: string;
}> {
  if (isPostgresEnabled()) {
    const r = await checkPgReady();
    return { driver: "postgres", ...r };
  }
  const t0 = process.hrtime.bigint();
  try {
    const db = getSqliteDb();
    db.prepare("SELECT 1 AS ok").get();
    const latencyMs = Math.round((Number(process.hrtime.bigint() - t0) / 1e6) * 100) / 100;
    return { driver: "sqlite", ok: true, latencyMs };
  } catch (err) {
    return { driver: "sqlite", ok: false, latencyMs: null, error: redactDbError(err) };
  }
}

export async function closeDatabase(): Promise<void> {
  await closePgPool();
}
