import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import datasetsRoutes from "../routes/datasets";
import { NoaaNerrsAdapter, parseNoaaNerrsCsvText, parseNerrsTimestampToUtcIso } from "../lib/dataAdapters/noaaNerrsAdapter";
import { importNoaaNerrsCsvSample } from "../lib/dataAdapters/importer";
import { generateDataInformedScenarioSteps, SCENARIO_IDS } from "../lib/simulation/scenarioEngine";
import { createReplaySession, stepReplaySession, transitionReplaySession } from "../lib/simulation/replayEngine";
import { dbQuery } from "../db/adapter";

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/datasets", datasetsRoutes);

const SAMPLE_NOAA_CSV = [
  "StationCode,DateTimeStamp,Temp,F_Temp,Sal,F_Sal,DO_mgl,F_DO_mgl,pH,F_pH,Turb,F_Turb,Depth,F_Depth,QAQC_Status",
  "apaebwq,10/01/2025 00:00,26.8,0,25.1,0,6.4,0,8.0,0,5.0,0,1.4,0,PP",
  "apaebwq,10/01/2025 00:15,26.7,1,25.2,-3,6.3,0,8.0,0,,,-2,1.4,0,PP",
  "apaebwq,10/01/2025 00:30,, -2,25.3,0,6.2,0,8.0,0,6.0,0,1.4,0,PP",
].join("\n");

describe("T05 NOAA NERRS Adapter, Replay & Data-Informed Simulation", () => {

  it("converts NERRS local standard timestamps to UTC ISO-8601 while retaining original", () => {
    expect(parseNerrsTimestampToUtcIso("10/01/2025 00:00", -5)).toBe("2025-10-01T05:00:00.000Z");
    expect(parseNerrsTimestampToUtcIso("10/01/2025 00:00", -8)).toBe("2025-10-01T08:00:00.000Z");
  });

  it("parses QAQC flags accurately and preserves missing/rejected channels as null", () => {
    const adapter = new NoaaNerrsAdapter();
    const rows = parseNoaaNerrsCsvText(SAMPLE_NOAA_CSV);
    expect(rows).toHaveLength(3);

    const r0 = adapter.parseAndNormalize(rows[0]);
    expect(r0.validation.valid).toBe(true);
    expect(r0.validation.mlReady).toBe(true);
    expect(r0.provenance.sourceOrigin).toBe("OBSERVED");
    expect(r0.provenance.lat).toBeCloseTo(29.7858, 3);
    expect(r0.provenance.lng).toBeCloseTo(-84.8752, 3);

    const r1 = adapter.parseAndNormalize(rows[1]);
    expect(r1.validation.valid).toBe(true);
    expect(r1.salinity).toBeNull(); // F_Sal = -3 rejected
    expect(r1.turbidity).toBeNull();
    expect(r1.validation.mlReady).toBe(false);
    expect(r1.validation.warnings.some((w) => w.includes("suspect"))).toBe(true);
  });

  it("imports NOAA CSV idempotently and replays with distinct replayed_at", async () => {
    const imp1 = await importNoaaNerrsCsvSample({ csvText: SAMPLE_NOAA_CSV, datasetVersion: "test-t05" });
    expect(imp1.importedCount).toBe(3);
    expect(imp1.mlReadyCount).toBe(1);

    // Second import of identical rows must not create duplicate logical readings
    const imp2 = await importNoaaNerrsCsvSample({ csvText: SAMPLE_NOAA_CSV, datasetVersion: "test-t05" });
    expect(imp2.importedCount).toBe(0);

    const session = await createReplaySession({
      datasetId: "NERRS-SWMP-2025-10",
      stationId: "noaa_apaebwq",
      speedMultiplier: 10,
    });
    expect(session.total_records).toBeGreaterThanOrEqual(3);

    const started = await transitionReplaySession(session.id, "start");
    expect(started?.status).toBe("running");

    const stepped = await stepReplaySession(session.id, 3);
    expect(stepped.replayedNow).toBe(3);

    const replayedRows = await dbQuery<any>(
      ***REMOVED***SELECT observed_at, replayed_at, source_origin, acquisition_mode
       FROM sensor_readings WHERE replay_session_id = $1***REMOVED***,
      [session.id]
    );
    expect(replayedRows).toHaveLength(3);
    expect(replayedRows[0].source_origin).toBe("OBSERVED");
    expect(replayedRows[0].acquisition_mode).toBe("HISTORICAL_REPLAY");
    expect(replayedRows[0].observed_at).not.toBe(replayedRows[0].replayed_at);
  });

  it("generates deterministic scientifically informed synthetic scenarios across all 8 scenario IDs", () => {
    for (const id of SCENARIO_IDS) {
      const a = generateDataInformedScenarioSteps(id, { stationId: "noaa_pdbbywq", seed: 123, steps: 3 });
      const b = generateDataInformedScenarioSteps(id, { stationId: "noaa_pdbbywq", seed: 123, steps: 3 });
      expect(a).toEqual(b);
      expect(a).toHaveLength(3);
      expect(a[0].sourceOrigin).toBe("SYNTHETIC");
      expect(a[0].baselineDatasetId).toBe("NERRS-SWMP-2025-10");
    }
  });

  it("enforces SSRF host allowlist on /api/datasets/import/noaa and serves /summary ***REMOVED*** data-informed preview", async () => {
    const ssrfRes = await request(app)
      .post("/api/datasets/import/noaa")
      .send({ csvText: SAMPLE_NOAA_CSV, sourceUrl: "http://169.254.169.254/latest/meta-data" });
    expect(ssrfRes.status).toBe(400);

    const sumRes = await request(app).get("/api/datasets/summary");
    expect(sumRes.status).toBe(200);
    expect(Array.isArray(sumRes.body.stations)).toBe(true);

    const prevRes = await request(app)
      .post("/api/datasets/scenarios/normal_environmental/preview")
      .send({ mode: "data_informed", stationId: "noaa_elksmwq", steps: 3 });
    expect(prevRes.status).toBe(200);
    expect(prevRes.body.mode).toBe("data_informed");
    expect(prevRes.body.steps).toHaveLength(3);
    expect(prevRes.body.steps[0].sourceOrigin).toBe("SYNTHETIC");
  });
});
