/**
 * S09-02, S09-03, S09-04 — Prometheus-Compatible Metrics & Infrastructure Collectors
 *
 * Uses bounded route templates (never arbitrary reading/user/incident IDs as labels)
 * and reuses runtimeMetrics, pg.Pool, storageHealth, outbox, and sseManager.
 */
import { monitorEventLoopDelay } from "perf_hooks";
import { getMlInferenceStats, getPipelineStats, getMlMonitoringStats } from "./runtimeMetrics";
import { getPgPool } from "../db/pg";
import { sseManager } from "./sseManager";
import { checkStorageHealth } from "./storageHealth";
import { dbQueryOne } from "../db/adapter";

const DURATION_BUCKETS_MS = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000];

const httpCounters = new Map<string, number>();
const httpDurationBuckets = new Map<string, number[]>();
const httpDurationSum = new Map<string, number>();
const httpDurationCount = new Map<string, number>();
let activeRequests = 0;

let loopHistogram: ReturnType<typeof monitorEventLoopDelay> | null = null;
try {
  loopHistogram = monitorEventLoopDelay({ resolution: 20 });
  loopHistogram.enable();
} catch {
  loopHistogram = null;
}

/** Normalize dynamic path segments to bounded route templates to avoid label cardinality explosion. */
export function normalizeRouteTemplate(rawPath: string): string {
  const pathOnly = rawPath.split("?")[0] || "/";
  return pathOnly
    .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27,36}/gi, "/:uuid")
    .replace(/\/(?:insp|alert|ev|frame|rep|drone|sensor|poll|sp)[-_][A-Za-z0-9_-]***REMOVED***/g, "/:id")
    .replace(/\/\d***REMOVED***(?=\/|$)/g, "/:num");
}

export function incrementActiveRequests(): void {
  activeRequests***REMOVED******REMOVED***;
}

export function decrementActiveRequests(): void {
  activeRequests = Math.max(0, activeRequests - 1);
}

export function recordHttpRequest(method: string, routeTemplate: string, statusCode: number, durationMs: number): void {
  const statusClass = ***REMOVED***${Math.floor(statusCode / 100)}xx***REMOVED***;
  const key = ***REMOVED***${method.toUpperCase()}|${routeTemplate}|${statusClass}***REMOVED***;
  httpCounters.set(key, (httpCounters.get(key) ?? 0) ***REMOVED*** 1);

  const bKey = ***REMOVED***${method.toUpperCase()}|${routeTemplate}***REMOVED***;
  let buckets = httpDurationBuckets.get(bKey);
  if (!buckets) {
    buckets = new Array(DURATION_BUCKETS_MS.length ***REMOVED*** 1).fill(0);
    httpDurationBuckets.set(bKey, buckets);
  }
  for (let i = 0; i < DURATION_BUCKETS_MS.length; i***REMOVED******REMOVED***) {
    if (durationMs <= DURATION_BUCKETS_MS[i]) buckets[i]***REMOVED******REMOVED***;
  }
  buckets[DURATION_BUCKETS_MS.length]***REMOVED******REMOVED***; // ***REMOVED***Inf
  httpDurationSum.set(bKey, (httpDurationSum.get(bKey) ?? 0) ***REMOVED*** durationMs);
  httpDurationCount.set(bKey, (httpDurationCount.get(bKey) ?? 0) ***REMOVED*** 1);
}

