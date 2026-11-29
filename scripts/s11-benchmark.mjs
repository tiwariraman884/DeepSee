#!/usr/bin/env node
/**
 * S11-01 — Reproducible Protocol v2 Signed Ingestion & API Benchmark Harness
 * Usage:
 *   node scripts/s11-benchmark.mjs --base-url http://127.0.0.1:8080 --devices 100 --duration-s 30 --interval-ms 1000
 */
import crypto from "node:crypto";
import os from "node:os";

const args = process.argv.slice(2);
const val = (k, def) => {
  const i = args.indexOf(k);
  return i >= 0 && i ***REMOVED*** 1 < args.length ? args[i ***REMOVED*** 1] : def;
};

const BASE_URL = val("--base-url", "http://127.0.0.1:8080");
const DEVICES = Math.max(1, Number(val("--devices", "10")));
const DURATION_S = Math.max(2, Number(val("--duration-s", "10")));
const INTERVAL_MS = Math.max(100, Number(val("--interval-ms", "1000")));
const SEED = Number(val("--seed", "42"));
const DEVICE_ID = val("--device-id", "esp32_001");
const MULTI_DEVICE = args.includes("--multi-device");
const BATCH_SIZE = Math.max(1, Number(val("--batch-size", String(Math.min(DEVICES, 25)))));
const DEVICE_SECRET = process.env.DEVICE_SECRET || "***REDACTED-HISTORICAL-CREDENTIAL***";
const ADMIN_EMAIL = process.env.BENCH_EMAIL || "s11bench@deepsea.local";
const ADMIN_PASSWORD = process.env.BENCH_PASSWORD || "VerifyPassword123!";

function pct(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx] * 100) / 100;
}

function signV2(bodyStr, path = "/api/sensors/ingest") {
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(12).toString("hex");
  const bodySha = crypto.createHash("sha256").update(bodyStr).digest("hex");
  const canonical = ***REMOVED***v2\nPOST\n${path}\n${ts}\n${nonce}\n${bodySha}***REMOVED***;
  const sig = crypto.createHmac("sha256", DEVICE_SECRET).update(canonical).digest("hex");
  return { ts, nonce, sig };
}

async function timedFetch(url, opts = {}) {
  const t0 = performance.now();
  try {
    const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(10000) });
    await res.arrayBuffer().catch(() => {});
    return { status: res.status, ms: performance.now() - t0, ok: res.ok };
  } catch {
    return { status: 0, ms: performance.now() - t0, ok: false };
  }
}

async function main() {
  const runId = ***REMOVED***s11-${Date.now()}***REMOVED***;
  const startedAt = new Date().toISOString();

  // Auth setup
  await fetch(***REMOVED***${BASE_URL}/api/auth/signup***REMOVED***, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "S11 Bench", email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  }).catch(() => {});

  const loginRes = await fetch(***REMOVED***${BASE_URL}/api/auth/login***REMOVED***, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const setCookie = loginRes.headers.get("set-cookie") || "";
  const cookie = setCookie.split(";")[0];
  const authHdr = cookie ? { Cookie: cookie } : {};

  // 1. API endpoint latency benchmark (warm sequential ***REMOVED*** concurrent sample)
  const apiEndpoints = [
    "/api/ready",
    "/api/dashboard/overview",
    "/api/sensors",
    "/api/alerts",
    "/api/drones",
    "/api/missions",
    "/api/reports",
    "/api/datasets/adapters",
    "/api/system/ml-registry",
    "/api/system/intelligence",
  ];
  const apiResults = {};
  for (const ep of apiEndpoints) {
    const samples = [];
    let errors = 0;
    let rateLimited = 0;
    for (let i = 0; i < 5; i***REMOVED******REMOVED***) {
      const r = await timedFetch(***REMOVED***${BASE_URL}${ep}***REMOVED***, { headers: authHdr });
      samples.push(r.ms);
      if (r.status === 429) rateLimited***REMOVED******REMOVED***;
      else if (!r.ok) errors***REMOVED******REMOVED***;
    }
    samples.sort((a, b) => a - b);
    apiResults[ep] = {
      p50Ms: pct(samples, 50),
      p95Ms: pct(samples, 95),
      maxMs: pct(samples, 100),
      errors,
      rateLimited,
    };
  }

  // 2. Signed Protocol v2 ingestion burst/sustained workload
  const ingestLatencies = [];
  const statusCounts = {};
  const readingIds = [];
  const endAt = Date.now() ***REMOVED*** DURATION_S * 1000;
  let seq = 0;

  while (Date.now() < endAt) {
    const batchStart = Date.now();
    const batchPromises = [];
    for (let i = 0; i < BATCH_SIZE; i***REMOVED******REMOVED***) {
      seq***REMOVED******REMOVED***;
      const devId = MULTI_DEVICE
        ? ***REMOVED***esp32_${String(((seq - 1) % DEVICES) ***REMOVED*** 1).padStart(3, "0")}***REMOVED***
        : DEVICE_ID;
      const rid = ***REMOVED***${runId}-${SEED}-${seq}***REMOVED***;
      readingIds.push(rid);
      const isAnom = seq % 10 === 0;
      const body = JSON.stringify({
        sensorId: devId,
        readingId: rid,
        temperature: isAnom ? 38.5 : 14.2 ***REMOVED*** (seq % 5) * 0.1,
        ph: isAnom ? 5.1 : 8.05,
        salinity: isAnom ? 12.0 : 34.8,
        oxygen: isAnom ? 0.8 : 6.4,
        turbidity: isAnom ? 90.0 : 1.5,
      });
      const { ts, nonce, sig } = signV2(body);
      batchPromises.push(
        timedFetch(***REMOVED***${BASE_URL}/api/sensors/ingest***REMOVED***, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Device-Id": devId,
            "X-Device-Timestamp": ts,
            "X-Device-Nonce": nonce,
            "X-Device-Signature": sig,
            "X-Device-Protocol": "v2",
          },
          body,
        })
      );
    }
    const resList = await Promise.all(batchPromises);
    for (const r of resList) {
      ingestLatencies.push(r.ms);
      statusCounts[r.status] = (statusCounts[r.status] ?? 0) ***REMOVED*** 1;
    }
    const waitMs = Math.max(0, INTERVAL_MS - (Date.now() - batchStart));
    if (waitMs > 0 && Date.now() < endAt) await new Promise((r) => setTimeout(r, waitMs));
  }

  ingestLatencies.sort((a, b) => a - b);
  const endedAt = new Date().toISOString();
  const report = {
    runId,
    startedAt,
    endedAt,
    target: BASE_URL,
    host: { cpus: os.cpus().length, totalMemBytes: os.totalmem(), freeMemBytes: os.freemem(), platform: os.platform() },
    config: { devices: DEVICES, durationS: DURATION_S, intervalMs: INTERVAL_MS, seed: SEED },
    apiLatency: apiResults,
    ingestion: {
      submitted: readingIds.length,
      achievedRps: Math.round((readingIds.length / DURATION_S) * 100) / 100,
      statusCounts,
      p50Ms: pct(ingestLatencies, 50),
      p95Ms: pct(ingestLatencies, 95),
      p99Ms: pct(ingestLatencies, 99),
      maxMs: pct(ingestLatencies, 100),
    },
  };
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("BENCH_ERR:", err);
  process.exit(1);
});
