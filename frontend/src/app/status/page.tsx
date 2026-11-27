"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Waves, CheckCircle2, XCircle, AlertTriangle, Activity } from "lucide-react";

/**
 * Platform status — backed by GET /api/ready and GET /api/health.
 *
 * This page used to be entirely fabricated: eight hardcoded services each with
 * an invented uptime ("99.98%"), two invented incidents with dates and
 * durations, and a hardcoded "All systems operational" banner. None of it was
 * connected to anything. A status page that always says "operational" is worse
 * than no status page — it actively misinforms during an outage.
 *
 * What it shows now is what the server actually reports:
 *   - API          GET /api/health  → process up ***REMOVED*** database answers a query
 *   - Database     checks.database  → real query latency
 *   - Anomaly model checks.ml       → ready | starting | unavailable
 *   - Sensor pipeline checks.sensorPipeline.active → ingest can be processed
 *
 * Uptime history is NOT displayed because the application does not record it;
 * inventing a percentage would repeat the same defect. ***REMOVED***uptimeSeconds***REMOVED*** below is
 * the live process uptime from the server, labelled as such.
 */

interface ComponentStatus {
  name: string;
  status: "operational" | "degraded" | "down" | "unknown";
  detail: string;
}

interface Checks {
  database?: { ok: boolean; latencyMs: number | null };
  ml?: { ok: boolean; state: string; transport: string };
  sensorPipeline?: { active: boolean };
}

export default function StatusPage() {
  const [components, setComponents] = useState<ComponentStatus[] | null>(null);
  const [processUptime, setProcessUptime] = useState<number | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [reachable, setReachable] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const [healthRes, readyRes] = await Promise.all([
          fetch("/api/health", { cache: "no-store" }),
          fetch("/api/ready", { cache: "no-store" }),
        ]);
        const health = healthRes.ok ? await healthRes.json() : null;
        const ready = await readyRes.json().catch(() => null);
        if (cancelled) return;

        // /api/health answers 503 when the database is unreachable, but the body
        // is still JSON with the component detail — use whichever parsed.
        const checks: Checks = health?.checks ?? ready?.checks ?? {};
        setReachable(!!health || !!ready);

        const list: ComponentStatus[] = [];
        list.push({
          name: "API Server",
          status: health ? "operational" : "down",
          detail: health
            ? "Responding to requests"
            : "No response from /api/health",
        });
        list.push({
          name: "Telemetry Database",
          status: checks.database?.ok ? "operational" : "down",
          detail: checks.database?.ok
            ? ***REMOVED***Query answered in ${checks.database.latencyMs ?? "?"} ms***REMOVED***
            : "Database query failed",
        });
        list.push({
          name: "Anomaly Detection Model",
          status: checks.ml?.ok ? "operational" : checks.ml?.state === "starting" ? "degraded" : "down",
          detail: checks.ml?.ok
            ? ***REMOVED***Model loaded (${checks.ml.transport} transport)***REMOVED***
            : checks.ml?.state === "starting"
              ? "Model is loading"
              : "Model unavailable — readings are stored without a verdict",
        });
        list.push({
          name: "Sensor Pipeline",
          status: checks.sensorPipeline?.active ? "operational" : "degraded",
          detail: checks.sensorPipeline?.active
            ? "Consumer → Dispatcher → Inspector running"
            : "Not initialized on this instance — ingestion returns 503",
        });
        setComponents(list);
        setProcessUptime(typeof health?.uptime === "number" ? health.uptime : ready?.uptime ?? null);
        setLastChecked(new Date());
      } catch {
        if (cancelled) return;
        setReachable(false);
        setComponents(null);
        setLastChecked(new Date());
      }
    };

    load();
    const interval = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const allOperational =
    components !== null && components.every((c) => c.status === "operational");

  const headline =
    reachable === null
      ? "Checking system status…"
      : reachable === false
        ? "Status endpoint unreachable"
        : allOperational
          ? "All components operational"
          : "Some components degraded";

  return (
    <main id="main-content" className="overflow-hidden">
      <header className="absolute inset-x-0 top-0 z-50">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ocean-500/20 text-ocean-300">
              <Waves className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold text-white">DeepSea Guardian</span>
          </Link>
          <div className="flex items-center gap-2 text-sm text-ocean-200/70">
            <Activity className={***REMOVED***h-4 w-4 ${allOperational ? "text-biolum-400" : "text-coral-400"}***REMOVED***} />
            <span>{headline}</span>
          </div>
        </div>
      </header>

      <section className="relative px-6 pb-20 pt-36">
        <div className="absolute inset-0 bg-radial-glow" />
        <div className="relative mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-ocean-500/30 bg-ocean-500/10 px-4 py-1.5 text-xs font-medium text-ocean-200">
            <Activity className="h-3.5 w-3.5" /> System Status
          </span>
          <h1 className="mt-6 text-4xl font-bold text-white sm:text-5xl">
            Platform <span className="gradient-text">status</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-ocean-200/70">
            Live health of the deployed backend components. Values are read from{" "}
            <code className="text-ocean-200">/api/health</code> and{" "}
            <code className="text-ocean-200">/api/ready</code> every 30 seconds.
          </p>
        </div>
      </section>

      <section className="px-6 py-16">
        <div className="mx-auto max-w-4xl">
          <div className="grid gap-4">
            {(components ?? []).map((s) => (
              <div key={s.name} className="glass rounded-2xl p-6">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {s.status === "operational" ? (
                      <CheckCircle2 className="h-5 w-5 text-biolum-400" />
                    ) : s.status === "degraded" ? (
                      <AlertTriangle className="h-5 w-5 text-coral-400" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-400" />
                    )}
                    <div>
                      <h2 className="font-medium text-white">{s.name}</h2>
                      <p className="text-xs text-ocean-200/60">{s.detail}</p>
                    </div>
                  </div>
                  <span className="whitespace-nowrap text-xs font-medium uppercase tracking-wide text-ocean-200/70">
                    {s.status}
                  </span>
                </div>
              </div>
            ))}

            {components === null && (
              <div className="glass rounded-2xl p-6">
                <div className="flex items-center gap-3">
                  <XCircle className="h-5 w-5 text-rose-400" />
                  <div>
                    <h2 className="font-medium text-white">Status unavailable</h2>
                    <p className="text-xs text-ocean-200/60">
                      The backend did not answer /api/health or /api/ready.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <p className="mt-8 text-center text-xs text-ocean-200/50">
            {lastChecked
              ? ***REMOVED***Last checked ${lastChecked.toLocaleTimeString()}***REMOVED***
              : "Not yet checked"}
            {processUptime !== null &&
              ***REMOVED*** · this server process has been up for ${formatUptime(processUptime)}***REMOVED***}
            {" · "}
            Historical availability is not recorded by this deployment, so no
            uptime percentage is shown.
          </p>
        </div>
      </section>
    </main>
  );
}

function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "unknown";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return ***REMOVED***${d}d ${h}h***REMOVED***;
  if (h > 0) return ***REMOVED***${h}h ${m}m***REMOVED***;
  return ***REMOVED***${m}m***REMOVED***;
}