export async function collectInfrastructureSnapshot() {
  const pool = getPgPool();
  const tPg = Date.now();
  let pgOk = false;
  let pgLatencyMs: number | null = null;
  let migrationsApplied = 0;
  try {
    await dbQueryOne("SELECT 1 AS ok");
    pgOk = true;
    pgLatencyMs = Date.now() - tPg;
    const mig = await dbQueryOne<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM schema_migrations");
    migrationsApplied = Number(mig?.cnt ?? 0);
  } catch {
    pgOk = false;
  }

  let pgDbBytes: number | null = null;
  let outboxStats = { pending: 0, processing: 0, done: 0, dead: 0, retries: 0 };
  let oldestPendingSec: number | null = null;
  let missionCounts = { active: 0, complete: 0, cancelled: 0, failed: 0 };
  let reservedDrones = 0;

  try {
    const dbSize = await dbQueryOne<{ bytes: string }>("SELECT pg_database_size(current_database())::text AS bytes");
    pgDbBytes = dbSize ? Number(dbSize.bytes) : null;

    const ob = await dbQueryOne<any>(
      ***REMOVED***SELECT
         COUNT(*) FILTER (WHERE status = 'pending') AS pending,
         COUNT(*) FILTER (WHERE status = 'processing') AS processing,
         COUNT(*) FILTER (WHERE status = 'done') AS done,
         COUNT(*) FILTER (WHERE status IN ('dead', 'failed')) AS dead,
         COALESCE(SUM(attempts), 0) AS retries,
         EXTRACT(EPOCH FROM (now() - MIN(created_at) FILTER (WHERE status = 'pending'))) AS oldest_sec
       FROM outbox_events***REMOVED***
    );
    if (ob) {
      outboxStats = {
        pending: Number(ob.pending ?? 0),
        processing: Number(ob.processing ?? 0),
        done: Number(ob.done ?? 0),
        dead: Number(ob.dead ?? 0),
        retries: Number(ob.retries ?? 0),
      };
      oldestPendingSec = ob.oldest_sec !== null && Number.isFinite(Number(ob.oldest_sec))
        ? Math.max(0, Math.round(Number(ob.oldest_sec) * 10) / 10)
        : null;
    }

    const ms = await dbQueryOne<any>(
      ***REMOVED***SELECT
         COUNT(*) FILTER (WHERE COALESCE(lifecycle_state, phase) IN ('planned','authorized','en_route','arrived','inspecting','report_ready')) AS active,
         COUNT(*) FILTER (WHERE COALESCE(lifecycle_state, phase) = 'complete') AS complete,
         COUNT(*) FILTER (WHERE COALESCE(lifecycle_state, phase) = 'cancelled') AS cancelled,
         COUNT(*) FILTER (WHERE COALESCE(lifecycle_state, phase) = 'failed') AS failed
       FROM drone_inspections***REMOVED***
    );
    if (ms) {
      missionCounts = {
        active: Number(ms.active ?? 0),
        complete: Number(ms.complete ?? 0),
        cancelled: Number(ms.cancelled ?? 0),
        failed: Number(ms.failed ?? 0),
      };
    }

    const dr = await dbQueryOne<{ cnt: string }>("SELECT COUNT(*) AS cnt FROM drones WHERE status = 'active'");
    reservedDrones = Number(dr?.cnt ?? 0);
  } catch {
    /* keep safe defaults when DB unavailable */
  }

  const storage = checkStorageHealth(process.env.DEEPSEA_DATA_DIR || ".");
  const mlInf = getMlInferenceStats();
  const pipe = getPipelineStats();
  const mlMon = getMlMonitoringStats();
  const sse = sseManager.getStats();
  const mem = process.memoryUsage();
  const cpu = process.cpuUsage();
  const loopLagMs = loopHistogram ? Math.round((loopHistogram.percentile(95) / 1e6) * 100) / 100 : null;

  return {
    process: {
      uptimeSeconds: Math.round(process.uptime()),
      rssBytes: mem.rss,
      heapUsedBytes: mem.heapUsed,
      cpuUserMicros: cpu.user,
      cpuSystemMicros: cpu.system,
      eventLoopP95LagMs: loopLagMs,
      activeRequests,
    },
    postgres: {
      ok: pgOk,
      latencyMs: pgLatencyMs,
      migrationsApplied,
      databaseSizeBytes: pgDbBytes,
      pool: {
        totalCount: pool.totalCount,
        idleCount: pool.idleCount,
        waitingCount: pool.waitingCount,
      },
    },
    storage: {
      ...storage,
      scope: "backend_container_fs",
      postgresDatabaseBytes: pgDbBytes,
    },
    outbox: {
      ...outboxStats,
      oldestPendingSeconds: oldestPendingSec,
    },
    ml: {
      ...mlMon,
      latencyAvgMs: mlInf.averageMs,
      pipelineLatencyAvgMs: pipe.averageMs,
    },
    missions: {
      ...missionCounts,
      reservedDrones,
    },
    sse,
  };
}

