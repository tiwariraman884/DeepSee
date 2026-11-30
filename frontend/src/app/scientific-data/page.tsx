"use client";

import { useCallback, useEffect, useState } from "react";
import { Database, Play, Pause, Square, StepForward, RefreshCw, AlertTriangle } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default function ScientificDataPage() {
  const [adapters, setAdapters] = useState<any[]>([]);
  const [imports, setImports] = useState<any[]>([]);
  const [stationSummary, setStationSummary] = useState<any[]>([]);
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [replays, setReplays] = useState<any[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState("NERRS-SWMP-2025-10");
  const [selectedStationId, setSelectedStationId] = useState("noaa_apaebwq");
  const [simMode, setSimMode] = useState<"deterministic" | "data_informed">("data_informed");
  const [preview, setPreview] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, iRes, sumRes, sRes, rRes] = await Promise.all([
        fetch("/api/datasets/adapters").then((r) => (r.ok ? r.json() : { adapters: [] })),
        fetch("/api/datasets/imports").then((r) => (r.ok ? r.json() : { imports: [] })),
        fetch("/api/datasets/summary").then((r) => (r.ok ? r.json() : { stations: [] })),
        fetch("/api/datasets/scenarios").then((r) => (r.ok ? r.json() : { scenarios: [] })),
        fetch("/api/datasets/replay").then((r) => (r.ok ? r.json() : { sessions: [] })),
      ]);
      setAdapters(aRes.adapters ?? []);
      setImports(iRes.imports ?? []);
      setStationSummary(sumRes.stations ?? []);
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
    const res = await fetch(***REMOVED***/api/datasets/scenarios/${encodeURIComponent(id)}/preview***REMOVED***, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: simMode,
        stationId: simMode === "data_informed" ? selectedStationId : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setPreview(data);
    else setNotice(data.error || ***REMOVED***Preview failed (${res.status})***REMOVED***);
  }

  async function createReplay() {
    const res = await fetch("/api/datasets/replay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        datasetId: selectedDatasetId,
        stationId: selectedDatasetId === "NERRS-SWMP-2025-10" ? selectedStationId : undefined,
        speedMultiplier: 1,
      }),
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
      <div className="space-y-6 overflow-x-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ocean-200/75">
            Observed scientific datasets (NOAA NERRS SWMP &amp; Argo), data-informed deterministic simulation, and historical replay controls.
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
              Observed NOAA NERRS SWMP stations (***REMOVED***apaebwq***REMOVED***, ***REMOVED***elksmwq***REMOVED***, ***REMOVED***pdbbywq***REMOVED***) provide 5-feature measurements (***REMOVED***Temp***REMOVED***, ***REMOVED***Sal***REMOVED***, ***REMOVED***DO_mgl***REMOVED***, ***REMOVED***pH***REMOVED***, ***REMOVED***Turb***REMOVED***) with preserved QAQC flags and explicit ML eligibility, whereas Core Argo samples lack ***REMOVED***pH***REMOVED*** and ***REMOVED***turbidity***REMOVED*** (***REMOVED***mlReady=false***REMOVED***). Historical replay preserves original observation timestamps (***REMOVED***OBSERVED***REMOVED***) and is separated from ***REMOVED***SYNTHETIC***REMOVED*** simulation outputs.
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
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
                      <Badge label={a.sourceOrigin ?? a.license ?? "Public"} variant={a.sourceOrigin === "OBSERVED" ? "success" : "info"} />
                    </div>
                    <p className="mt-1 text-ocean-200/70">ID: {a.id} · Trust: {a.trustLevel ?? "SCIENTIFIC_PUBLIC"}</p>
                  </div>
                ))}
                <div className="pt-2 border-t border-ocean-500/10">
                  <p className="font-semibold text-ocean-100 mb-2">Recent Imports ({imports.length})</p>
                  {imports.length === 0 ? (
                    <p className="text-ocean-200/60">No dataset imports recorded yet.</p>
                  ) : (
                    <ul className="space-y-2">
                      {imports.slice(0, 6).map((imp: any) => (
                        <li key={imp.id} className="rounded border border-ocean-500/10 bg-abyss-950/50 p-2 text-ocean-200/80">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-white">{imp.dataset_id ?? imp.datasetId ?? imp.id}</span>
                            <Badge label="OBSERVED" variant="success" />
                          </div>
                          <p className="mt-0.5 text-[11px]">
                            Imported: {imp.imported_count ?? imp.row_count ?? 0} / {imp.record_count ?? 0} · ML-eligible: {imp.ml_ready_count ?? 0} · Rejected: {imp.rejected_count ?? 0}
                          </p>
                          {imp.attribution && <p className="mt-0.5 text-[10px] text-ocean-200/60">{imp.attribution}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {stationSummary.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-ocean-500/10">
                      <p className="font-semibold text-ocean-100 mb-1.5">Imported Observed Stations ({stationSummary.length})</p>
                      <ul className="space-y-1">
                        {stationSummary.map((st: any) => (
                          <li key={***REMOVED***${st.dataset_id}-${st.sensor_id}***REMOVED***} className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ocean-200/80">
                            <span>{st.sensor_id} ({st.dataset_id})</span>
                            <span>{st.total_count} rows · {st.ml_ready_count} ML-ready · {String(st.min_observed_at ?? "").slice(0, 10)}..{String(st.max_observed_at ?? "").slice(0, 10)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Historical Replay Engine"
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Replay dataset"
                    value={selectedDatasetId}
                    onChange={(e) => setSelectedDatasetId(e.target.value)}
                    className="max-w-full rounded-lg border border-ocean-500/20 bg-abyss-900 px-2 py-1 text-xs text-ocean-100"
                  >
                    <option value="NERRS-SWMP-2025-10">NOAA NERRS SWMP (2025-10)</option>
                    <option value="ArgoFloats">Argo GDAC (ArgoFloats)</option>
                  </select>
                  <select
                    aria-label="Station selection"
                    value={selectedStationId}
                    onChange={(e) => setSelectedStationId(e.target.value)}
                    className="max-w-full rounded-lg border border-ocean-500/20 bg-abyss-900 px-2 py-1 text-xs text-ocean-100"
                  >
                    <option value="noaa_apaebwq">apaebwq (Apalachicola, FL)</option>
                    <option value="noaa_elksmwq">elksmwq (Elkhorn Slough, CA)</option>
                    <option value="noaa_pdbbywq">pdbbywq (Padilla Bay, WA)</option>
                  </select>
                  <button
                    onClick={() => void createReplay()}
                    className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30"
                  >
                    New Replay Session (Admin)
                  </button>
                </div>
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
                      Cursor: {r.cursor_index ?? r.cursorIndex ?? 0} / {r.total_records ?? r.total_rows ?? "?"} · Replayed: {r.replayed_records ?? 0} · Historical Replay (OBSERVED)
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
          <CardHeader
            title="Deterministic Simulation Lab (8 Scenarios · Synthetic Data)"
            action={
              <select
                aria-label="Simulation mode"
                value={simMode}
                onChange={(e) => setSimMode(e.target.value as "deterministic" | "data_informed")}
                className="rounded-lg border border-ocean-500/20 bg-abyss-900 px-2 py-1 text-xs text-ocean-100"
              >
                <option value="data_informed">Scientifically Informed (NOAA Baselines)</option>
                <option value="deterministic">Classic Synthetic Baseline</option>
              </select>
            }
          />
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
        <Card>
          <CardHeader title="Model Domain Applicability &amp; Uncertainty Safeguards (T06)" />
          <div className="grid gap-3 md:grid-cols-3 text-xs text-ocean-200/80 [&>*]:min-w-0">
            <div className="rounded-lg border border-ocean-500/15 bg-abyss-900/50 p-3 break-words">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">isolation-forest-coastal (v1.0.0-coastal)</span>
                <Badge label="SYNTHETIC BENCHMARK" variant="info" />
              </div>
              <p className="mt-1">Coastal estuarine domain (***REMOVED***-2.5..35 °C***REMOVED***, ***REMOVED***0..40 PSU***REMOVED***). Frozen test F1 ***REMOVED***0.7660***REMOVED***, FPR ***REMOVED***0.0048***REMOVED***; unlabelled NOAA observations remain unvalidated for real-world pollution accuracy.</p>
            </div>
            <div className="rounded-lg border border-ocean-500/15 bg-abyss-900/50 p-3 break-words">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">Domain Applicability Guard</span>
                <Badge label="MODEL_NOT_APPLICABLE" variant="warning" />
              </div>
              <p className="mt-1">Inputs outside deep-ocean and coastal domains return ***REMOVED***MODEL_NOT_APPLICABLE***REMOVED*** instead of fabricated normal scores or false pollution alerts.</p>
            </div>
            <div className="rounded-lg border border-ocean-500/15 bg-abyss-900/50 p-3 break-words">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">Species Uncertainty States</span>
                <Badge label="UNCERTAIN / UNSUPPORTED" variant="warning" />
              </div>
              <p className="mt-1">MobileNetV3-Small (***REMOVED***mol***REMOVED*** primary) &amp; Random Forest fallback surface ***REMOVED***IDENTIFIED***REMOVED***, ***REMOVED***UNCERTAIN***REMOVED***, ***REMOVED***UNSUPPORTED_INPUT***REMOVED***, and ***REMOVED***INVALID_INPUT***REMOVED*** states.</p>
            </div>
          </div>
        </Card>
      </div>
    </DashboardShell>
  );
}
