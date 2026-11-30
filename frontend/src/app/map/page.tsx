"use client";

import { useState, useEffect } from "react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { OceanMap } from "@/components/map/OceanMapLazy";
import { pollution, species, drones, sensors } from "@/data";
import { pollutionLabels, severityMarkerColor, severityRadius, severityBand } from "@/lib/constants";
import { formatNumber } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import { useActiveMissionSync } from "@/hooks/useActiveMissionSync";

type Layer = "pollution" | "species" | "drones" | "sensors" | "noaa" | "argo";
type EnvParam = "temperature" | "salinity" | "oxygen" | "ph" | "turbidity";

interface ScientificGeoStation {
  stationId: string;
  stationName: string;
  provider: string;
  datasetId: string;
  lat: number;
  lng: number;
  observedAt: string;
  acquisitionMode: string;
  measurements: Record<EnvParam, number | null>;
  units: Record<EnvParam, string>;
  qualityStatus: string;
  missingFeatures: string[];
  mlReady: boolean;
}

const PARAM_LABELS: Record<EnvParam, { label: string; unit: string }> = {
  temperature: { label: "Water Temperature", unit: "°C" },
  salinity: { label: "Salinity", unit: "PSU" },
  oxygen: { label: "Dissolved Oxygen", unit: "mg/L" },
  ph: { label: "pH", unit: "pH" },
  turbidity: { label: "Turbidity", unit: "FNU/NTU" },
};

const legend: Record<Layer, { color: string; label: string }[]> = {
  pollution: [
    { color: "#fb7185", label: "Critical" },
    { color: "#fb923c", label: "High" },
    { color: "#fbbf24", label: "Medium" },
    { color: "#34d399", label: "Low" },
  ],
  species: [{ color: "#22e6a3", label: "Tracked species" }],
  drones: [{ color: "#43d1ff", label: "Drone position" }],
  sensors: [{ color: "#a78bfa", label: "Virtual/IoT sensor" }],
  noaa: [{ color: "#38bdf8", label: "NOAA NERRS (Historical Observed)" }],
  argo: [{ color: "#facc15", label: "Argo Float (Historical Observed)" }],
};

