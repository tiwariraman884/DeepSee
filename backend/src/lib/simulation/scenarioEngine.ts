/**
 * S03-05 — Deterministic Environmental Scenario Engine
 *
 * Reproducible seeded scenario generator for all 8 required software-first
 * test scenarios. Clearly distinguishes simulated anomalies from scientifically
 * confirmed pollution, and normal baselines from scientific validation.
 */

export const SCENARIO_IDS = [
  "normal_environmental",
  "sudden_multivariate_anomaly",
  "gradual_environmental_change",
  "low_dissolved_oxygen",
  "sensor_disconnection",
  "missing_measurements",
  "delayed_telemetry",
  "duplicate_transmission",
] as const;

export type ScenarioId = (typeof SCENARIO_IDS)[number];

export interface ScenarioDefinition {
  id: ScenarioId;
  name: string;
  defaultDurationSteps: number;
  defaultSeed: number;
  parameters: Record<string, unknown>;
  expectedBehavior: string;
  scientificNote: string;
}

export interface ScenarioStepOutput {
  step: number;
  scenarioId: ScenarioId;
  readingId: string;
  observedAt: string;
  transmit: boolean;
  duplicateOfPrevious?: boolean;
  delaySeconds?: number;
  temperature: number | null;
  ph: number | null;
  salinity: number | null;
  oxygen: number | null;
  turbidity: number | null;
}

