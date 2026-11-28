/**
 * S03-01 — Unified Data Source & Provenance Contract
 *
 * Orthogonally separates:
 *   - sourceOrigin:    DEMO | SYNTHETIC | OBSERVED | MODELLED | PHYSICAL
 *   - acquisitionMode: MANUAL_DEMO | VIRTUAL_SIMULATION | BENCH_TEST |
 *                      SCIENTIFIC_IMPORT | HISTORICAL_REPLAY | MODEL_INFERENCE |
 *                      LIVE_DEVICE | LEGACY_UNSPECIFIED
 *   - timestamps:      observedAt (physical/dataset time), replayedAt (replay time),
 *                      ingestedAt (server acceptance time)
 *
 * Backward-compatible with existing ***REMOVED***source***REMOVED*** strings ("manual", "simulated",
 * "hardware_test", "hardware") and never reclassifies DEMO/SYNTHETIC as PHYSICAL.
 */

export const SOURCE_ORIGINS = [
  "DEMO",
  "SYNTHETIC",
  "OBSERVED",
  "MODELLED",
  "PHYSICAL",
] as const;

export type SourceOrigin = (typeof SOURCE_ORIGINS)[number];

export const ACQUISITION_MODES = [
  "MANUAL_DEMO",
  "VIRTUAL_SIMULATION",
  "BENCH_TEST",
  "SCIENTIFIC_IMPORT",
  "HISTORICAL_REPLAY",
  "MODEL_INFERENCE",
  "LIVE_DEVICE",
  "LEGACY_UNSPECIFIED",
] as const;

export type AcquisitionMode = (typeof ACQUISITION_MODES)[number];

export type LegacySource =
  | "simulated"
  | "hardware"
  | "hardware_test"
  | "manual"
  | "observed_api"
  | "historical_dataset"
  | "model_derived";

export interface QualityFlags {
  mlReady: boolean;
  missingFeatures: string[];
  unitConversions?: string[];
  providerFlags?: Record<string, string>;
  validationWarnings?: string[];
  plausibilityChecks?: "passed" | "flagged";
}

export interface DataProvenance {
  schemaVersion: number;
  sourceOrigin: SourceOrigin;
  acquisitionMode: AcquisitionMode;
  legacySource: LegacySource;
  sourceProvider: string | null;
  datasetId: string | null;
  datasetVersion: string | null;
  scenarioId: string | null;
  replaySessionId: string | null;
  deviceId: string | null;
  sensorId: string;
  readingId: string | null;
  observedAt: string;
  replayedAt: string | null;
  ingestedAt: string;
  lat: number | null;
  lng: number | null;
  depthM: number | null;
  unitSystem: "SI_MARINE";
  qualityFlags: QualityFlags;
}

export interface ProvenanceInput {
  sensorId: string;
  source?: string | null;
  sourceOrigin?: SourceOrigin | null;
  acquisitionMode?: AcquisitionMode | null;
  sourceProvider?: string | null;
  datasetId?: string | null;
  datasetVersion?: string | null;
  scenarioId?: string | null;
  replaySessionId?: string | null;
  deviceId?: string | null;
  readingId?: string | null;
  observedAt?: string | null;
  replayedAt?: string | null;
  ingestedAt?: string | null;
  lat?: number | null;
  lng?: number | null;
  depthM?: number | null;
  qualityFlags?: Partial<QualityFlags> | null;
  schemaVersion?: number;
}

