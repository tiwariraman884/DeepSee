/**
 * S03-02 — Data Adapter Registry & Standard Source Adapters
 */
import crypto from "crypto";
import { DataAdapter, AdapterDescriptor, NormalizedAdapterRecord } from "./types";
import { ArgoErddapAdapter } from "./argoAdapter";
import { NoaaNerrsAdapter } from "./noaaNerrsAdapter";
import { normalizeProvenance } from "../provenance";
import { validateAndNormalizeTelemetry } from "../dataQuality/validator";

export interface TelemetryPayloadInput {
  sensorId: string;
  sensorName?: string;
  readingId?: string;
  deviceId?: string;
  timestamp?: string;
  lat?: number | null;
  lng?: number | null;
  depthM?: number | null;
  temperature?: number | null;
  ph?: number | null;
  salinity?: number | null;
  oxygen?: number | null;
  turbidity?: number | null;
  scenarioId?: string;
}

function makeStandardAdapter(cfg: {
  descriptor: AdapterDescriptor;
  legacySource: string;
}): DataAdapter<TelemetryPayloadInput> {
  return {
    descriptor: cfg.descriptor,
    parseAndNormalize(raw, ctx = {}): NormalizedAdapterRecord {
      const observedAt = raw.timestamp ?? new Date().toISOString();
      const validation = validateAndNormalizeTelemetry({
        sensorId: raw.sensorId,
        observedAt,
        lat: raw.lat ?? null,
        lng: raw.lng ?? null,
        depthM: raw.depthM ?? null,
        temperature: raw.temperature ?? null,
        ph: raw.ph ?? null,
        salinity: raw.salinity ?? null,
        oxygen: raw.oxygen ?? null,
        turbidity: raw.turbidity ?? null,
      });

      const readingId = raw.readingId ?? ***REMOVED***${cfg.descriptor.id}-${crypto.randomUUID()}***REMOVED***;
      const provenance = normalizeProvenance({
        sensorId: raw.sensorId,
        source: cfg.legacySource,
        sourceOrigin: cfg.descriptor.sourceOrigin,
        acquisitionMode: ctx.acquisitionMode ?? cfg.descriptor.defaultAcquisitionMode,
        sourceProvider: cfg.descriptor.id,
        datasetId: ctx.datasetId ?? null,
        datasetVersion: ctx.datasetVersion ?? null,
        scenarioId: ctx.scenarioId ?? raw.scenarioId ?? null,
        replaySessionId: ctx.replaySessionId ?? null,
        deviceId: raw.deviceId ?? null,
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
          validationWarnings: validation.warnings,
          plausibilityChecks: validation.plausibilityChecks,
        },
      });

      const payloadHash = crypto
        .createHash("sha256")
        .update(JSON.stringify(validation.normalized))
        .digest("hex");

      return {
        sensorId: raw.sensorId,
        sensorName: raw.sensorName ?? raw.sensorId,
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
    },
  };
}

export const demoAdapter = makeStandardAdapter({
  legacySource: "manual",
  descriptor: {
    id: "demo_fixture",
    name: "Demo & Manual Telemetry Adapter",
    sourceOrigin: "DEMO",
    defaultAcquisitionMode: "MANUAL_DEMO",
    trustLevel: "UNTRUSTED_DEMO",
    canTriggerPhysicalActuators: false,
    supportedVariables: ["temperature", "ph", "salinity", "oxygen", "turbidity"],
    inputSchema: "JSON TelemetryPayloadInput",
    outputSchema: "NormalizedAdapterRecord (SI_MARINE)",
    units: { temperature: "degC", ph: "pH", salinity: "PSU", oxygen: "mg/L", turbidity: "NTU" },
    timestampSemantics: "observedAt = submission timestamp",
    missingValueHandling: "Missing channels remain null; mlReady=false when any of 5 features missing",
    qualityIndicators: "Plausibility bounds ***REMOVED*** missingFeatures",
    stableRecordIdentity: "readingId or generated UUID",
    errorBehavior: "validation.valid=false with explicit error list",
  },
});

export const syntheticAdapter = makeStandardAdapter({
  legacySource: "simulated",
  descriptor: {
    id: "deepsea_sim_v2",
    name: "Virtual Sensor Network Simulator v2",
    sourceOrigin: "SYNTHETIC",
    defaultAcquisitionMode: "VIRTUAL_SIMULATION",
    trustLevel: "SYNTHETIC_TEST",
    canTriggerPhysicalActuators: false,
    supportedVariables: ["temperature", "ph", "salinity", "oxygen", "turbidity"],
    inputSchema: "Signed Protocol v2 JSON",
    outputSchema: "NormalizedAdapterRecord (SI_MARINE)",
    units: { temperature: "degC", ph: "pH", salinity: "PSU", oxygen: "mg/L", turbidity: "NTU" },
    timestampSemantics: "observedAt = simulated tick timestamp; ingestedAt = server receipt",
    missingValueHandling: "Missing channels remain null (e.g. missing_measurements scenario)",
    qualityIndicators: "Plausibility bounds ***REMOVED*** scenarioId ***REMOVED*** missingFeatures",
    stableRecordIdentity: "Stable readingId across retries",
    errorBehavior: "Rejects invalid coordinates/timestamps or all-null measurements",
  },
});

export const physicalDeviceAdapter = makeStandardAdapter({
  legacySource: "hardware",
  descriptor: {
    id: "physical_esp32_v2",
    name: "Physical Hardware Device Gateway v2",
    sourceOrigin: "PHYSICAL",
    defaultAcquisitionMode: "LIVE_DEVICE",
    trustLevel: "AUTHENTICATED_DEVICE",
    canTriggerPhysicalActuators: false,
    supportedVariables: ["temperature", "ph", "salinity", "oxygen", "turbidity"],
    inputSchema: "HMAC-SHA256 Protocol v2 JSON",
    outputSchema: "NormalizedAdapterRecord (SI_MARINE)",
    units: { temperature: "degC", ph: "pH", salinity: "PSU", oxygen: "mg/L", turbidity: "NTU" },
    timestampSemantics: "observedAt = device UTC timestamp",
    missingValueHandling: "Partial sensors (e.g. temp-only DS18B20) remain null on missing channels",
    qualityIndicators: "Plausibility bounds ***REMOVED*** missingFeatures",
    stableRecordIdentity: "(deviceId, readingId)",
    errorBehavior: "400 on invalid schema, 403 on auth/scope failure, 409 on conflict",
  },
});

export const argoAdapter = new ArgoErddapAdapter();
export const noaaNerrsAdapter = new NoaaNerrsAdapter();

export const ADAPTER_REGISTRY = {
  demo_fixture: demoAdapter,
  deepsea_sim_v2: syntheticAdapter,
  argo_erddap: argoAdapter,
  noaa_nerrs_swmp: noaaNerrsAdapter,
  physical_esp32_v2: physicalDeviceAdapter,
} as const;

export function listAdapterDescriptors(): AdapterDescriptor[] {
  return Object.values(ADAPTER_REGISTRY).map((a) => a.descriptor);
}
