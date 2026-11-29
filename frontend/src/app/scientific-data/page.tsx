"use client";

import { useCallback, useEffect, useState } from "react";
import { Database, Play, Pause, Square, StepForward, RefreshCw, AlertTriangle } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default function ScientificDataPage() {
  const [adapters, setAdapters] = useState<any[]>([]);
  const [imports, setImports] = useState<any[]>([]);
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [replays, setReplays] = useState<any[]>([]);
  const [preview, setPreview] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, iRes, sRes, rRes] = await Promise.all([
        fetch("/api/datasets/adapters").then((r) => (r.ok ? r.json() : { adapters: [] })),
        fetch("/api/datasets/imports").then((r) => (r.ok ? r.json() : { imports: [] })),
        fetch("/api/datasets/scenarios").then((r) => (r.ok ? r.json() : { scenarios: [] })),
        fetch("/api/datasets/replay").then((r) => (r.ok ? r.json() : { sessions: [] })),
      ]);
      setAdapters(aRes.adapters ?? []);
      setImports(iRes.imports ?? []);
      setScenarios(sRes.scenarios ?? []);
      setReplays(rRes.sessions ?? rRes.replays ?? []);
    } catch (e: any) {
      setError(e?.message || "Failed to load scientific dataset APIs");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function importArgo() {
    setNotice(null);
    const res = await fetch("/api/datasets/import/argo", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const data = await res.json().catch(() => ({}));
    setNotice(res.ok ? ***REMOVED***Argo import complete (${data.importedCount ?? data.imported ?? 0} rows)***REMOVED*** : data.error || ***REMOVED***Import rejected (${res.status})***REMOVED***);
    void loadAll();
  }

  async function previewScenario(id: string) {
    const res = await fetch(***REMOVED***/api/datasets/scenarios/${encodeURIComponent(id)}/preview***REMOVED***, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setPreview(data);
    else setNotice(data.error || ***REMOVED***Preview failed (${res.status})***REMOVED***);
  }

  async function createReplay() {
    const res = await fetch("/api/datasets/replay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ datasetId: "argo_sample_2025_01_01", speedMultiplier: 1 }),
    });
    const data = await res.json().catch(() => ({}));
    setNotice(res.ok ? ***REMOVED***Replay session created: ${data.session?.id ?? data.id ?? "ok"}***REMOVED*** : data.error || ***REMOVED***Create replay failed (${res.status})***REMOVED***);
    void loadAll();
  }

  async function replayAction(id: string, action: "start" | "pause" | "resume" | "step" | "stop") {
    const res = await fetch(***REMOVED***/api/datasets/replay/${encodeURIComponent(id)}/${action}***REMOVED***, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setNotice(res.ok ? ***REMOVED***Replay ${action} ok***REMOVED*** : data.error || ***REMOVED***Replay ${action} failed (${res.status})***REMOVED***);
    void loadAll();
  }

  return (
    <DashboardShell title="Scientific Data, Simulation & Historical Replay">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ocean-200/75">
            Observed scientific datasets (Argo), deterministic simulation scenarios, and historical replay controls.
          </p>
          <button
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-2 rounded-lg border border-ocean-500/20 px-3 py-1.5 text-xs font-medium text-ocean-100 hover:bg-ocean-500/10"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {notice && (
          <div role="status" className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-2 text-xs text-sky-200">
            {notice}
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
          <div>
            <p className="font-semibold">Scientific Provenance &amp; ML Eligibility Notice</p>
            <p className="mt-1 text-amber-100/80">
              Observed Argo sample profiles contain pressure and temperature only; salinity, dissolved oxygen, pH, and turbidity are absent (***REMOVED***null***REMOVED***) and marked ineligible for the 5-feature Isolation Forest model. Historical replay preserves original observation timestamps and is never physical real-time telemetry.
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Scientific Dataset Adapters & Imports"
              action={
                <button
                  onClick={() => void importArgo()}
                  className="rounded-lg bg-ocean-500/20 px-3 py-1.5 text-xs font-medium text-ocean-100 hover:bg-ocean-500/30"
                >
                  Import Argo Sample (Admin)
                </button>
              }
            />
            {loading ? (
              <p className="text-xs text-ocean-200/60">Loading adapters...</p>
            ) : (
              <div className="space-y-3 text-xs">
                {adapters.map((a: any) => (
                  <div key={a.id} className="rounded-lg border border-ocean-500/15 bg-abyss-900/50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white flex items-center gap-1.5">
                        <Database className="h-3.5 w-3.5 text-sky-400" /> {a.name ?? a.id}
                      </span>
                      <Badge label={a.license ?? "Public"} variant="info" />
                    </div>
                    <p className="mt-1 text-ocean-200/70">Provider: {a.provider ?? "Argo GDAC"} · Source: {a.sourceType ?? "observed_scientific"}</p>
                  </div>
                ))}
                <div className="pt-2 border-t border-ocean-500/10">
                  <p className="font-semibold text-ocean-100 mb-2">Recent Imports ({imports.length})</p>
                  {imports.length === 0 ? (
                    <p className="text-ocean-200/60">No dataset imports recorded yet.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {imports.slice(0, 5).map((imp: any) => (
                        <li key={imp.id} className="flex items-center justify-between text-ocean-200/80">
                          <span>{imp.dataset_name ?? imp.datasetId ?? imp.id}</span>
                          <span>{imp.row_count ?? imp.rowCount ?? 0} rows · {imp.status ?? "imported"}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Historical Replay Engine"
              action={
                <button
                  onClick={() => void createReplay()}
                  className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30"
                >
                  New Replay Session (Admin)
                </button>
              }
            />
            {replays.length === 0 ? (
              <p className="text-xs text-ocean-200/60">No replay sessions created yet.</p>
            ) : (
              <div className="space-y-3 text-xs">
                {replays.slice(0, 5).map((r: any) => (
                  <div key={r.id} className="rounded-lg border border-ocean-500/15 bg-abyss-900/50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{r.dataset_id ?? r.datasetId ?? r.id}</span>
                      <Badge label={r.status ?? "idle"} variant="info" />
                    </div>
                    <p className="mt-1 text-ocean-200/70">
                      Cursor: {r.cursor_index ?? r.cursorIndex ?? 0} / {r.total_rows ?? r.totalRows ?? "?"} · Historical Replay
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button onClick={() => void replayAction(r.id, "start")} className="inline-flex items-center gap-1 rounded bg-ocean-500/20 px-2 py-1 text-[11px] text-ocean-100"><Play className="h-3 w-3" /> Start</button>
                      <button onClick={() => void replayAction(r.id, "pause")} className="inline-flex items-center gap-1 rounded bg-ocean-500/20 px-2 py-1 text-[11px] text-ocean-100"><Pause className="h-3 w-3" /> Pause</button>
                      <button onClick={() => void replayAction(r.id, "step")} className="inline-flex items-center gap-1 rounded bg-ocean-500/20 px-2 py-1 text-[11px] text-ocean-100"><StepForward className="h-3 w-3" /> Step</button>
                      <button onClick={() => void replayAction(r.id, "stop")} className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-1 text-[11px] text-rose-200"><Square className="h-3 w-3" /> Stop</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader title="Deterministic Simulation Lab (8 Scenarios · Synthetic Data)" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            {scenarios.map((s: any) => (
              <div key={s.id} className="rounded-lg border border-ocean-500/15 bg-abyss-900/50 p-3 flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-white">{s.name ?? s.id}</span>
                    <Badge label="synthetic" variant="warning" />
                  </div>
                  <p className="mt-1 text-ocean-200/70">{s.description}</p>
                </div>
                <button
                  onClick={() => void previewScenario(s.id)}
                  className="rounded bg-ocean-500/20 px-2.5 py-1.5 text-left font-medium text-ocean-100 hover:bg-ocean-500/30"
                >
                  Preview Deterministic Output
                </button>
              </div>
            ))}
          </div>
          {preview && (
            <pre className="mt-4 max-h-56 overflow-auto rounded-lg bg-abyss-950 p-3 text-[11px] text-ocean-200/90">
              {JSON.stringify(preview, null, 2)}
            </pre>
          )}
        </Card>
      </div>
    </DashboardShell>
  );
}