export function mapLegacySource(legacy?: string | null): {
  sourceOrigin: SourceOrigin;
  acquisitionMode: AcquisitionMode;
  legacySource: LegacySource;
} {
  switch (legacy) {
    case "hardware":
      return { sourceOrigin: "PHYSICAL", acquisitionMode: "LIVE_DEVICE", legacySource: "hardware" };
    case "hardware_test":
      return { sourceOrigin: "SYNTHETIC", acquisitionMode: "BENCH_TEST", legacySource: "hardware_test" };
    case "simulated":
      return { sourceOrigin: "SYNTHETIC", acquisitionMode: "VIRTUAL_SIMULATION", legacySource: "simulated" };
    case "observed_api":
      return { sourceOrigin: "OBSERVED", acquisitionMode: "SCIENTIFIC_IMPORT", legacySource: "observed_api" };
    case "historical":
    case "historical_dataset":
      return { sourceOrigin: "OBSERVED", acquisitionMode: "HISTORICAL_REPLAY", legacySource: "historical_dataset" };
    case "model_derived":
      return { sourceOrigin: "MODELLED", acquisitionMode: "MODEL_INFERENCE", legacySource: "model_derived" };
    case "manual":
    default:
      return { sourceOrigin: "DEMO", acquisitionMode: "MANUAL_DEMO", legacySource: "manual" };
  }
}

export function normalizeProvenance(input: ProvenanceInput): DataProvenance {
  const mapped = mapLegacySource(input.source);
  const nowIso = new Date().toISOString();
  const ingestedAt = input.ingestedAt ?? nowIso;
  const observedAt = input.observedAt ?? ingestedAt;

  // Never allow demo/synthetic/replay data to be classified as PHYSICAL
  let sourceOrigin = input.sourceOrigin ?? mapped.sourceOrigin;
  const acquisitionMode = input.acquisitionMode ?? mapped.acquisitionMode;
  if (
    sourceOrigin === "PHYSICAL" &&
    (acquisitionMode === "MANUAL_DEMO" ||
      acquisitionMode === "VIRTUAL_SIMULATION" ||
      acquisitionMode === "BENCH_TEST" ||
      acquisitionMode === "HISTORICAL_REPLAY" ||
      acquisitionMode === "SCIENTIFIC_IMPORT")
  ) {
    sourceOrigin = acquisitionMode === "HISTORICAL_REPLAY" || acquisitionMode === "SCIENTIFIC_IMPORT"
      ? "OBSERVED"
      : "SYNTHETIC";
  }

  return {
    schemaVersion: input.schemaVersion ?? 2,
    sourceOrigin,
    acquisitionMode,
    legacySource: mapped.legacySource,
    sourceProvider: input.sourceProvider ?? null,
    datasetId: input.datasetId ?? null,
    datasetVersion: input.datasetVersion ?? null,
    scenarioId: input.scenarioId ?? null,
    replaySessionId: input.replaySessionId ?? null,
    deviceId: input.deviceId ?? null,
    sensorId: input.sensorId,
    readingId: input.readingId ?? null,
    observedAt,
    replayedAt: input.replayedAt ?? null,
    ingestedAt,
    lat: typeof input.lat === "number" && Number.isFinite(input.lat) ? input.lat : null,
    lng: typeof input.lng === "number" && Number.isFinite(input.lng) ? input.lng : null,
    depthM: typeof input.depthM === "number" && Number.isFinite(input.depthM) ? input.depthM : null,
    unitSystem: "SI_MARINE",
    qualityFlags: {
      mlReady: Boolean(input.qualityFlags?.mlReady),
      missingFeatures: Array.isArray(input.qualityFlags?.missingFeatures)
        ? input.qualityFlags!.missingFeatures
        : [],
      ...(input.qualityFlags?.unitConversions?.length
        ? { unitConversions: input.qualityFlags.unitConversions }
        : {}),
      ...(input.qualityFlags?.providerFlags
        ? { providerFlags: input.qualityFlags.providerFlags }
        : {}),
      ...(input.qualityFlags?.validationWarnings?.length
        ? { validationWarnings: input.qualityFlags.validationWarnings }
        : {}),
      plausibilityChecks: input.qualityFlags?.plausibilityChecks ?? "passed",
    },
  };
}

export function isSimulatedOrDemoOrigin(origin?: string | null, mode?: string | null): boolean {
  return (
    origin === "DEMO" ||
    origin === "SYNTHETIC" ||
    mode === "MANUAL_DEMO" ||
    mode === "VIRTUAL_SIMULATION" ||
    mode === "BENCH_TEST" ||
    mode === "HISTORICAL_REPLAY"
  );
}