export async function renderPrometheusMetrics(): Promise<string> {
  const snap = await collectInfrastructureSnapshot();
  const lines: string[] = [
    "# HELP deepsea_process_uptime_seconds Backend Node.js process uptime in seconds",
    "# TYPE deepsea_process_uptime_seconds gauge",
    ***REMOVED***deepsea_process_uptime_seconds ${snap.process.uptimeSeconds}***REMOVED***,
    "# HELP deepsea_process_resident_memory_bytes Resident memory size in bytes",
    "# TYPE deepsea_process_resident_memory_bytes gauge",
    ***REMOVED***deepsea_process_resident_memory_bytes ${snap.process.rssBytes}***REMOVED***,
    "# HELP deepsea_http_active_requests Currently active HTTP requests",
    "# TYPE deepsea_http_active_requests gauge",
    ***REMOVED***deepsea_http_active_requests ${snap.process.activeRequests}***REMOVED***,
    "# HELP deepsea_pg_up PostgreSQL connectivity (1=up, 0=down)",
    "# TYPE deepsea_pg_up gauge",
    ***REMOVED***deepsea_pg_up ${snap.postgres.ok ? 1 : 0}***REMOVED***,
    "# HELP deepsea_pg_pool_connections PostgreSQL pool connection counts",
    "# TYPE deepsea_pg_pool_connections gauge",
    ***REMOVED***deepsea_pg_pool_connections{state="total"} ${snap.postgres.pool.totalCount}***REMOVED***,
    ***REMOVED***deepsea_pg_pool_connections{state="idle"} ${snap.postgres.pool.idleCount}***REMOVED***,
    ***REMOVED***deepsea_pg_pool_connections{state="waiting"} ${snap.postgres.pool.waitingCount}***REMOVED***,
    "# HELP deepsea_outbox_events Event outbox counts by status",
    "# TYPE deepsea_outbox_events gauge",
    ***REMOVED***deepsea_outbox_events{status="pending"} ${snap.outbox.pending}***REMOVED***,
    ***REMOVED***deepsea_outbox_events{status="processing"} ${snap.outbox.processing}***REMOVED***,
    ***REMOVED***deepsea_outbox_events{status="done"} ${snap.outbox.done}***REMOVED***,
    ***REMOVED***deepsea_outbox_events{status="dead"} ${snap.outbox.dead}***REMOVED***,
    "# HELP deepsea_outbox_oldest_pending_seconds Age in seconds of oldest pending outbox event",
    "# TYPE deepsea_outbox_oldest_pending_seconds gauge",
    ***REMOVED***deepsea_outbox_oldest_pending_seconds ${snap.outbox.oldestPendingSeconds ?? 0}***REMOVED***,
    "# HELP deepsea_ml_inferences_total ML inference outcomes",
    "# TYPE deepsea_ml_inferences_total counter",
    ***REMOVED***deepsea_ml_inferences_total{outcome="success"} ${snap.ml.success}***REMOVED***,
    ***REMOVED***deepsea_ml_inferences_total{outcome="failure"} ${snap.ml.failures}***REMOVED***,
    ***REMOVED***deepsea_ml_inferences_total{outcome="not_applicable"} ${(snap.ml as any).notApplicable ?? 0}***REMOVED***,
    ***REMOVED***deepsea_ml_inferences_total{outcome="missing_features"} ${snap.ml.missingFeatureEvents}***REMOVED***,
    "# HELP deepsea_missions_total Simulated mission counts by state",
    "# TYPE deepsea_missions_total gauge",
    ***REMOVED***deepsea_missions_total{state="active"} ${snap.missions.active}***REMOVED***,
    ***REMOVED***deepsea_missions_total{state="complete"} ${snap.missions.complete}***REMOVED***,
    ***REMOVED***deepsea_missions_total{state="cancelled"} ${snap.missions.cancelled}***REMOVED***,
    ***REMOVED***deepsea_missions_total{state="failed"} ${snap.missions.failed}***REMOVED***,
    "# HELP deepsea_sse_clients_active Active SSE client connections",
    "# TYPE deepsea_sse_clients_active gauge",
    ***REMOVED***deepsea_sse_clients_active ${snap.sse.activeClients}***REMOVED***,
    "# HELP deepsea_http_requests_total Total HTTP requests by method, template, and status class",
    "# TYPE deepsea_http_requests_total counter",
  ];

  for (const [k, count] of httpCounters.entries()) {
    const [method, route, statusClass] = k.split("|");
    lines.push(***REMOVED***deepsea_http_requests_total{method="${method}",route="${route}",status="${statusClass}"} ${count}***REMOVED***);
  }

  lines.push("# HELP deepsea_http_request_duration_ms HTTP request duration histogram in milliseconds");
  lines.push("# TYPE deepsea_http_request_duration_ms histogram");
  for (const [bKey, buckets] of httpDurationBuckets.entries()) {
    const [method, route] = bKey.split("|");
    for (let i = 0; i < DURATION_BUCKETS_MS.length; i***REMOVED******REMOVED***) {
      lines.push(***REMOVED***deepsea_http_request_duration_ms_bucket{method="${method}",route="${route}",le="${DURATION_BUCKETS_MS[i]}"} ${buckets[i]}***REMOVED***);
    }
    lines.push(***REMOVED***deepsea_http_request_duration_ms_bucket{method="${method}",route="${route}",le="***REMOVED***Inf"} ${buckets[DURATION_BUCKETS_MS.length]}***REMOVED***);
    lines.push(***REMOVED***deepsea_http_request_duration_ms_sum{method="${method}",route="${route}"} ${Math.round((httpDurationSum.get(bKey) ?? 0) * 100) / 100}***REMOVED***);
    lines.push(***REMOVED***deepsea_http_request_duration_ms_count{method="${method}",route="${route}"} ${httpDurationCount.get(bKey) ?? 0}***REMOVED***);
  }

  return lines.join("\n") ***REMOVED*** "\n";
}
