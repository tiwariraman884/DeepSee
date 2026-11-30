/**
 * S03 — Scientific Datasets, Adapters, Scenarios & Historical Replay API
 */
import { Router } from "express";
import { dbQuery, parseJsonField } from "../db/adapter";
import { requireAuth, requireAdmin } from "../lib/authMiddleware";
import { listAdapterDescriptors } from "../lib/dataAdapters/registry";
import { importArgoCsvSample, importNoaaNerrsCsvSample } from "../lib/dataAdapters/importer";
import {
  SCENARIO_CATALOG,
  SCENARIO_IDS,
  DATA_INFORMED_STATION_BASELINES,
  DataInformedStationId,
  generateScenarioSteps,
  generateDataInformedScenarioSteps,
  ScenarioId,
} from "../lib/simulation/scenarioEngine";
import {
  createReplaySession,
  getReplaySession,
  listReplaySessions,
  stepReplaySession,
  transitionReplaySession,
} from "../lib/simulation/replayEngine";
import { internalServerError } from "../lib/httpErrors";
import { recordAuditEvent } from "../lib/auditLog";

const ALLOWED_SCIENTIFIC_HOSTS = new Set([
  "erddap.ifremer.fr",
  "www.ndbc.noaa.gov",
  "www.ncei.noaa.gov",
  "www.nerrsdata.org",
  "cdmo.baruch.sc.edu",
]);

function validateScientificSourceUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:") {
    throw new Error("Scientific dataset sourceUrl must use HTTPS");
  }
  if (!ALLOWED_SCIENTIFIC_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(***REMOVED***Untrusted scientific dataset host: ${parsed.hostname}***REMOVED***);
  }
  return parsed.toString();
}

const router = Router();

router.get("/adapters", requireAuth, (_req, res) => {
  res.json({ adapters: listAdapterDescriptors() });
});

router.get("/scenarios", requireAuth, (_req, res) => {
  res.json({
    scenarios: Object.values(SCENARIO_CATALOG),
    dataInformedBaselines: DATA_INFORMED_STATION_BASELINES,
  });
});

router.post("/scenarios/:id/preview", requireAuth, (req, res) => {
  const id = req.params.id as ScenarioId;
  if (!SCENARIO_IDS.includes(id)) {
    return res.status(404).json({ error: ***REMOVED***Unknown scenario: ${id}***REMOVED*** });
  }
  const mode = req.body?.mode === "data_informed" ? "data_informed" : "deterministic";
  const opts = {
    deviceId: typeof req.body?.deviceId === "string" ? req.body.deviceId : undefined,
    seed: typeof req.body?.seed === "number" ? req.body.seed : undefined,
    steps: typeof req.body?.steps === "number" ? Math.min(20, Math.max(1, req.body.steps)) : undefined,
  };
  const steps =
    mode === "data_informed"
      ? generateDataInformedScenarioSteps(id, {
          ...opts,
          stationId: typeof req.body?.stationId === "string" ? (req.body.stationId as DataInformedStationId) : undefined,
        })
      : generateScenarioSteps(id, opts);
  return res.json({ scenario: SCENARIO_CATALOG[id], mode, steps });
});

