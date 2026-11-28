/**
 * Centralized Zod validation schemas for all API inputs.
 * Every route validates its input through these schemas — no garbage reaches
 * the ML models or the database.
 */
import { z } from "zod";

// ─── Sensor Predict ───────────────────────────────────────────────────────────
export const sensorPredictSchema = z.object({
  temperature: z.number().min(-5).max(50).describe("Water temperature in Celsius"),
  ph: z.number().min(0).max(14).describe("pH level (0-14)"),
  salinity: z.number().min(0).max(50).describe("Salinity in PSU"),
  oxygen: z.number().min(0).max(20).describe("Dissolved oxygen in mg/L"),
  turbidity: z.number().min(0).max(1000).describe("Turbidity in NTU"),
});

// ─── Sensor Ingest ────────────────────────────────────────────────────────────
export const sensorIngestSchema = z.object({
  sensorId: z.string().min(1).max(100),
  sensorName: z.string().min(1).max(200).optional(),
  readingId: z.string().min(1).max(128).regex(/^[A-Za-z0-9._:-]***REMOVED***$/).optional(),
  temperature: z.number().min(-5).max(50).optional(),
  ph: z.number().min(0).max(14).optional(),
  salinity: z.number().min(0).max(50).optional(),
  oxygen: z.number().min(0).max(20).optional(),
  turbidity: z.number().min(0).max(1000).optional(),
});

// ─── Device Diagnostics (Phase 6B: self-reported, throttled) ─────────────────
export const deviceDiagnosticsSchema = z.object({
  firmwareVersion: z.string().max(32).optional(),
  validationSessionId: z.string().regex(/^VAL-\d{8}-\d{3}$/).max(24).optional(),
  uptimeSeconds: z.number().min(0).max(10_000_000).optional(),
  wifiRssi: z.number().min(-120).max(0).optional(),
  pressureSource: z.string().max(32).optional(),
  sensors: z.record(z.string(), z.string().max(32)).optional(),
  calibration: z.record(z.string(), z.string().max(32)).optional(),
});

// ─── Pollution Forecast ───────────────────────────────────────────────────────
export const pollutionForecastSchema = z.object({
  severity: z.number().min(1).max(10),
  trend: z.enum(["increasing", "stable", "decreasing"]),
  name: z.string().min(1).max(200).default("Pollution Event"),
});

// ─── Species Classify ─────────────────────────────────────────────────────────
export const speciesClassifySchema = z.object({
  image_b64: z.string().min(100).max(10_000_000),
});

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

export const signupSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(200),
});

// PATCH/PUT /api/auth/profile. ***REMOVED***fullName***REMOVED*** and ***REMOVED***name***REMOVED*** are both accepted because
// the frontend profile card sends ***REMOVED***fullName***REMOVED*** while older clients send ***REMOVED***name***REMOVED***.
// ***REMOVED***role***REMOVED*** is intentionally NOT part of this schema.
export const profilePatchSchema = z
  .object({
    fullName: z.string().min(1).max(100).optional(),
    name: z.string().min(1).max(100).optional(),
    email: z.string().email().max(320).optional(),
    organization: z.string().max(200).optional(),
    avatar: z.string().max(500).optional(),
  })
  // Reject unknown keys instead of silently ignoring them (a body carrying
  // ***REMOVED***role: "admin"***REMOVED*** is a probe, and should be an error, not a no-op).
  .strict();

// ─── Settings ─────────────────────────────────────────────────────────────────
export const settingsPatchSchema = z.object({
  profile: z.object({
    fullName: z.string().max(100).optional(),
    email: z.string().email().optional(),
    organization: z.string().max(200).optional(),
    avatar: z.string().max(500).optional(),
  }).optional(),
  notifications: z.record(z.string(), z.boolean()).optional(),
  region: z.string().max(100).optional(),
  theme: z.enum(["dark", "light"]).optional(),
});

// ─── Type Exports ─────────────────────────────────────────────────────────────
export type SensorPredictInput = z.infer<typeof sensorPredictSchema>;
export type SensorIngestInput = z.infer<typeof sensorIngestSchema>;
export type DeviceDiagnosticsInput = z.infer<typeof deviceDiagnosticsSchema>;
export type PollutionForecastInput = z.infer<typeof pollutionForecastSchema>;
export type SpeciesClassifyInput = z.infer<typeof speciesClassifySchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type ProfilePatchInput = z.infer<typeof profilePatchSchema>;
export type SettingsPatchInput = z.infer<typeof settingsPatchSchema>;
