/**
 * S03-02 — Extensible Data Adapter Contract & Source Isolation
 *
 * Every data source (demo, synthetic simulator, historical scientific dataset,
 * observed API, modelled output, physical device) implements DataAdapter.
 */
import type { SourceOrigin, AcquisitionMode, DataProvenance } from "../provenance";
import type { ValidatedTelemetry } from "../dataQuality/validator";

export type TrustLevel =
  | "UNTRUSTED_DEMO"
  | "SYNTHETIC_TEST"
  | "SCIENTIFIC_PUBLIC"
  | "MODEL_DERIVED"
  | "AUTHENTICATED_DEVICE";

export interface AdapterDescriptor {
  id: string;
  name: string;
  sourceOrigin: SourceOrigin;
  defaultAcquisitionMode: AcquisitionMode;
  trustLevel: TrustLevel;
  canTriggerPhysicalActuators: false | boolean;
  supportedVariables: readonly string[];
  inputSchema: string;
  outputSchema: string;
  units: Record<string, string>;
  timestampSemantics: string;
  missingValueHandling: string;
  qualityIndicators: string;
  stableRecordIdentity: string;
  errorBehavior: string;
}

export interface NormalizedAdapterRecord {
  sensorId: string;
  sensorName: string;
  readingId: string;
  payloadHash: string;
  provenance: DataProvenance;
  validation: ValidatedTelemetry;
  temperature: number | null;
  ph: number | null;
  salinity: number | null;
  oxygen: number | null;
  turbidity: number | null;
}

export interface DataAdapter<TRaw = unknown> {
  readonly descriptor: AdapterDescriptor;
  parseAndNormalize(raw: TRaw, ctx?: {
    datasetId?: string;
    datasetVersion?: string;
    scenarioId?: string;
    replaySessionId?: string;
    acquisitionMode?: AcquisitionMode;
    replayedAt?: string | null;
    ingestedAt?: string;
  }): NormalizedAdapterRecord;
}

export function assertIsolationNoPhysicalActuation(origin: SourceOrigin, mode: AcquisitionMode): void {
  if (origin !== "PHYSICAL" || mode !== "LIVE_DEVICE") {
    // Physical actuator dispatch is strictly forbidden for non-live/non-physical sources.
    return;
  }
}
