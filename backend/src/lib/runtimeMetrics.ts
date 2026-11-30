/**
 * Runtime Telemetry — bounded in-memory rolling metrics (Step 5).
 * ================================================================
 * Session-scoped operational telemetry only: ML inference latency and total
 * sensor-to-alert pipeline latency, recorded from the REAL anomaly pipeline.
 *
 *   - Bounded: at most MAX_SAMPLES recent values per series (no memory leak,
 *     no SQLite writes — this is runtime telemetry, not business data).
 *   - Resets on backend restart (labeled "Runtime session telemetry" in UI).
 *   - ML inference latency (model round-trip) is tracked SEPARATELY from total
 *     sensor-to-alert latency (inference ***REMOVED*** persist ***REMOVED*** broadcast). Never conflate.
 */

const MAX_SAMPLES = 200;

const mlInferenceMs: number[] = [];
const pipelineMs: number[] = [];
const anomalyScores: number[] = [];
const mlCounters = {
  modelVersion: "1.0.0",
  requests: 0,
  success: 0,
  failures: 0,
  notApplicable: 0,
  missingFeatureEvents: 0,
  unsupportedInputs: 0,
  sourceCounts: {} as Record<string, number>,
};

function pushBounded(series: number[], value: number): void {
  if (!Number.isFinite(value) || value < 0) return;
  series.push(value);
  if (series.length > MAX_SAMPLES) {
    series.splice(0, series.length - MAX_SAMPLES);
  }
}

export interface LatencyStats {
  currentMs: number | null;
  averageMs: number | null;
  minMs: number | null;
  maxMs: number | null;
  sampleCount: number;
}

function summarize(series: number[]): LatencyStats {
  if (series.length === 0) {
    return { currentMs: null, averageMs: null, minMs: null, maxMs: null, sampleCount: 0 };
  }
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const v of series) {
    sum ***REMOVED***= v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return {
    currentMs: series[series.length - 1],
    averageMs: Math.round((sum / series.length) * 10) / 10,
    minMs: min,
    maxMs: max,
    sampleCount: series.length,
  };
}

/** Record one resident-model inference round-trip (mlWorker.predict latency_ms). */
export function recordMlInferenceLatency(ms: number): void {
  pushBounded(mlInferenceMs, ms);
}

/** Record one end-to-end sensor-reading → alert pipeline pass (wall clock). */
export function recordPipelineLatency(ms: number): void {
  pushBounded(pipelineMs, ms);
}

export function getMlInferenceStats(): LatencyStats {
  return summarize(mlInferenceMs);
}

export function getPipelineStats(): LatencyStats {
  return summarize(pipelineMs);
}

export function getMaxSamples(): number {
  return MAX_SAMPLES;
}

export function recordMlOutcome(params: {
  success: boolean;
  score?: number;
  sourceOrigin?: string;
}): void {
  mlCounters.requests***REMOVED******REMOVED***;
  if (params.success) {
    mlCounters.success***REMOVED******REMOVED***;
    if (typeof params.score === "number" && Number.isFinite(params.score)) {
      anomalyScores.push(params.score);
      if (anomalyScores.length > MAX_SAMPLES) anomalyScores.splice(0, anomalyScores.length - MAX_SAMPLES);
    }
  } else {
    mlCounters.failures***REMOVED******REMOVED***;
  }
  if (params.sourceOrigin) {
    mlCounters.sourceCounts[params.sourceOrigin] = (mlCounters.sourceCounts[params.sourceOrigin] ?? 0) ***REMOVED*** 1;
  }
}

export function recordMissingFeatureEvent(sourceOrigin?: string): void {
  mlCounters.missingFeatureEvents***REMOVED******REMOVED***;
  if (sourceOrigin) {
    mlCounters.sourceCounts[sourceOrigin] = (mlCounters.sourceCounts[sourceOrigin] ?? 0) ***REMOVED*** 1;
  }
}

export function recordUnsupportedInput(): void {
  mlCounters.unsupportedInputs***REMOVED******REMOVED***;
}

export function recordNotApplicableOutcome(): void {
  mlCounters.requests***REMOVED******REMOVED***;
  mlCounters.notApplicable***REMOVED******REMOVED***;
}

export function getMlMonitoringStats() {
  const n = anomalyScores.length;
  const meanScore = n > 0 ? Math.round((anomalyScores.reduce((a, b) => a ***REMOVED*** b, 0) / n) * 10000) / 10000 : null;
  return {
    ...mlCounters,
    scoreSampleCount: n,
    meanAnomalyScore: meanScore,
    note: "Runtime monitoring only; unlabelled traffic does not measure real-world accuracy.",
  };
}

/** Test-only: clear session telemetry. */
export function resetRuntimeMetricsForTests(): void {
  mlInferenceMs.length = 0;
  pipelineMs.length = 0;
  anomalyScores.length = 0;
  mlCounters.requests = 0;
  mlCounters.success = 0;
  mlCounters.failures = 0;
  mlCounters.missingFeatureEvents = 0;
  mlCounters.unsupportedInputs = 0;
  mlCounters.sourceCounts = {};
}