export const SCENARIO_CATALOG: Record<ScenarioId, ScenarioDefinition> = {
  normal_environmental: {
    id: "normal_environmental",
    name: "Normal Environmental Baseline",
    defaultDurationSteps: 5,
    defaultSeed: 42,
    parameters: { tempRange: [2.8, 3.6], phRange: [7.95, 8.15], salinityRange: [34.2, 34.8], oxygenRange: [4.8, 5.6], turbidityRange: [0.2, 0.7] },
    expectedBehavior: "Accepted (202), mlReady=true, IsolationForest predicts normal (no alert/dispatch).",
    scientificNote: "Normal synthetic baseline is NOT scientifically validated field truth.",
  },
  sudden_multivariate_anomaly: {
    id: "sudden_multivariate_anomaly",
    name: "Sudden Multivariate Anomaly (Simulated Spill Signature)",
    defaultDurationSteps: 3,
    defaultSeed: 101,
    parameters: { ph: 5.8, oxygen: 1.5, turbidity: 18.0, temperature: 3.1, salinity: 34.5 },
    expectedBehavior: "Accepted (202), mlReady=true, IsolationForest flags simulated anomaly -> alert ***REMOVED*** simulated drone dispatch.",
    scientificNote: "Simulated anomaly indicates model outlier score only, NOT scientifically confirmed pollution.",
  },
  gradual_environmental_change: {
    id: "gradual_environmental_change",
    name: "Gradual Environmental Drift",
    defaultDurationSteps: 6,
    defaultSeed: 202,
    parameters: { phStep: -0.25, oxygenStep: -0.45, turbidityStep: 1.8 },
    expectedBehavior: "Accepted (202), monotonic drift across steps until multivariate outlier threshold triggers.",
    scientificNote: "Synthetic drift profile for pipeline sensitivity testing.",
  },
  low_dissolved_oxygen: {
    id: "low_dissolved_oxygen",
    name: "Low Dissolved Oxygen (Hypoxia Stress)",
    defaultDurationSteps: 4,
    defaultSeed: 303,
    parameters: { oxygenRange: [1.1, 1.9], ph: 7.75, turbidity: 2.2 },
    expectedBehavior: "Accepted (202), mlReady=true, low oxygen recorded accurately without threshold fabrication.",
    scientificNote: "Model response depends on IsolationForest training distribution, not universal regulatory thresholds.",
  },
  sensor_disconnection: {
    id: "sensor_disconnection",
    name: "Sensor Disconnection (Transmission Gap)",
    defaultDurationSteps: 4,
    defaultSeed: 404,
    parameters: { offlineSteps: [1, 2] },
    expectedBehavior: "Steps 1-2 produce zero transmissions (simulated link loss); step 3 resumes with fresh nonce.",
    scientificNote: "Tests offline resilience without fabricating missing telemetry.",
  },
  missing_measurements: {
    id: "missing_measurements",
    name: "Missing Measurements (Partial-Channel Sensor)",
    defaultDurationSteps: 3,
    defaultSeed: 505,
    parameters: { omittedChannels: ["ph", "turbidity"] },
    expectedBehavior: "Accepted (202), persisted with null missing channels, mlReady=false, missingFeatures=['ph','turbidity'], 0 ML calls.",
    scientificNote: "Enforces strict no-imputation policy.",
  },
  delayed_telemetry: {
    id: "delayed_telemetry",
    name: "Delayed Telemetry (Stale Observation Timestamp)",
    defaultDurationSteps: 3,
    defaultSeed: 606,
    parameters: { observationLagSeconds: 60 },
    expectedBehavior: "Accepted (202) when signed request timestamp is current while observedAt reflects 60s lag; rejects if X-Device-Timestamp > 120s.",
    scientificNote: "Separates observation time from transmission/ingestion time.",
  },
  duplicate_transmission: {
    id: "duplicate_transmission",
    name: "Duplicate Transmission (Retry Idempotency)",
    defaultDurationSteps: 3,
    defaultSeed: 707,
    parameters: { duplicateStep: 1 },
    expectedBehavior: "Step 0 returns 202 queued; step 1 reuses readingId with fresh nonce -> 200 idempotent=true, 1 logical row.",
    scientificNote: "Verifies GC-01 / FR-06 idempotent retry handling.",
  },
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a ***REMOVED*** 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t ***REMOVED*** Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rRange(rng: () => number, lo: number, hi: number): number {
  return Number((lo ***REMOVED*** rng() * (hi - lo)).toFixed(2));
}

export function generateScenarioSteps(
  scenarioId: ScenarioId,
  opts: { deviceId?: string; seed?: number; steps?: number; baseTimeMs?: number } = {}
): ScenarioStepOutput[] {
  const def = SCENARIO_CATALOG[scenarioId];
  const seed = opts.seed ?? def.defaultSeed;
  const steps = Math.max(1, opts.steps ?? def.defaultDurationSteps);
  const deviceId = opts.deviceId ?? "sim_dev_001";
  const baseMs = opts.baseTimeMs ?? Date.UTC(2026, 10, 28, 12, 0, 0);
  const rng = mulberry32(seed);
  const out: ScenarioStepOutput[] = [];

  for (let i = 0; i < steps; i***REMOVED******REMOVED***) {
    const ts = new Date(baseMs ***REMOVED*** i * 30_000).toISOString();
    const readingId = ***REMOVED***${scenarioId}-${seed}-${deviceId}-s${i}***REMOVED***;

    switch (scenarioId) {
      case "normal_environmental":
        out.push({
          step: i, scenarioId, readingId, observedAt: ts, transmit: true,
          temperature: rRange(rng, 2.8, 3.6),
          ph: rRange(rng, 7.95, 8.15),
          salinity: rRange(rng, 34.2, 34.8),
          oxygen: rRange(rng, 4.8, 5.6),
          turbidity: rRange(rng, 0.2, 0.7),
        });
        break;
      case "sudden_multivariate_anomaly":
        out.push({
          step: i, scenarioId, readingId, observedAt: ts, transmit: true,
          temperature: 3.1,
          ph: i === 0 ? 8.05 : rRange(rng, 5.6, 6.2),
          salinity: 34.5,
          oxygen: i === 0 ? 5.2 : rRange(rng, 1.2, 1.8),
          turbidity: i === 0 ? 0.4 : rRange(rng, 15.0, 22.0),
        });
        break;
      case "gradual_environmental_change":
        out.push({
          step: i, scenarioId, readingId, observedAt: ts, transmit: true,
          temperature: Number((3.1 ***REMOVED*** i * 0.15).toFixed(2)),
          ph: Number((8.05 - i * 0.25).toFixed(2)),
          salinity: Number((34.5 - i * 0.1).toFixed(2)),
          oxygen: Number((5.2 - i * 0.55).toFixed(2)),
          turbidity: Number((0.4 ***REMOVED*** i * 2.2).toFixed(2)),
        });
        break;
      case "low_dissolved_oxygen":
        out.push({
          step: i, scenarioId, readingId, observedAt: ts, transmit: true,
          temperature: rRange(rng, 3.0, 3.5),
          ph: 7.75,
          salinity: 34.5,
          oxygen: rRange(rng, 1.1, 1.9),
          turbidity: 2.2,
        });
        break;
      case "sensor_disconnection":
        out.push({
          step: i, scenarioId, readingId, observedAt: ts,
          transmit: i !== 1 && i !== 2,
          temperature: rRange(rng, 2.9, 3.4),
          ph: 8.02,
          salinity: 34.5,
          oxygen: 5.1,
          turbidity: 0.5,
        });
        break;
      case "missing_measurements":
        out.push({
          step: i, scenarioId, readingId, observedAt: ts, transmit: true,
          temperature: rRange(rng, 8.0, 12.0),
          ph: null,
          salinity: rRange(rng, 34.0, 35.0),
          oxygen: rRange(rng, 4.5, 6.0),
          turbidity: null,
        });
        break;
      case "delayed_telemetry": {
        const delayedObservedAt = new Date(baseMs ***REMOVED*** i * 30_000 - 60_000).toISOString();
        out.push({
          step: i, scenarioId, readingId, observedAt: delayedObservedAt,
          transmit: true, delaySeconds: 60,
          temperature: rRange(rng, 2.9, 3.4),
          ph: 8.03,
          salinity: 34.5,
          oxygen: 5.1,
          turbidity: 0.45,
        });
        break;
      }
      case "duplicate_transmission": {
        const isDup = i === 1 && out.length > 0;
        if (isDup) {
          const prev = out[0];
          out.push({ ...prev, step: i, duplicateOfPrevious: true });
        } else {
          out.push({
            step: i, scenarioId, readingId, observedAt: ts, transmit: true,
            temperature: 3.1, ph: 8.05, salinity: 34.5, oxygen: 5.2, turbidity: 0.4,
          });
        }
        break;
      }
    }
  }
  return out;
}

/**
 * T05 — Scientifically Informed Deterministic Simulation Mode
 *
 * Derived from observed NOAA NERRS SWMP 2025-10 station quantiles (Q25..Q75 & extremes).
 * Generated outputs are strictly SYNTHETIC (never OBSERVED).
 */
export type DataInformedStationId = "noaa_apaebwq" | "noaa_elksmwq" | "noaa_pdbbywq";

export const DATA_INFORMED_STATION_BASELINES: Record<
  DataInformedStationId,
  {
    stationName: string;
    baselineDatasetId: string;
    cadenceMinutes: number;
    tempQ25Q75: [number, number];
    phQ25Q75: [number, number];
    salinityQ25Q75: [number, number];
    oxygenQ25Q75: [number, number];
    turbidityQ25Q75: [number, number];
    missingRate: number;
  }
> = {
  noaa_apaebwq: {
    stationName: "East Bay Bottom (Apalachicola Bay, FL)",
    baselineDatasetId: "NERRS-SWMP-2025-10",
    cadenceMinutes: 15,
    tempQ25Q75: [22.9, 26.8],
    phQ25Q75: [7.9, 8.1],
    salinityQ25Q75: [23.3, 28.1],
    oxygenQ25Q75: [5.6, 7.4],
    turbidityQ25Q75: [4.0, 9.0],
    missingRate: 0.0007,
  },
  noaa_elksmwq: {
    stationName: "South Marsh (Elkhorn Slough, CA)",
    baselineDatasetId: "NERRS-SWMP-2025-10",
    cadenceMinutes: 15,
    tempQ25Q75: [16.9, 18.4],
    phQ25Q75: [8.0, 8.2],
    salinityQ25Q75: [34.2, 35.1],
    oxygenQ25Q75: [5.4, 8.3],
    turbidityQ25Q75: [4.0, 11.0],
    missingRate: 0.4,
  },
  noaa_pdbbywq: {
    stationName: "Bayview Channel (Padilla Bay, WA)",
    baselineDatasetId: "NERRS-SWMP-2025-10",
    cadenceMinutes: 15,
    tempQ25Q75: [10.4, 12.1],
    phQ25Q75: [7.7, 7.8],
    salinityQ25Q75: [30.1, 30.6],
    oxygenQ25Q75: [7.1, 8.2],
    turbidityQ25Q75: [1.0, 3.0],
    missingRate: 0.001,
  },
};

export interface DataInformedScenarioStep extends ScenarioStepOutput {
  sourceOrigin: "SYNTHETIC";
  stationId: DataInformedStationId;
  baselineDatasetId: string;
}

export function generateDataInformedScenarioSteps(
  scenarioId: ScenarioId,
  opts: {
    stationId?: DataInformedStationId;
    deviceId?: string;
    seed?: number;
    steps?: number;
    baseTimeMs?: number;
  } = {}
): DataInformedScenarioStep[] {
  const stationId: DataInformedStationId = opts.stationId && opts.stationId in DATA_INFORMED_STATION_BASELINES
    ? opts.stationId
    : "noaa_pdbbywq";
  const base = DATA_INFORMED_STATION_BASELINES[stationId];
  const def = SCENARIO_CATALOG[scenarioId];
  const seed = opts.seed ?? def.defaultSeed;
  const steps = Math.max(1, opts.steps ?? def.defaultDurationSteps);
  const deviceId = opts.deviceId ?? ***REMOVED***sim_${stationId}***REMOVED***;
  const baseMs = opts.baseTimeMs ?? Date.UTC(2026, 10, 30, 12, 0, 0);
  const rng = mulberry32(seed);
  const out: DataInformedScenarioStep[] = [];

  for (let i = 0; i < steps; i***REMOVED******REMOVED***) {
    const ts = new Date(baseMs ***REMOVED*** i * base.cadenceMinutes * 60_000).toISOString();
    const readingId = ***REMOVED***di-${stationId}-${scenarioId}-${seed}-${deviceId}-s${i}***REMOVED***;
    let temperature: number | null = rRange(rng, base.tempQ25Q75[0], base.tempQ25Q75[1]);
    let ph: number | null = rRange(rng, base.phQ25Q75[0], base.phQ25Q75[1]);
    let salinity: number | null = rRange(rng, base.salinityQ25Q75[0], base.salinityQ25Q75[1]);
    let oxygen: number | null = rRange(rng, base.oxygenQ25Q75[0], base.oxygenQ25Q75[1]);
    let turbidity: number | null = rRange(rng, base.turbidityQ25Q75[0], base.turbidityQ25Q75[1]);
    let transmit = true;
    let duplicateOfPrevious: boolean | undefined;
    let delaySeconds: number | undefined;

    if (scenarioId === "sudden_multivariate_anomaly" && i > 0) {
      ph = Number(((ph ?? 8.0) - rRange(rng, 1.4, 2.1)).toFixed(2));
      oxygen = rRange(rng, 0.8, 1.9);
      turbidity = Number(((turbidity ?? 5) ***REMOVED*** rRange(rng, 25, 80)).toFixed(2));
    } else if (scenarioId === "gradual_environmental_change") {
      ph = Number((Math.max(4.5, (ph ?? 8.0) - i * 0.22)).toFixed(2));
      oxygen = Number((Math.max(0.4, (oxygen ?? 6.5) - i * 0.55)).toFixed(2));
      turbidity = Number(((turbidity ?? 4.0) ***REMOVED*** i * 4.5).toFixed(2));
    } else if (scenarioId === "low_dissolved_oxygen") {
      oxygen = rRange(rng, 0.6, 1.8);
    } else if (scenarioId === "sensor_disconnection") {
      transmit = i !== 1 && i !== 2;
    } else if (scenarioId === "missing_measurements") {
      salinity = null;
      if (i % 2 === 1) turbidity = null;
    } else if (scenarioId === "delayed_telemetry") {
      delaySeconds = 900;
    } else if (scenarioId === "duplicate_transmission" && i === 1 && out.length > 0) {
      out.push({ ...out[0], step: i, duplicateOfPrevious: true });
      continue;
    }

    out.push({
      step: i,
      scenarioId,
      readingId,
      observedAt: delaySeconds ? new Date(Date.parse(ts) - delaySeconds * 1000).toISOString() : ts,
      transmit,
      ...(duplicateOfPrevious ? { duplicateOfPrevious } : {}),
      ...(delaySeconds ? { delaySeconds } : {}),
      temperature,
      ph,
      salinity,
      oxygen,
      turbidity,
      sourceOrigin: "SYNTHETIC",
      stationId,
      baselineDatasetId: base.baselineDatasetId,
    });
  }
  return out;
}
