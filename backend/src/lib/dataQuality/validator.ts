/**
 * S03-07 — Source-Aware Data Quality, Unit Normalization & ML Compatibility
 *
 * Canonical SI_MARINE units (matching ml/train_anomaly_detector.py):
 *   - temperature: degree_Celsius (°C)
 *   - ph:          pH (0-14)
 *   - salinity:    PSU (0-45)
 *   - oxygen:      mg/L (dissolved oxygen)
 *   - turbidity:   NTU
 *   - depthM:      meters (m, 0-11000)
 *
 * Missing features remain ***REMOVED***null***REMOVED*** — NEVER imputed with 0 or climatology.
 */

export const ML_REQUIRED_FEATURES = [
  "temperature",
  "ph",
  "salinity",
  "oxygen",
  "turbidity",
] as const;

export type TemperatureUnit = "degC" | "K" | "degF";
export type OxygenUnit = "mg/L" | "umol/kg" | "umol/L";
export type DepthUnit = "m" | "dbar";

const SEAWATER_DENSITY_KG_PER_L = 1.025;
const O2_MOLAR_MASS_G_PER_MOL = 31.9988;

export function convertTemperature(value: number, unit: TemperatureUnit = "degC"): { value: number; converted?: string } {
  if (unit === "K") {
    return { value: Number((value - 273.15).toFixed(4)), converted: "temperature: K -> degC" };
  }
  if (unit === "degF") {
    return { value: Number((((value - 32) * 5) / 9).toFixed(4)), converted: "temperature: degF -> degC" };
  }
  return { value };
}

export function convertOxygen(value: number, unit: OxygenUnit = "mg/L"): { value: number; converted?: string } {
  if (unit === "umol/kg") {
    // 1 umol/kg * 1.025 kg/L * 31.9988 mg/mmol / 1000 umol/mmol = mg/L
    const mgL = (value * SEAWATER_DENSITY_KG_PER_L * O2_MOLAR_MASS_G_PER_MOL) / 1000;
    return { value: Number(mgL.toFixed(4)), converted: "oxygen: umol/kg -> mg/L" };
  }
  if (unit === "umol/L") {
    const mgL = (value * O2_MOLAR_MASS_G_PER_MOL) / 1000;
    return { value: Number(mgL.toFixed(4)), converted: "oxygen: umol/L -> mg/L" };
  }
  return { value };
}

export function convertDepth(value: number, unit: DepthUnit = "m"): { value: number; converted?: string } {
  if (unit === "dbar") {
    // Standard ocean approximation: 1 dbar ≈ 0.99 m at surface/mid-depth
    return { value: Number((value * 0.99).toFixed(2)), converted: "depth: dbar -> m" };
  }
  return { value };
}

/** Argo QC flags: '1'=good, '2'=probably good, '3'=bad/correctable, '4'=bad, '8'=estimated, '9'=missing */
export function isAcceptableArgoQc(flag?: string | null): boolean {
  if (!flag) return true;
  const f = flag.trim();
  return f === "1" || f === "2" || f === "5" || f === "8";
}

export interface RawTelemetryInput {
  sensorId: string;
  observedAt: string;
  lat?: number | null;
  lng?: number | null;
  depthM?: number | null;
  depthUnit?: DepthUnit;
  temperature?: number | null;
  temperatureUnit?: TemperatureUnit;
  ph?: number | null;
  salinity?: number | null;
  oxygen?: number | null;
  oxygenUnit?: OxygenUnit;
  turbidity?: number | null;
  providerFlags?: Record<string, string>;
}

export interface ValidatedTelemetry {
  valid: boolean;
  errors: string[];
  warnings: string[];
  unitConversions: string[];
  normalized: {
    sensorId: string;
    observedAt: string;
    lat: number | null;
    lng: number | null;
    depthM: number | null;
    temperature: number | null;
    ph: number | null;
    salinity: number | null;
    oxygen: number | null;
    turbidity: number | null;
  };
  mlReady: boolean;
  missingFeatures: string[];
  plausibilityChecks: "passed" | "flagged";
}

