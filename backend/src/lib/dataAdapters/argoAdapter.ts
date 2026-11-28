/**
 * S03-03 — Argo Global Data Assembly Center (IFREMER ERDDAP) Adapter
 *
 * Source: https://erddap.ifremer.fr/erddap/tabledap/ArgoFloats.csv
 * License: CC-BY 4.0 / Free public oceanographic access (no key/subscription).
 * Attribution: "These data were collected and made freely available by the
 *   International Argo Program and the national programs that contribute to it."
 *
 * Variables: platform_number, time (UTC), latitude, longitude, pres (dbar),
 *   temp (degC), psal (PSU), doxy (umol/kg), temp_qc, psal_qc, doxy_qc.
 * Missing channels: pH and turbidity are NOT present in core/BGC-O2 Argo
 *   subset and remain ***REMOVED***null***REMOVED*** (mlReady = false, missingFeatures = ['ph','turbidity']).
 */
import crypto from "crypto";
import { DataAdapter, AdapterDescriptor, NormalizedAdapterRecord } from "./types";
import { normalizeProvenance } from "../provenance";
import { validateAndNormalizeTelemetry, isAcceptableArgoQc } from "../dataQuality/validator";

export interface ArgoCsvRow {
  platform_number: string;
  time: string;
  latitude: string | number;
  longitude: string | number;
  pres: string | number;
  temp?: string | number | null;
  psal?: string | number | null;
  doxy?: string | number | null;
  temp_qc?: string | null;
  psal_qc?: string | null;
  doxy_qc?: string | null;
}

export const ARGO_DATASET_METADATA = {
  provider: "argo_gdac_ifremer",
  datasetId: "ArgoFloats",
  sourceUrl: "https://erddap.ifremer.fr/erddap/tabledap/ArgoFloats.csv",
  license: "CC-BY-4.0 / Argo Free Public Data Policy",
  attribution:
    "These data were collected and made freely available by the International Argo Program and the national programs that contribute to it.",
};

function parseNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s || s.toLowerCase() === "nan" || s.toLowerCase() === "null") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export class ArgoErddapAdapter implements DataAdapter<ArgoCsvRow> {
  readonly descriptor: AdapterDescriptor = {
    id: "argo_erddap",
    name: "Argo GDAC (IFREMER ERDDAP)",
    sourceOrigin: "OBSERVED",
    defaultAcquisitionMode: "SCIENTIFIC_IMPORT",
    trustLevel: "SCIENTIFIC_PUBLIC",
    canTriggerPhysicalActuators: false,
    supportedVariables: ["temperature", "salinity", "oxygen", "depthM", "lat", "lng"],
    inputSchema: "ERDDAP tabledap CSV (platform_number,time,latitude,longitude,pres,temp,psal,doxy,*_qc)",
    outputSchema: "NormalizedAdapterRecord (SI_MARINE)",
    units: {
      temperature: "degree_Celsius",
      salinity: "PSU",
      oxygen: "micromole/kg -> mg/L",
      depth: "decibar -> m",
    },
    timestampSemantics: "observedAt = Argo profile UTC time; replayedAt = null unless HISTORICAL_REPLAY",
    missingValueHandling: "NaN/empty/bad-QC values remain null; ph and turbidity remain null (no fabrication)",
    qualityIndicators: "Argo *_qc flags (accept 1,2,5,8; reject 3,4,9 to null with warning)",
    stableRecordIdentity: "argo:<platform_number>:<iso_time>:<pres_dbar>",
    errorBehavior: "Reject rows missing platform_number, valid UTC time, valid lat/lng, or all measurements",
  };

  parseAndNormalize(
    raw: ArgoCsvRow,
    ctx: {
      datasetId?: string;
      datasetVersion?: string;
      scenarioId?: string;
      replaySessionId?: string;
      acquisitionMode?: "SCIENTIFIC_IMPORT" | "HISTORICAL_REPLAY";
      replayedAt?: string | null;
      ingestedAt?: string;
    } = {}
  ): NormalizedAdapterRecord {
    const platform = String(raw.platform_number ?? "").trim();
    const sensorId = ***REMOVED***argo_${platform}***REMOVED***;
    const sensorName = ***REMOVED***Argo Float ${platform}***REMOVED***;
    const pres = parseNum(raw.pres);
    const lat = parseNum(raw.latitude);
    const lng = parseNum(raw.longitude);

    let temp = parseNum(raw.temp);
    let psal = parseNum(raw.psal);
    let doxy = parseNum(raw.doxy);

    const providerFlags: Record<string, string> = {};
    if (raw.temp_qc) {
      providerFlags.temp_qc = String(raw.temp_qc).trim();
      if (!isAcceptableArgoQc(raw.temp_qc)) temp = null;
    }
    if (raw.psal_qc) {
      providerFlags.psal_qc = String(raw.psal_qc).trim();
      if (!isAcceptableArgoQc(raw.psal_qc)) psal = null;
    }
    if (raw.doxy_qc) {
      providerFlags.doxy_qc = String(raw.doxy_qc).trim();
      if (!isAcceptableArgoQc(raw.doxy_qc)) doxy = null;
    }

    const validation = validateAndNormalizeTelemetry({
      sensorId,
      observedAt: String(raw.time ?? "").trim(),
      lat,
      lng,
      depthM: pres,
      depthUnit: "dbar",
      temperature: temp,
      temperatureUnit: "degC",
      ph: null,
      salinity: psal,
      oxygen: doxy,
      oxygenUnit: "umol/kg",
      turbidity: null,
      providerFlags,
    });

    const readingId = ***REMOVED***argo:${platform}:${validation.normalized.observedAt}:${pres ?? "surface"}***REMOVED***;
    const mode = ctx.acquisitionMode ?? "SCIENTIFIC_IMPORT";
    const provenance = normalizeProvenance({
      sensorId,
      source: mode === "HISTORICAL_REPLAY" ? "historical_dataset" : "observed_api",
      sourceOrigin: "OBSERVED",
      acquisitionMode: mode,
      sourceProvider: ARGO_DATASET_METADATA.provider,
      datasetId: ctx.datasetId ?? ARGO_DATASET_METADATA.datasetId,
      datasetVersion: ctx.datasetVersion ?? null,
      scenarioId: ctx.scenarioId ?? null,
      replaySessionId: ctx.replaySessionId ?? null,
      readingId,
      observedAt: validation.normalized.observedAt,
      replayedAt: ctx.replayedAt ?? null,
      ingestedAt: ctx.ingestedAt,
      lat: validation.normalized.lat,
      lng: validation.normalized.lng,
      depthM: validation.normalized.depthM,
      qualityFlags: {
        mlReady: validation.mlReady,
        missingFeatures: validation.missingFeatures,
        unitConversions: validation.unitConversions,
        providerFlags,
        validationWarnings: validation.warnings,
        plausibilityChecks: validation.plausibilityChecks,
      },
    });

    const payloadHash = crypto
      .createHash("sha256")
      .update(JSON.stringify({
        sensorId,
        observedAt: validation.normalized.observedAt,
        depthM: validation.normalized.depthM,
        temperature: validation.normalized.temperature,
        salinity: validation.normalized.salinity,
        oxygen: validation.normalized.oxygen,
      }))
      .digest("hex");

    return {
      sensorId,
      sensorName,
      readingId,
      payloadHash,
      provenance,
      validation,
      temperature: validation.normalized.temperature,
      ph: null,
      salinity: validation.normalized.salinity,
      oxygen: validation.normalized.oxygen,
      turbidity: null,
    };
  }
}

export function parseArgoCsvText(csvText: string): ArgoCsvRow[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 3) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  // Line 1 is ERDDAP units row; data starts at line 2
  const rows: ArgoCsvRow[] = [];
  for (let i = 2; i < lines.length; i***REMOVED******REMOVED***) {
    const cols = lines[i].split(",");
    if (cols.length < headers.length) continue;
    const obj: Record<string, string> = {};
    for (let j = 0; j < headers.length; j***REMOVED******REMOVED***) {
      obj[headers[j]] = cols[j]?.trim() ?? "";
    }
    rows.push(obj as unknown as ArgoCsvRow);
  }
  return rows;
}
