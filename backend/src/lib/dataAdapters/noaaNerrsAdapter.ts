/**
 * T05 — NOAA NERRS SWMP (Centralized Data Management Office) Adapter
 *
 * Source: https://www.nerrsdata.org/ (doi:10.25921/vw8a-8031)
 * License: NOAA / US Federal Public Domain Environmental Data (attribution required).
 * Attribution: "NOAA National Estuarine Research Reserve System (NERRS)
 *   System-Wide Monitoring Program (CDMO, https://www.nerrsdata.org)."
 *
 * Variables: StationCode, DateTimeStamp (MM/DD/YYYY HH:MM local standard time),
 *   Temp (degC), Sal (PSU), DO_mgl (mg/L), pH (standard units), Turb (FNU/NTU), Depth (m).
 * QAQC flags: 0=passed automated QAQC, 1=suspect (retained with warning),
 *   4=historical, 5=corrected; -1..-5 rejected/missing -> null (no fabrication).
 */
import crypto from "crypto";
import { DataAdapter, AdapterDescriptor, NormalizedAdapterRecord } from "./types";
import { normalizeProvenance } from "../provenance";
import { validateAndNormalizeTelemetry } from "../dataQuality/validator";

export interface NoaaStationMeta {
  stationCode: string;
  stationName: string;
  reserveName: string;
  lat: number;
  lng: number;
  gmtOffsetHours: number;
}

export const NOAA_STATION_CATALOG: Record<string, NoaaStationMeta> = {
  apaebwq: {
    stationCode: "apaebwq",
    stationName: "East Bay Bottom",
    reserveName: "Apalachicola Bay NERR, FL",
    lat: 29.7858,
    lng: -84.8752,
    gmtOffsetHours: -5,
  },
  elksmwq: {
    stationCode: "elksmwq",
    stationName: "South Marsh",
    reserveName: "Elkhorn Slough NERR, CA",
    lat: 36.8179,
    lng: -121.7394,
    gmtOffsetHours: -8,
  },
  pdbbywq: {
    stationCode: "pdbbywq",
    stationName: "Bayview Channel",
    reserveName: "Padilla Bay NERR, WA",
    lat: 48.496139,
    lng: -122.502114,
    gmtOffsetHours: -8,
  },
};

export const NOAA_NERRS_METADATA = {
  provider: "noaa_nerrs_swmp",
  datasetId: "NERRS-SWMP-2025-10",
  sourceUrl: "https://www.nerrsdata.org/",
  license: "NOAA / US Federal Public Domain Environmental Data",
  attribution:
    "NOAA National Estuarine Research Reserve System (NERRS) System-Wide Monitoring Program (CDMO, https://www.nerrsdata.org, doi:10.25921/vw8a-8031).",
};

export interface NoaaNerrsCsvRow {
  StationCode: string;
  DateTimeStamp: string;
  Temp?: string | number | null;
  F_Temp?: string | number | null;
  Sal?: string | number | null;
  F_Sal?: string | number | null;
  DO_mgl?: string | number | null;
  F_DO_mgl?: string | number | null;
  pH?: string | number | null;
  F_pH?: string | number | null;
  Turb?: string | number | null;
  F_Turb?: string | number | null;
  Depth?: string | number | null;
  F_Depth?: string | number | null;
  QAQC_Status?: string | null;
}

const ACCEPTABLE_NERRS_FLAGS = new Set(["0", "1", "4", "5"]);

export function isAcceptableNerrsQc(flag?: string | number | null): boolean {
  if (flag === null || flag === undefined || String(flag).trim() === "") return true;
  return ACCEPTABLE_NERRS_FLAGS.has(String(flag).trim());
}

function parseNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s || s.toLowerCase() === "nan" || s.toLowerCase() === "null") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Convert NERRS "MM/DD/YYYY HH:MM" in station local standard time to UTC ISO-8601. */
export function parseNerrsTimestampToUtcIso(rawTs: string, gmtOffsetHours: number): string {
  const trimmed = String(rawTs ?? "").trim();
  // Already ISO-8601
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : trimmed;
  }
  const m = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})\s***REMOVED***(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return trimmed;
  const [, mm, dd, yyyy, hh, min, sec] = m;
  const localMs = Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh), Number(min), Number(sec ?? "0"));
  const utcMs = localMs - gmtOffsetHours * 3600_000;
  return new Date(utcMs).toISOString();
}

export class NoaaNerrsAdapter implements DataAdapter<NoaaNerrsCsvRow> {
  readonly descriptor: AdapterDescriptor = {
    id: "noaa_nerrs_swmp",
    name: "NOAA NERRS SWMP (CDMO)",
    sourceOrigin: "OBSERVED",
    defaultAcquisitionMode: "SCIENTIFIC_IMPORT",
    trustLevel: "SCIENTIFIC_PUBLIC",
    canTriggerPhysicalActuators: false,
    supportedVariables: ["temperature", "salinity", "oxygen", "ph", "turbidity", "depthM", "lat", "lng"],
    inputSchema: "NERRS SWMP CSV (StationCode,DateTimeStamp,Temp,F_Temp,Sal,F_Sal,DO_mgl,F_DO_mgl,pH,F_pH,Turb,F_Turb,Depth,F_Depth,QAQC_Status)",
    outputSchema: "NormalizedAdapterRecord (SI_MARINE)",
    units: {
      temperature: "degree_Celsius",
      salinity: "PSU",
      oxygen: "mg/L",
      ph: "standard_units",
      turbidity: "FNU/NTU (SWMP sensor-equivalent)",
      depth: "m",
    },
    timestampSemantics: "observedAt = UTC converted from station local standard time; originalTimestamp retained in qualityFlags",
    missingValueHandling: "Empty, NaN, or rejected QAQC (-1..-5) channels remain null (mlReady=false if any of 5 features missing)",
    qualityIndicators: "NERRS F_* QAQC flags (accept 0,1,4,5; reject negative flags to null; flag 1 retained with suspect warning)",
    stableRecordIdentity: "noaa:<StationCode>:<utc_iso>",
    errorBehavior: "Reject rows missing StationCode, valid timestamp, or all environmental measurements",
  };

