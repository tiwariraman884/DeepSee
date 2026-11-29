"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, RefreshCw, RotateCcw, KeyRound, Ban } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default function AdminOperationsPage() {
  const [outbox, setOutbox] = useState<any | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [mlRegistry, setMlRegistry] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAdmin = useCallback(async () => {
    setError(null);
    try {
      const [oRes, aRes, dRes, mRes] = await Promise.all([
        fetch("/api/system/outbox"),
        fetch("/api/system/audit-logs"),
        fetch("/api/system/devices"),
        fetch("/api/system/ml-registry"),
      ]);
      if (oRes.status === 403 || aRes.status === 403) {
        setError("Administrator role required for Outbox, Audit Logs, and Device Lifecycle controls.");
      }
      if (oRes.ok) setOutbox(await oRes.json());
      if (aRes.ok) setAuditLogs((await aRes.json()).events ?? []);
      if (dRes.ok) setDevices((await dRes.json()).devices ?? []);
      if (mRes.ok) setMlRegistry(await mRes.json());
    } catch (e: any) {
      setError(e?.message || "Failed to load system administration data");
    }
  }, []);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  async function redriveJob(id: string) {
    if (!window.confirm(***REMOVED***Redrive dead-letter outbox job ${id}?***REMOVED***)) return;
    const res = await fetch(***REMOVED***/api/system/outbox/${encodeURIComponent(id)}/redrive***REMOVED***, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setNotice(res.ok ? ***REMOVED***Outbox job ${id} redriven***REMOVED*** : data.error || ***REMOVED***Redrive failed (${res.status})***REMOVED***);
    void loadAdmin();
  }

  async function deviceAction(id: string, action: "revoke" | "rotate") {
    if (!window.confirm(***REMOVED***Confirm ${action} credential for device ${id}?***REMOVED***)) return;
    const res = await fetch(***REMOVED***/api/system/devices/${encodeURIComponent(id)}/${action}***REMOVED***, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setNotice(res.ok ? ***REMOVED***Device ${id} ${action}d (key version ${data.keyVersion ?? "updated"})***REMOVED*** : data.error || ***REMOVED***${action} failed (${res.status})***REMOVED***);
    void loadAdmin();
  }

  return (
    <DashboardShell title="System Operations & Administration">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <p className="text-sm text-ocean-200/75 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> Outbox queue, device credential lifecycle, ML registry verification, and durable audit logs.
          </p>
          <button onClick={() => void loadAdmin()} className="inline-flex items-center gap-2 rounded-lg border border-ocean-500/20 px-3 py-1.5 text-xs text-ocean-100 hover:bg-ocean-500/10">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {notice && <div role="status" className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-2 text-xs text-sky-200">{notice}</div>}
        {error && <div role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">{error}</div>}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Transactional Outbox Queue" />
            {!outbox ? (
              <p className="text-xs text-ocean-200/60">Outbox metrics unavailable (admin access required).</p>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-4 gap-2">
                  <div className="rounded bg-abyss-900/60 p-2.5"><p className="text-ocean-200/60">Pending</p><p className="text-base font-bold text-white tabular-nums">{outbox.counts?.pending ?? 0}</p></div>
                  <div className="rounded bg-abyss-900/60 p-2.5"><p className="text-ocean-200/60">Processing</p><p className="text-base font-bold text-sky-300 tabular-nums">{outbox.counts?.processing ?? 0}</p></div>
                  <div className="rounded bg-abyss-900/60 p-2.5"><p className="text-ocean-200/60">Done</p><p className="text-base font-bold text-emerald-300 tabular-nums">{outbox.counts?.done ?? 0}</p></div>
                  <div className="rounded bg-abyss-900/60 p-2.5"><p className="text-ocean-200/60">Dead-Letter</p><p className="text-base font-bold text-rose-300 tabular-nums">{outbox.counts?.dead ?? outbox.counts?.failed ?? 0}</p></div>
                </div>
                {(outbox.deadLetter ?? []).length > 0 && (
                  <div className="space-y-2 pt-2">
                    <p className="font-semibold text-rose-200">Dead-Letter Jobs</p>
                    {outbox.deadLetter.map((job: any) => (
                      <div key={job.id} className="flex items-center justify-between rounded border border-rose-500/20 bg-rose-500/5 p-2">
                        <span>#{job.id} · {job.topic} ({job.attempts} attempts)</span>
                        <button onClick={() => void redriveJob(String(job.id))} className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-1 text-rose-100">
                          <RotateCcw className="h-3 w-3" /> Redrive
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Device Credential Lifecycle (Secrets Redacted)" />
            {devices.length === 0 ? (
              <p className="text-xs text-ocean-200/60">No managed device records visible.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {devices.map((d: any) => (
                  <div key={d.deviceId} className="flex flex-wrap items-center justify-between gap-2 rounded border border-ocean-500/15 bg-abyss-900/50 p-2.5">
                    <div>
                      <p className="font-semibold text-white">{d.deviceId} <Badge label={d.status} variant={d.status === "active" ? "success" : "danger"} /></p>
                      <p className="text-ocean-200/70">Sensor: {d.sensorId} · Key v{d.keyVersion}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button onClick={() => void deviceAction(d.deviceId, "rotate")} className="inline-flex items-center gap-1 rounded bg-ocean-500/20 px-2 py-1 text-ocean-100"><KeyRound className="h-3 w-3" /> Rotate</button>
                      <button onClick={() => void deviceAction(d.deviceId, "revoke")} className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-1 text-rose-200"><Ban className="h-3 w-3" /> Revoke</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card>
          <CardHeader title="ML Model Registry (SHA-256 Artifact Verification)" />
          {!mlRegistry ? (
            <p className="text-xs text-ocean-200/60">Loading ML registry...</p>
          ) : (
            <div className="space-y-2 text-xs">
              <p className="text-ocean-200/80">All Artifacts Verified: <strong className={mlRegistry.allVerified ? "text-emerald-300" : "text-rose-300"}>{String(mlRegistry.allVerified)}</strong></p>
              <div className="grid gap-2 md:grid-cols-2">
                {(mlRegistry.models ?? []).map((m: any) => (
                  <div key={m.modelId} className="rounded border border-ocean-500/15 bg-abyss-900/50 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{m.modelId}</span>
                      <Badge label={m.verified ? "SHA-256 OK" : m.status} variant={m.verified ? "success" : "warning"} />
                    </div>
                    <p className="mt-1 text-ocean-200/70">{m.algorithm} · v{m.version}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Durable Security Audit Logs" />
          {auditLogs.length === 0 ? (
            <p className="text-xs text-ocean-200/60">No audit events visible (admin access required).</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-ocean-500/15 text-ocean-200/60">
                  <tr>
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2 pr-3">Actor</th>
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">Target</th>
                    <th className="py-2">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ocean-500/10">
                  {auditLogs.slice(0, 25).map((ev: any) => (
                    <tr key={ev.id}>
                      <td className="py-2 pr-3 tabular-nums text-ocean-200/70">{ev.occurred_at}</td>
                      <td className="py-2 pr-3 text-white">{ev.actor_id ?? ev.actor_type}</td>
                      <td className="py-2 pr-3 text-ocean-100">{ev.action}</td>
                      <td className="py-2 pr-3 text-ocean-200/70">{ev.target_id ?? "-"}</td>
                      <td className="py-2"><Badge label={ev.outcome} variant={ev.outcome === "success" ? "success" : "danger"} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </DashboardShell>
  );
}