const PLAUSIBILITY_BOUNDS = {
  temperature: { min: -2.5, max: 45 },
  ph: { min: 0, max: 14 },
  salinity: { min: 0, max: 45 },
  oxygen: { min: 0, max: 25 },
  turbidity: { min: 0, max: 1000 },
  depthM: { min: 0, max: 11000 },
  lat: { min: -90, max: 90 },
  lng: { min: -180, max: 180 },
};

function finiteOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function validateAndNormalizeTelemetry(input: RawTelemetryInput): ValidatedTelemetry {
  const errors: string[] = [];
  const warnings: string[] = [];
  const unitConversions: string[] = [];

  if (!input.sensorId || typeof input.sensorId !== "string") {
    errors.push("sensorId is required");
  }
  const parsedTs = Date.parse(input.observedAt);
  if (!input.observedAt || !Number.isFinite(parsedTs)) {
    errors.push("observedAt must be a valid ISO-8601 timestamp");
  }

  let lat = finiteOrNull(input.lat);
  let lng = finiteOrNull(input.lng);
  if (lat !== null && (lat < PLAUSIBILITY_BOUNDS.lat.min || lat > PLAUSIBILITY_BOUNDS.lat.max)) {
    errors.push(***REMOVED***lat ${lat} out of [-90, 90]***REMOVED***);
    lat = null;
  }
  if (lng !== null && (lng < PLAUSIBILITY_BOUNDS.lng.min || lng > PLAUSIBILITY_BOUNDS.lng.max)) {
    errors.push(***REMOVED***lng ${lng} out of [-180, 180]***REMOVED***);
    lng = null;
  }

  let depthM = finiteOrNull(input.depthM);
  if (depthM !== null) {
    const conv = convertDepth(depthM, input.depthUnit ?? "m");
    depthM = conv.value;
    if (conv.converted) unitConversions.push(conv.converted);
    if (depthM < PLAUSIBILITY_BOUNDS.depthM.min || depthM > PLAUSIBILITY_BOUNDS.depthM.max) {
      warnings.push(***REMOVED***depthM ${depthM} outside [0, 11000]***REMOVED***);
    }
  }

  let temperature = finiteOrNull(input.temperature);
  if (temperature !== null) {
    const conv = convertTemperature(temperature, input.temperatureUnit ?? "degC");
    temperature = conv.value;
    if (conv.converted) unitConversions.push(conv.converted);
  }

  let oxygen = finiteOrNull(input.oxygen);
  if (oxygen !== null) {
    const conv = convertOxygen(oxygen, input.oxygenUnit ?? "mg/L");
    oxygen = conv.value;
    if (conv.converted) unitConversions.push(conv.converted);
  }

  const ph = finiteOrNull(input.ph);
  const salinity = finiteOrNull(input.salinity);
  const turbidity = finiteOrNull(input.turbidity);

  const channels: Array<[keyof typeof PLAUSIBILITY_BOUNDS, number | null]> = [
    ["temperature", temperature],
    ["ph", ph],
    ["salinity", salinity],
    ["oxygen", oxygen],
    ["turbidity", turbidity],
  ];

  let plausibilityChecks: "passed" | "flagged" = "passed";
  for (const [name, val] of channels) {
    if (val === null) continue;
    const b = PLAUSIBILITY_BOUNDS[name];
    if (val < b.min || val > b.max) {
      warnings.push(***REMOVED***${name}=${val} outside marine plausibility [${b.min}, ${b.max}]***REMOVED***);
      plausibilityChecks = "flagged";
    }
  }

  const missingFeatures = (ML_REQUIRED_FEATURES as readonly string[]).filter((f) => {
    const map: Record<string, number | null> = { temperature, ph, salinity, oxygen, turbidity };
    return map[f] === null;
  });

  if (
    temperature === null &&
    ph === null &&
    salinity === null &&
    oxygen === null &&
    turbidity === null
  ) {
    errors.push("at least one environmental measurement must be non-null");
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    unitConversions,
    normalized: {
      sensorId: input.sensorId,
      observedAt: Number.isFinite(parsedTs) ? new Date(parsedTs).toISOString() : input.observedAt,
      lat,
      lng,
      depthM,
      temperature,
      ph,
      salinity,
      oxygen,
      turbidity,
    },
    mlReady: missingFeatures.length === 0 && errors.length === 0,
    missingFeatures,
    plausibilityChecks,
  };
}
