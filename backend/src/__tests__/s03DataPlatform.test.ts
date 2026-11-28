/**
 * S03 — Scientific Data Engineering, Provenance, Adapters, Scenarios, Replay & Quality Tests
 */
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";

import datasetsRoutes from "../routes/datasets";
import sensorsRoutes from "../routes/sensors";
import { dbQuery, dbQueryOne } from "../db/adapter";
import { normalizeProvenance, mapLegacySource } from "../lib/provenance";
import { listAdapterDescriptors, syntheticAdapter } from "../lib/dataAdapters/registry";
import { ArgoErddapAdapter, parseArgoCsvText } from "../lib/dataAdapters/argoAdapter";
import { importArgoCsvSample } from "../lib/dataAdapters/importer";
import {
  SCENARIO_IDS,
  generateScenarioSteps,
} from "../lib/simulation/scenarioEngine";
import {
  createReplaySession,
  transitionReplaySession,
  stepReplaySession,
} from "../lib/simulation/replayEngine";
import {
  convertTemperature,
  convertOxygen,
  convertDepth,
  isAcceptableArgoQc,
  validateAndNormalizeTelemetry,
} from "../lib/dataQuality/validator";

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/datasets", datasetsRoutes);
app.use("/api/sensors", sensorsRoutes);

const ARGO_SAMPLE_PATH = path.resolve(__dirname, "..", "..", "..", "data", "scientific", "argo_sample_2025_01_01.csv");

describe("S03-01: Unified Data Source & Provenance Contract", () => {
  it("maps legacy sources orthogonally and never reclassifies demo/synthetic as physical", () => {
    expect(mapLegacySource("manual")).toMatchObject({ sourceOrigin: "DEMO", acquisitionMode: "MANUAL_DEMO" });
    expect(mapLegacySource("simulated")).toMatchObject({ sourceOrigin: "SYNTHETIC", acquisitionMode: "VIRTUAL_SIMULATION" });
    expect(mapLegacySource("hardware_test")).toMatchObject({ sourceOrigin: "SYNTHETIC", acquisitionMode: "BENCH_TEST" });
    expect(mapLegacySource("observed_api")).toMatchObject({ sourceOrigin: "OBSERVED", acquisitionMode: "SCIENTIFIC_IMPORT" });
    expect(mapLegacySource("historical_dataset")).toMatchObject({ sourceOrigin: "OBSERVED", acquisitionMode: "HISTORICAL_REPLAY" });
    expect(mapLegacySource("hardware")).toMatchObject({ sourceOrigin: "PHYSICAL", acquisitionMode: "LIVE_DEVICE" });

    // Guard against false PHYSICAL classification on synthetic/demo/replay modes
    const guarded = normalizeProvenance({
      sensorId: "sensor_001",
      sourceOrigin: "PHYSICAL",
      acquisitionMode: "HISTORICAL_REPLAY",
    });
    expect(guarded.sourceOrigin).toBe("OBSERVED");
  });
});

describe("S03-02: Data Adapter Architecture & Source Isolation", () => {
  it("exposes typed adapters with non-physical actuator isolation", () => {
    const adapters = listAdapterDescriptors();
    const ids = adapters.map((a) => a.id);
    expect(ids).toEqual(expect.arrayContaining(["demo_fixture", "deepsea_sim_v2", "argo_erddap", "physical_esp32_v2"]));
    for (const a of adapters) {
      expect(a.canTriggerPhysicalActuators).toBe(false);
    }

    const norm = syntheticAdapter.parseAndNormalize({
      sensorId: "sensor_001",
      readingId: "syn-1",
      temperature: 3.2,
      ph: 8.0,
      salinity: 34.5,
      oxygen: 5.1,
      turbidity: 0.4,
    });
    expect(norm.provenance.sourceOrigin).toBe("SYNTHETIC");
    expect(norm.validation.mlReady).toBe(true);
  });
});

describe("S03-07: Data Quality, Unit Normalization & Missing-Feature Handling", () => {
  it("normalizes K/degF temperature, umol/kg oxygen, dbar depth and rejects bad Argo QC", () => {
    expect(convertTemperature(283.15, "K").value).toBeCloseTo(10.0, 2);
    expect(convertTemperature(68, "degF").value).toBeCloseTo(20.0, 2);
    expect(convertOxygen(250, "umol/kg").value).toBeCloseTo(8.1997, 3);
    expect(convertDepth(100, "dbar").value).toBeCloseTo(99.0, 1);
    expect(isAcceptableArgoQc("1")).toBe(true);
    expect(isAcceptableArgoQc("4")).toBe(false);

    const v = validateAndNormalizeTelemetry({
      sensorId: "argo_1902039",
      observedAt: "2025-01-01T03:33:58Z",
      lat: -51.35,
      lng: 151.56,
      depthM: 10,
      depthUnit: "dbar",
      temperature: 9.14,
      salinity: 34.1,
      oxygen: null,
      ph: null,
      turbidity: null,
    });
    expect(v.valid).toBe(true);
    expect(v.mlReady).toBe(false);
    expect(v.missingFeatures).toEqual(["ph", "oxygen", "turbidity"]);
    expect(v.normalized.ph).toBeNull();
    expect(v.normalized.turbidity).toBeNull();
  });

  it("rejects out-of-range coordinates", () => {
    const bad = validateAndNormalizeTelemetry({
      sensorId: "s1",
      observedAt: "2025-01-01T00:00:00Z",
      lat: 120,
      lng: -77,
      temperature: 10,
    });
    expect(bad.valid).toBe(false);
  });
});

