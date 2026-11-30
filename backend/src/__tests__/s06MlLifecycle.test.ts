/**
 * S06 — Production ML Engineering Tests (Registry, Conversions, Monitoring)
 */
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import systemRoutes from "../routes/system";
import { loadAndVerifyModelRegistry } from "../lib/mlRegistry";
import {
  convertDepth,
  convertOxygen,
  estimateSeawaterDensityKgPerL,
  validateAndNormalizeTelemetry,
} from "../lib/dataQuality/validator";
import {
  recordMlOutcome,
  recordMissingFeatureEvent,
  getMlMonitoringStats,
  resetRuntimeMetricsForTests,
} from "../lib/runtimeMetrics";

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/system", systemRoutes);

describe("S06 Production ML Engineering", () => {
  it("S06-01 & S06-06: verifies model registry SHA-256 integrity on disk and via HTTP", async () => {
    const reg = loadAndVerifyModelRegistry();
    expect(reg.allVerified).toBe(true);
    expect(reg.models.length).toBeGreaterThanOrEqual(5);
    for (const m of reg.models) {
      expect(m.verifiedOnDisk).toBe(true);
    }

    const res = await request(app).get("/api/system/ml-registry");
    expect(res.status).toBe(200);
    expect(res.body.allVerified).toBe(true);
  });

  it("S06-05: applies latitude-aware depth & T/S-aware oxygen conversions with explicit limitations", () => {
    const dLat = convertDepth(100, "dbar", 60);
    expect(dLat.value).toBeCloseTo(99.36, 1);
    expect(dLat.limitation).toBeUndefined();

    const dNoLat = convertDepth(100, "dbar", null);
    expect(dNoLat.value).toBe(99);
    expect(dNoLat.limitation).toContain("latitude unavailable");

    const rho = estimateSeawaterDensityKgPerL(10, 35);
    expect(rho).toBeGreaterThan(1.026);
    expect(rho).toBeLessThan(1.028);

    const o2WithTS = convertOxygen(250, "umol/kg", { temperatureC: 10, salinityPsu: 35 });
    expect(o2WithTS.limitation).toBeUndefined();

    const o2NoTS = convertOxygen(250, "umol/kg");
    expect(o2NoTS.limitation).toContain("1.025 kg/L");

    const val = validateAndNormalizeTelemetry({
      sensorId: "argo_test",
      observedAt: "2025-01-01T00:00:00Z",
      depthM: 50,
      depthUnit: "dbar",
      oxygen: 200,
      oxygenUnit: "umol/kg",
    });
    expect(val.mlReady).toBe(false);
    expect(val.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("S06-07: tracks bounded ML monitoring metrics and exposes them in /api/system/intelligence", async () => {
    resetRuntimeMetricsForTests();
    recordMlOutcome({ success: true, score: -0.42, sourceOrigin: "SYNTHETIC" });
    recordMlOutcome({ success: false, sourceOrigin: "SYNTHETIC" });
    recordMissingFeatureEvent("OBSERVED");

    const stats = getMlMonitoringStats();
    expect(stats.requests).toBe(2);
    expect(stats.success).toBe(1);
    expect(stats.failures).toBe(1);
    expect(stats.missingFeatureEvents).toBe(1);
    expect(stats.meanAnomalyScore).toBeCloseTo(-0.42, 3);

    const res = await request(app).get("/api/system/intelligence");
    expect(res.status).toBe(200);
    expect(res.body.performance.mlMonitoring).toBeTruthy();
    expect(res.body.performance.mlMonitoring.modelVersion).toBe("1.0.0");
  });
});