export default function MapPage() {
  const [layers, setLayers] = useState<Record<Layer, boolean>>({
    pollution: true,
    species: true,
    drones: true,
    sensors: true,
    noaa: true,
    argo: true,
  });
  const [selectedParam, setSelectedParam] = useState<EnvParam>("temperature");
  const [sciStations, setSciStations] = useState<ScientificGeoStation[]>([]);

  useEffect(() => {
    fetch("/api/datasets/stations/geo")
      .then((r) => (r.ok ? r.json() : { stations: [] }))
      .then((d) => setSciStations(Array.isArray(d.stations) ? d.stations : []))
      .catch(() => setSciStations([]));
  }, []);
  // Live SSE drone telemetry — static dataset coordinates never move, so the
  // markers must read the streamed position when one is available.
  // Late joiners (tab opened mid-mission) hydrate from the persisted mission.
  useActiveMissionSync();
  const dronePositions = useAppStore((s) => s.dronePositions);
  const droneDispatch = useAppStore((s) => s.droneDispatch);

  // Maritime searoute: the dispatched mission's planned path (computed by the
  // backend via searoute-js) plus the actually traveled segment up to the
  // drone's latest live position. Nothing is drawn without a real dispatch.
  const liveDronePos =
    droneDispatch ? dronePositions[droneDispatch.droneId] : undefined;
  const missionRoutes =
    droneDispatch?.path && droneDispatch.path.length >= 2
      ? [
          {
            id: "mission-route-planned",
            path: droneDispatch.path,
            color: "#ff6b35",
          },
          ...(liveDronePos &&
          droneDispatch.originLat !== undefined &&
          droneDispatch.originLng !== undefined
            ? [
                {
                  id: "mission-route-traveled",
                  path: [
                    { lat: droneDispatch.originLat, lng: droneDispatch.originLng },
                    { lat: liveDronePos.lat, lng: liveDronePos.lng },
                  ],
                  color: "#43d1ff",
                },
              ]
            : []),
        ]
      : [];

  const points = [
    ...(layers.pollution
      ? pollution.map((p) => ({
          id: ***REMOVED***p-${p.id}***REMOVED***,
          coordinates: { lat: p.latitude, lng: p.longitude },
          color: severityMarkerColor(p.severity),
          radius: severityRadius(p.severity),
          label: p.name,
          popup: (
            <div>
              <p className="font-semibold">{p.name}</p>
              <p className="text-xs">{pollutionLabels[p.type]}</p>
            </div>
          ),
        }))
      : []),
    ...(layers.species
      ? species.map((s) => ({
          id: ***REMOVED***s-${s.id}***REMOVED***,
          coordinates: s.coordinates,
          color: "#22e6a3",
          radius: 7,
          label: s.name,
          popup: (
            <div>
              <p className="font-semibold">{s.name}</p>
              <p className="text-xs">{s.region}</p>
            </div>
          ),
        }))
      : []),
    ...(layers.drones
      ? drones
          .map((d) => ({ d, live: dronePositions[d.id] }))
          .filter(({ d, live }) => (live?.status ?? d.status) !== "offline")
          .map(({ d, live }) => {
            const dispatched = !!live && live.status === "active";
            return {
              id: ***REMOVED***d-${d.id}***REMOVED***,
              coordinates: live ? { lat: live.lat, lng: live.lng } : d.position,
              color: dispatched ? "#ff6b35" : "#43d1ff",
              radius: dispatched ? 14 : 6,
              label: dispatched ? ***REMOVED***🚁 ${d.name} — DISPATCHED***REMOVED*** : d.name,
              popup: (
                <div>
                  <p className="font-semibold">{d.name}</p>
                  <p className="text-xs">Depth {d.depth}m · Battery {live?.battery ?? d.battery}%</p>
                  {dispatched && <p className="text-xs text-orange-400 font-bold mt-1">🚁 En Route to Anomaly</p>}
                </div>
              ),
            };
          })
      : []),
    ...(layers.sensors
      ? sensors.map((s) => ({
          id: ***REMOVED***se-${s.id}***REMOVED***,
          coordinates: s.coordinates,
          color: "#a78bfa",
          radius: 5,
          label: s.name,
          popup: (
            <div>
              <p className="font-semibold">{s.name}</p>
              <p className="text-xs">
                {s.lastReading.temp ?? s.lastReading.salinity ?? s.lastReading.ph ?? s.lastReading.oxygen ?? s.lastReading.turbidity ?? "—"} · {s.status}
              </p>
            </div>
          ),
        }))
      : []),
    // Scientific observation stations (NOAA NERRS & Argo — Historical Observed, point-based)
    ...sciStations
      .filter((st) => (st.provider?.includes("argo") ? layers.argo : layers.noaa))
      .map((st) => {
        const isArgo = st.provider?.includes("argo");
        const val = st.measurements?.[selectedParam];
        const unit = PARAM_LABELS[selectedParam].unit;
        return {
          id: ***REMOVED***sci-${st.stationId}***REMOVED***,
          coordinates: { lat: st.lat, lng: st.lng },
          color: isArgo ? "#facc15" : "#38bdf8",
          radius: 8,
          label: ***REMOVED***${st.stationId} (${PARAM_LABELS[selectedParam].label}: ${val ?? "N/A"} ${val !== null && val !== undefined ? unit : ""})***REMOVED***,
          popup: (
            <div className="space-y-1 text-xs">
              <p className="font-semibold">{st.stationName}</p>
              <p>Provider: {st.provider} · {st.acquisitionMode}</p>
              <p>Observed: {st.observedAt}</p>
              <p>{PARAM_LABELS[selectedParam].label}: {val !== null && val !== undefined ? ***REMOVED***${val} ${unit}***REMOVED*** : "N/A (missing)"}</p>
              <p>Quality: {st.qualityStatus} · ML-ready: {st.mlReady ? "Yes" : "No"}</p>
              {st.missingFeatures?.length > 0 && <p>Missing: {st.missingFeatures.join(", ")}</p>}
            </div>
          ),
        };
      }),
    // Anomaly target beacon while a dispatch is active.
    ...(layers.drones && droneDispatch?.targetLat && droneDispatch?.targetLng
      ? [
          {
            id: "anomaly-target",
            coordinates: { lat: droneDispatch.targetLat, lng: droneDispatch.targetLng },
            color: "#ef4444",
            radius: 16,
            label: ***REMOVED***🚨 Anomaly: ${droneDispatch.location}***REMOVED***,
          },
        ]
      : []),
  ];

  return (
    <DashboardShell title="Interactive Ocean Map" subtitle="Pollution, species, drones & sensors">
      <div className="grid gap-4 lg:grid-cols-4">
        <div className="lg:col-span-3 min-w-0 space-y-4">
          <Card className="p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-ocean-200/80">
                Point-based scientific layer ({PARAM_LABELS[selectedParam].label} in {PARAM_LABELS[selectedParam].unit} · Historical Observed, never interpolated)
              </span>
              <select
                aria-label="Environmental parameter"
                value={selectedParam}
                onChange={(e) => setSelectedParam(e.target.value as EnvParam)}
                className="rounded-lg border border-ocean-500/20 bg-abyss-900 px-2.5 py-1 text-xs text-ocean-100"
              >
                {(Object.keys(PARAM_LABELS) as EnvParam[]).map((p) => (
                  <option key={p} value={p}>{PARAM_LABELS[p].label} ({PARAM_LABELS[p].unit})</option>
                ))}
              </select>
            </div>
            <OceanMap
          points={points}
          routes={missionRoutes}
          fitRoute={droneDispatch?.path}
          height="560px"
        />
          </Card>
          <Card>
            <CardHeader title="Scientific Observation Stations (Accessible Table Alternative)" />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-ocean-200/80">
                <thead>
                  <tr className="border-b border-ocean-500/15 text-ocean-100">
                    <th className="py-2 pr-3">Station</th>
                    <th className="py-2 pr-3">Provider / Mode</th>
                    <th className="py-2 pr-3">Coordinates</th>
                    <th className="py-2 pr-3">{PARAM_LABELS[selectedParam].label}</th>
                    <th className="py-2 pr-3">Observed At</th>
                    <th className="py-2 pr-3">ML Eligible</th>
                  </tr>
                </thead>
                <tbody>
                  {sciStations.map((st) => {
                    const val = st.measurements?.[selectedParam];
                    return (
                      <tr key={st.stationId} className="border-b border-ocean-500/10">
                        <td className="py-2 pr-3 font-medium text-white">{st.stationName}</td>
                        <td className="py-2 pr-3">{st.provider} · {st.acquisitionMode}</td>
                        <td className="py-2 pr-3">{st.lat.toFixed(3)}, {st.lng.toFixed(3)}</td>
                        <td className="py-2 pr-3">{val !== null && val !== undefined ? ***REMOVED***${val} ${PARAM_LABELS[selectedParam].unit}***REMOVED*** : "N/A"}</td>
                        <td className="py-2 pr-3">{st.observedAt}</td>
                        <td className="py-2 pr-3">{st.mlReady ? "Yes" : ***REMOVED***No (${st.missingFeatures.join(", ")})***REMOVED***}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        <div className="space-y-4">
          <Card>
            <CardHeader title="Map Layers" />
            <div className="space-y-2">
              {(Object.keys(layers) as Layer[]).map((l) => (
                <button
                  key={l}
                  onClick={() => setLayers((s) => ({ ...s, [l]: !s[l] }))}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-sm capitalize transition-colors",
                    layers[l]
                      ? "border-ocean-400/40 bg-ocean-500/10 text-ocean-100"
                      : "border-ocean-500/10 text-ocean-200/70"
                  )}
                >
                  <span>{l}</span>
                  <span
                    className={cn(
                      "h-2.5 w-2.5 rounded-full",
                      layers[l] ? "bg-biolum-400" : "bg-abyss-700"
                    )}
                  />
                </button>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader title="Legend" />
            {(
              Object.keys(legend) as Layer[]
            ).map((l) =>
              layers[l] ? (
                <div key={l} className="mb-3">
                  <p className="mb-1 text-xs uppercase tracking-wide text-ocean-200/70">
                    {l}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {legend[l].map((item) => (
                      <span
                        key={item.label}
                        className="flex items-center gap-1.5 text-xs text-ocean-200/70"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.label}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null
            )}
          </Card>
          <Card>
            <CardHeader title="Top Hotspots" />
            <div className="space-y-2">
              {pollution
                .slice()
                .sort((a, b) => b.concentration - a.concentration)
                .slice(0, 4)
                .map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-ocean-200/70">{p.name}</span>
                    <span className={cn(severityBand(p.severity).color, "font-semibold")}>
                      {p.concentration}
                    </span>
                  </div>
                ))}
            </div>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