  parseAndNormalize(
    raw: NoaaNerrsCsvRow,
    ctx: {
      datasetId?: string;
      datasetVersion?: string;
      scenarioId?: string;
      replaySessionId?: string;
      acquisitionMode?: "SCIENTIFIC_IMPORT" | "HISTORICAL_REPLAY";
      replayedAt?: string | null;
      ingestedAt?: string;
      stationMeta?: NoaaStationMeta;
    } = {}
  ): NormalizedAdapterRecord {
    const code = String(raw.StationCode ?? "").trim().toLowerCase();
    const meta = ctx.stationMeta ?? NOAA_STATION_CATALOG[code];
    const sensorId = ***REMOVED***noaa_${code || "unknown"}***REMOVED***;
    const sensorName = meta ? ***REMOVED***${meta.stationName} (${meta.reserveName})***REMOVED*** : ***REMOVED***NOAA NERRS ${code}***REMOVED***;
    const gmtOffset = meta?.gmtOffsetHours ?? 0;

    const observedAtUtc = parseNerrsTimestampToUtcIso(raw.DateTimeStamp, gmtOffset);
    const providerFlags: Record<string, string> = {
      originalTimestamp: String(raw.DateTimeStamp ?? "").trim(),
      timezoneOffsetHours: String(gmtOffset),
      turbidityUnitNote: "FNU/NTU (SWMP sensor-equivalent)",
      salinityScale: "PSU",
    };
    if (raw.QAQC_Status) providerFlags.qaqcStatus = String(raw.QAQC_Status).trim();

    const applyQc = (val: number | null, flag: string | number | null | undefined, key: string): number | null => {
      if (flag !== null && flag !== undefined && String(flag).trim() !== "") {
        providerFlags[key] = String(flag).trim();
        if (!isAcceptableNerrsQc(flag)) return null;
      }
      return val;
    };

    const temp = applyQc(parseNum(raw.Temp), raw.F_Temp, "F_Temp");
    const sal = applyQc(parseNum(raw.Sal), raw.F_Sal, "F_Sal");
    const doMgl = applyQc(parseNum(raw.DO_mgl), raw.F_DO_mgl, "F_DO_mgl");
    const ph = applyQc(parseNum(raw.pH), raw.F_pH, "F_pH");
    const turb = applyQc(parseNum(raw.Turb), raw.F_Turb, "F_Turb");
    const depth = applyQc(parseNum(raw.Depth), raw.F_Depth, "F_Depth");

    const validation = validateAndNormalizeTelemetry({
      sensorId,
      observedAt: observedAtUtc,
      lat: meta?.lat ?? null,
      lng: meta?.lng ?? null,
      depthM: depth,
      depthUnit: "m",
      temperature: temp,
      temperatureUnit: "degC",
      ph,
      salinity: sal,
      oxygen: doMgl,
      oxygenUnit: "mg/L",
      turbidity: turb,
      providerFlags,
    });

    if (
      providerFlags.F_Temp === "1" ||
      providerFlags.F_Sal === "1" ||
      providerFlags.F_DO_mgl === "1" ||
      providerFlags.F_pH === "1" ||
      providerFlags.F_Turb === "1"
    ) {
      validation.warnings.push("NOAA QAQC flag=1 (suspect/anomalous) retained for scientific analysis");
    }

    const readingId = ***REMOVED***noaa:${code}:${validation.normalized.observedAt}***REMOVED***;
    const mode = ctx.acquisitionMode ?? "SCIENTIFIC_IMPORT";
    const provenance = normalizeProvenance({
      sensorId,
      source: mode === "HISTORICAL_REPLAY" ? "historical_dataset" : "observed_api",
      sourceOrigin: "OBSERVED",
      acquisitionMode: mode,
      sourceProvider: NOAA_NERRS_METADATA.provider,
      datasetId: ctx.datasetId ?? NOAA_NERRS_METADATA.datasetId,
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
        temperature: validation.normalized.temperature,
        ph: validation.normalized.ph,
        salinity: validation.normalized.salinity,
        oxygen: validation.normalized.oxygen,
        turbidity: validation.normalized.turbidity,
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
      ph: validation.normalized.ph,
      salinity: validation.normalized.salinity,
      oxygen: validation.normalized.oxygen,
      turbidity: validation.normalized.turbidity,
    };
  }
}

export function parseNoaaNerrsCsvText(csvText: string): NoaaNerrsCsvRow[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  const rows: NoaaNerrsCsvRow[] = [];
  for (let i = 1; i < lines.length; i***REMOVED******REMOVED***) {
    const cols = lines[i].split(",");
    if (cols.length < 2) continue;
    const obj: Record<string, string> = {};
    for (let j = 0; j < headers.length; j***REMOVED******REMOVED***) {
      obj[headers[j]] = cols[j]?.trim() ?? "";
    }
    rows.push(obj as unknown as NoaaNerrsCsvRow);
  }
  return rows;
}