router.get("/summary", requireAuth, async (_req, res) => {
  try {
    const stations = await dbQuery<any>(
      ***REMOVED***SELECT sensor_id,
              dataset_id,
              source_provider,
              COUNT(*) AS total_count,
              SUM(CASE WHEN ml_ready THEN 1 ELSE 0 END) AS ml_ready_count,
              MIN(observed_at) AS min_observed_at,
              MAX(observed_at) AS max_observed_at
       FROM sensor_readings
       WHERE acquisition_mode = 'SCIENTIFIC_IMPORT'
       GROUP BY sensor_id, dataset_id, source_provider
       ORDER BY dataset_id ASC, sensor_id ASC***REMOVED***
    );
    return res.json({ stations });
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.get("/stations/geo", requireAuth, async (_req, res) => {
  try {
    const dbRows = await dbQuery<any>(
      ***REMOVED***SELECT DISTINCT ON (sensor_id)
              sensor_id, dataset_id, source_provider, observed_at,
              lat, lng, temp, ph, salinity, oxygen, turbidity,
              ml_ready, missing_features, quality_flags
       FROM sensor_readings
       WHERE acquisition_mode = 'SCIENTIFIC_IMPORT' AND lat IS NOT NULL AND lng IS NOT NULL
       ORDER BY sensor_id, observed_at DESC***REMOVED***
    ).catch(() => [] as any[]);

    // Baseline catalog metadata when DB has not yet been seeded with scientific imports
    const catalogFallback = [
      {
        stationId: "noaa_apaebwq",
        stationName: "East Bay Bottom (Apalachicola Bay NERR, FL)",
        provider: "noaa_nerrs_swmp",
        datasetId: "NERRS-SWMP-2025-10",
        lat: 29.7858,
        lng: -84.8752,
        observedAt: "2025-10-30T23:45:00-05:00",
        acquisitionMode: "HISTORICAL_OBSERVATION",
        measurements: { temperature: 25.2, ph: 8.0, salinity: 25.35, oxygen: 6.6, turbidity: 6.0 },
        units: { temperature: "degC", ph: "pH", salinity: "PSU", oxygen: "mg/L", turbidity: "FNU/NTU" },
        qualityStatus: "QAQC_PROVISIONAL_PLUS (baseline summary)",
        missingFeatures: [],
        mlReady: true,
        isCatalogFallback: true,
      },
      {
        stationId: "noaa_elksmwq",
        stationName: "South Marsh (Elkhorn Slough NERR, CA)",
        provider: "noaa_nerrs_swmp",
        datasetId: "NERRS-SWMP-2025-10",
        lat: 36.8179,
        lng: -121.7394,
        observedAt: "2025-10-30T23:45:00-08:00",
        acquisitionMode: "HISTORICAL_OBSERVATION",
        measurements: { temperature: 17.6, ph: 8.1, salinity: 34.6, oxygen: 7.0, turbidity: 6.0 },
        units: { temperature: "degC", ph: "pH", salinity: "PSU", oxygen: "mg/L", turbidity: "FNU/NTU" },
        qualityStatus: "QAQC_PROVISIONAL_PLUS (baseline summary)",
        missingFeatures: [],
        mlReady: true,
        isCatalogFallback: true,
      },
      {
        stationId: "noaa_pdbbywq",
        stationName: "Bayview Channel (Padilla Bay NERR, WA)",
        provider: "noaa_nerrs_swmp",
        datasetId: "NERRS-SWMP-2025-10",
        lat: 48.496139,
        lng: -122.502114,
        observedAt: "2025-10-30T23:45:00-08:00",
        acquisitionMode: "HISTORICAL_OBSERVATION",
        measurements: { temperature: 11.3, ph: 7.7, salinity: 30.4, oxygen: 7.6, turbidity: 2.0 },
        units: { temperature: "degC", ph: "pH", salinity: "PSU", oxygen: "mg/L", turbidity: "FNU/NTU" },
        qualityStatus: "QAQC_PROVISIONAL_PLUS (baseline summary)",
        missingFeatures: [],
        mlReady: true,
        isCatalogFallback: true,
      },
      {
        stationId: "argo_6902899",
        stationName: "Argo Float 6902899 (Core Profile Sample)",
        provider: "argo_gdac_ifremer",
        datasetId: "ArgoFloats",
        lat: 59.895,
        lng: -54.212,
        observedAt: "2025-01-01T00:00:00Z",
        acquisitionMode: "HISTORICAL_OBSERVATION",
        measurements: { temperature: 8.85, ph: null, salinity: null, oxygen: null, turbidity: null },
        units: { temperature: "degC", ph: "pH", salinity: "PSU", oxygen: "mg/L", turbidity: "NTU" },
        qualityStatus: "ARGO_QC_1 (partial channels)",
        missingFeatures: ["ph", "salinity", "oxygen", "turbidity"],
        mlReady: false,
        isCatalogFallback: true,
      },
    ];

    const stations =
      dbRows.length > 0
        ? dbRows.map((r) => ({
            stationId: r.sensor_id,
            stationName: r.sensor_id,
            provider: r.source_provider,
            datasetId: r.dataset_id,
            lat: Number(r.lat),
            lng: Number(r.lng),
            observedAt: r.observed_at,
            acquisitionMode: "HISTORICAL_OBSERVATION",
            measurements: {
              temperature: r.temp,
              ph: r.ph,
              salinity: r.salinity,
              oxygen: r.oxygen,
              turbidity: r.turbidity,
            },
            units: { temperature: "degC", ph: "pH", salinity: "PSU", oxygen: "mg/L", turbidity: "FNU/NTU" },
            qualityStatus: "IMPORTED_OBSERVED",
            missingFeatures: parseJsonField(r.missing_features, []),
            mlReady: Boolean(r.ml_ready),
            isCatalogFallback: false,
          }))
        : catalogFallback;

    return res.json({ stations });
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.get("/imports", requireAuth, async (_req, res) => {
  try {
    const rows = await dbQuery<any>(***REMOVED***SELECT * FROM dataset_imports ORDER BY retrieved_at DESC LIMIT 50***REMOVED***);
    return res.json({
      imports: rows.map((r) => ({
        ...r,
        variables: parseJsonField(r.variables_json, []),
        missingVariables: parseJsonField(r.missing_vars_json, []),
        metadata: parseJsonField(r.metadata_json, {}),
      })),
    });
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.post("/import/argo", requireAdmin, async (req, res) => {
  try {
    const csvText = typeof req.body?.csvText === "string" ? req.body.csvText : "";
    if (!csvText.trim()) {
      return res.status(400).json({ error: "csvText is required" });
    }
    if (csvText.length > 2_000_000) {
      return res.status(413).json({ error: "csvText exceeds 2 MB import limit" });
    }
    let validatedUrl: string | undefined;
    if (typeof req.body?.sourceUrl === "string" && req.body.sourceUrl.trim()) {
      try {
        validatedUrl = validateScientificSourceUrl(req.body.sourceUrl.trim());
      } catch (urlErr: any) {
        return res.status(400).json({ error: urlErr?.message ?? "Invalid sourceUrl" });
      }
    }
    const maxRows = typeof req.body?.maxRows === "number" ? Math.min(200, Math.max(1, req.body.maxRows)) : 50;
    const summary = await importArgoCsvSample({
      csvText,
      sourceUrl: validatedUrl,
      datasetVersion: typeof req.body?.datasetVersion === "string" ? req.body.datasetVersion : undefined,
      maxRows,
    });
    await recordAuditEvent({
      actorId: (req as any).user?.id,
      actorType: "admin",
      action: "dataset.import",
      targetType: "dataset_import",
      targetId: summary.importId,
      outcome: "success",
      metadata: { provider: summary.provider, datasetId: summary.datasetId, importedCount: summary.importedCount },
    });
    return res.status(201).json({ import: summary });
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.post("/import/noaa", requireAdmin, async (req, res) => {
  try {
    const csvText = typeof req.body?.csvText === "string" ? req.body.csvText : "";
    if (!csvText.trim()) {
      return res.status(400).json({ error: "csvText is required" });
    }
    if (csvText.length > 2_000_000) {
      return res.status(413).json({ error: "csvText exceeds 2 MB import limit" });
    }
    let validatedUrl: string | undefined;
    if (typeof req.body?.sourceUrl === "string" && req.body.sourceUrl.trim()) {
      try {
        validatedUrl = validateScientificSourceUrl(req.body.sourceUrl.trim());
      } catch (urlErr: any) {
        return res.status(400).json({ error: urlErr?.message ?? "Invalid sourceUrl" });
      }
    }
    const maxRows = typeof req.body?.maxRows === "number" ? Math.min(3000, Math.max(1, req.body.maxRows)) : 500;
    const summary = await importNoaaNerrsCsvSample({
      csvText,
      sourceUrl: validatedUrl,
      datasetVersion: typeof req.body?.datasetVersion === "string" ? req.body.datasetVersion : undefined,
      maxRows,
    });
    await recordAuditEvent({
      actorId: (req as any).user?.id,
      actorType: "admin",
      action: "dataset.import",
      targetType: "dataset_import",
      targetId: summary.importId,
      outcome: "success",
      metadata: { provider: summary.provider, datasetId: summary.datasetId, importedCount: summary.importedCount },
    });
    return res.status(201).json({ import: summary });
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.get("/replay", requireAuth, async (_req, res) => {
  try {
    const sessions = await listReplaySessions();
    return res.json({ sessions });
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.post("/replay", requireAdmin, async (req, res) => {
  try {
    const datasetId = typeof req.body?.datasetId === "string" ? req.body.datasetId : "ArgoFloats";
    const speedMultiplier = typeof req.body?.speedMultiplier === "number" ? req.body.speedMultiplier : 10;
    const session = await createReplaySession({
      datasetId,
      datasetImportId: typeof req.body?.datasetImportId === "string" ? req.body.datasetImportId : null,
      scenarioId: typeof req.body?.scenarioId === "string" ? req.body.scenarioId : undefined,
      stationId: typeof req.body?.stationId === "string" ? req.body.stationId : null,
      speedMultiplier,
    });
    return res.status(201).json({ session });
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.post("/replay/:id/step", requireAdmin, async (req, res) => {
  try {
    const batchSize = typeof req.body?.batchSize === "number" ? req.body.batchSize : 5;
    const result = await stepReplaySession(String(req.params.id), batchSize);
    return res.json(result);
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.post("/replay/:id/:action", requireAdmin, async (req, res) => {
  try {
    const action = String(req.params.action);
    if (!["start", "pause", "resume", "stop"].includes(action)) {
      return res.status(400).json({ error: ***REMOVED***Unsupported replay action: ${action}***REMOVED*** });
    }
    const session = await transitionReplaySession(
      String(req.params.id),
      action as "start" | "pause" | "resume" | "stop"
    );
    if (!session) return res.status(404).json({ error: "Replay session not found" });
    await recordAuditEvent({
      actorId: (req as any).user?.id,
      actorType: "admin",
      action: ***REMOVED***replay.${action}***REMOVED***,
      targetType: "replay_session",
      targetId: session.id,
      outcome: "success",
      metadata: { status: session.status, datasetId: session.dataset_id },
    });
    return res.json({ session });
  } catch (err) {
    return internalServerError(res, err);
  }
});

export default router;