describe("S03-03 & S03-06: Argo Scientific Dataset Import & Historical Replay", () => {
  it("imports bounded real Argo sample idempotently and replays with distinct replayed_at", async () => {
    expect(fs.existsSync(ARGO_SAMPLE_PATH)).toBe(true);
    const csvText = fs.readFileSync(ARGO_SAMPLE_PATH, "utf8");
    const parsedRows = parseArgoCsvText(csvText);
    expect(parsedRows.length).toBeGreaterThan(0);

    const adapter = new ArgoErddapAdapter();
    const firstNorm = adapter.parseAndNormalize(parsedRows[0]);
    expect(firstNorm.provenance.sourceOrigin).toBe("OBSERVED");
    expect(firstNorm.ph).toBeNull();
    expect(firstNorm.turbidity).toBeNull();
    expect(firstNorm.validation.mlReady).toBe(false);

    const summary = await importArgoCsvSample({ csvText, maxRows: 15 });
    expect(summary.provider).toBe("argo_gdac_ifremer");
    expect(summary.datasetId).toBe("ArgoFloats");
    expect(summary.importedCount).toBeGreaterThan(0);
    expect(summary.mlReadyCount).toBe(0);
    expect(summary.missingVariables).toEqual(["ph", "turbidity"]);

    // Idempotent re-import: 0 duplicate rows inserted
    const summaryDup = await importArgoCsvSample({ csvText, maxRows: 15 });
    expect(summaryDup.importedCount).toBe(0);

    // S03-06 Historical replay lifecycle: create -> start -> pause -> resume -> step -> complete
    const session = await createReplaySession({
      datasetId: "ArgoFloats",
      datasetImportId: summary.importId,
      speedMultiplier: 10,
    });
    expect(session.status).toBe("created");
    expect(session.total_records).toBeGreaterThan(0);

    const started = await transitionReplaySession(session.id, "start");
    expect(started?.status).toBe("running");

    const paused = await transitionReplaySession(session.id, "pause");
    expect(paused?.status).toBe("paused");

    const resumed = await transitionReplaySession(session.id, "resume");
    expect(resumed?.status).toBe("running");

    const step1 = await stepReplaySession(session.id, 5);
    expect(step1.replayedNow).toBe(5);

    const replayedRows = await dbQuery<any>(
      ***REMOVED***SELECT source_origin, acquisition_mode, observed_at, replayed_at, ml_ready
       FROM sensor_readings WHERE replay_session_id = $1***REMOVED***,
      [session.id]
    );
    expect(replayedRows.length).toBe(5);
    for (const r of replayedRows) {
      expect(r.source_origin).toBe("OBSERVED");
      expect(r.acquisition_mode).toBe("HISTORICAL_REPLAY");
      expect(r.replayed_at).toBeTruthy();
      expect(new Date(r.observed_at).toISOString()).toContain("2025-01-01");
      expect(Boolean(r.ml_ready)).toBe(false);
    }

    const stopped = await transitionReplaySession(session.id, "stop");
    expect(stopped?.status).toBe("stopped");
  });
});

describe("S03-05: Deterministic Environmental Scenario Engine", () => {
  it("generates deterministic reproducible outputs for all 8 required scenarios", () => {
    expect(SCENARIO_IDS.length).toBe(8);
    for (const id of SCENARIO_IDS) {
      const a = generateScenarioSteps(id, { seed: 123, steps: 4 });
      const b = generateScenarioSteps(id, { seed: 123, steps: 4 });
      expect(a).toEqual(b);
      expect(a.length).toBe(4);
    }
    const disconn = generateScenarioSteps("sensor_disconnection", { steps: 4 });
    expect(disconn[1].transmit).toBe(false);
    expect(disconn[2].transmit).toBe(false);
    expect(disconn[3].transmit).toBe(true);

    const missing = generateScenarioSteps("missing_measurements", { steps: 2 });
    expect(missing[0].ph).toBeNull();
    expect(missing[0].turbidity).toBeNull();

    const dup = generateScenarioSteps("duplicate_transmission", { steps: 2 });
    expect(dup[1].readingId).toBe(dup[0].readingId);
    expect(dup[1].duplicateOfPrevious).toBe(true);
  });
});

describe("S03-04: Configurable Virtual Sensor Network Simulator CLI", () => {
  it("supports 10-device dev and 100-device initial-prod dry runs with clean exit", () => {
    const simPath = path.resolve(__dirname, "..", "..", "..", "ml", "simulate_live_data.py");
    const pyBin = process.platform === "win32" ? "python" : "python3";

    const out10 = execFileSync(pyBin, [
      simPath, "--devices", "10", "--interval", "30", "--max-ticks", "1", "--seed", "42", "--dry-run",
    ], { encoding: "utf8" });
    expect(out10).toContain('"devices": 10');
    expect(out10).toContain('"sent": 10');

    const out100 = execFileSync(pyBin, [
      simPath, "--devices", "100", "--interval", "30", "--max-ticks", "1", "--seed", "42", "--dry-run",
    ], { encoding: "utf8" });
    expect(out100).toContain('"devices": 100');
    expect(out100).toContain('"sent": 100');
  });
});

describe("S03-08: Datasets & Sensors Provenance API", () => {
  it("exposes adapters, scenarios, imports, and sensor provenance over HTTP", async () => {
    const adaptersRes = await request(app).get("/api/datasets/adapters");
    expect(adaptersRes.status).toBe(200);
    expect(adaptersRes.body.adapters.length).toBeGreaterThanOrEqual(4);

    const scenariosRes = await request(app).get("/api/datasets/scenarios");
    expect(scenariosRes.status).toBe(200);
    expect(scenariosRes.body.scenarios.length).toBe(8);

    const sensorsRes = await request(app).get("/api/sensors");
    expect(sensorsRes.status).toBe(200);
    expect(Array.isArray(sensorsRes.body.sensors)).toBe(true);
  });
});
