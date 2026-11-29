import fs from "fs";

export type StorageStatus = "ok" | "low" | "critical" | "unknown";

export interface StorageHealth {
  scope?: "backend_container_fs";
  status: StorageStatus;
  ok: boolean;
  warn: boolean;
  diskFreePct: number | null;
  diskAvailableBytes: number | null;
  diskTotalBytes: number | null;
  sqliteFreePct: number | null;
  sqliteFreeBytes: number | null;
  sqliteTotalBytes: number | null;
  sqliteWarn: boolean;
  error?: string;
}

const LOW_FREE_PCT = 15;
const CRITICAL_FREE_PCT = 5;
const LOW_FREE_BYTES = 250 * 1024 * 1024;
const CRITICAL_FREE_BYTES = 50 * 1024 * 1024;

export function checkStorageHealth(
  dataDir: string,
  db?: any,
  statfsFn: (p: string) => fs.StatsFs = fs.statfsSync
): StorageHealth {
  let sqliteFreePct: number | null = null;
  let sqliteFreeBytes: number | null = null;
  let sqliteTotalBytes: number | null = null;
  let sqliteWarn = false;

  if (db) {
    try {
      const pageCount = Number(db.prepare("PRAGMA page_count").get()?.page_count ?? 0);
      const freelistCount = Number(db.prepare("PRAGMA freelist_count").get()?.freelist_count ?? 0);
      const pageSize = Number(db.prepare("PRAGMA page_size").get()?.page_size ?? 4096);
      sqliteFreePct = pageCount > 0 ? Math.round((freelistCount / pageCount) * 1000) / 10 : 0;
      sqliteFreeBytes = freelistCount * pageSize;
      sqliteTotalBytes = pageCount * pageSize;
      sqliteWarn = sqliteFreePct >= 25;
    } catch {
      /* ignore sqlite pragma errors; database check handles availability */
    }
  }

  try {
    const stats = statfsFn(dataDir);
    const bsize = Number(stats.bsize);
    const blocks = Number(stats.blocks);
    const bavail = Number(stats.bavail);
    if (!Number.isFinite(bsize) || !Number.isFinite(blocks) || !Number.isFinite(bavail) || blocks <= 0 || bsize <= 0) {
      return {
        scope: "backend_container_fs",
        status: "unknown",
        ok: true,
        warn: sqliteWarn,
        diskFreePct: null,
        diskAvailableBytes: null,
        diskTotalBytes: null,
        sqliteFreePct,
        sqliteFreeBytes,
        sqliteTotalBytes,
        sqliteWarn,
        error: "filesystem statistics unavailable",
      };
    }

    const diskTotalBytes = blocks * bsize;
    const diskAvailableBytes = bavail * bsize;
    const diskFreePct = Math.round((diskAvailableBytes / diskTotalBytes) * 1000) / 10;

    if (diskFreePct < CRITICAL_FREE_PCT || diskAvailableBytes < CRITICAL_FREE_BYTES) {
      return {
        scope: "backend_container_fs",
        status: "critical",
        ok: false,
        warn: true,
        diskFreePct,
        diskAvailableBytes,
        diskTotalBytes,
        sqliteFreePct,
        sqliteFreeBytes,
        sqliteTotalBytes,
        sqliteWarn,
      };
    }

    const low = diskFreePct < LOW_FREE_PCT || diskAvailableBytes < LOW_FREE_BYTES;
    return {
      scope: "backend_container_fs",
      status: low ? "low" : "ok",
      ok: true,
      warn: low || sqliteWarn,
      diskFreePct,
      diskAvailableBytes,
      diskTotalBytes,
      sqliteFreePct,
      sqliteFreeBytes,
      sqliteTotalBytes,
      sqliteWarn,
    };
  } catch (err: any) {
    return {
      scope: "backend_container_fs",
      status: "unknown",
      ok: true,
      warn: sqliteWarn,
      diskFreePct: null,
      diskAvailableBytes: null,
      diskTotalBytes: null,
      sqliteFreePct,
      sqliteFreeBytes,
      sqliteTotalBytes,
      sqliteWarn,
      error: err?.message ?? "filesystem statistics unavailable",
    };
  }
}
