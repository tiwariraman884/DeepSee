import { Router } from "express";
import { dbQuery, dbQueryOne } from "../db/adapter";
import { execFile } from "child_process";
import path from "path";
import { getPythonBin } from "../lib/python";
import { requireAuth } from "../lib/authMiddleware";
import { validate } from "../lib/validate";
import { pollutionForecastSchema } from "../lib/validation";
import { mlServiceEnabled, mlServicePost } from "../lib/mlService";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

const VALID_TYPES = ["plastic", "oil_spill", "chemical", "ghost_net", "illegal_dumping"];

function severityRange(query: string): { min: number; max: number } | null {
  const n = Number(query);
  if (!Number.isNaN(n)) return { min: n, max: n };
  if (query === "low") return { min: 1, max: 3 };
  if (query === "medium") return { min: 4, max: 6 };
  if (query === "high") return { min: 7, max: 8 };
  if (query === "critical") return { min: 9, max: 10 };
  return null;
}

router.get("/", requireAuth, async (req, res) => {
  const type = req.query.type as string;
  const severity = req.query.severity as string;
  const region = req.query.region as string;
  const status = req.query.status as string;
  const limit = Math.min(Number(req.query.limit) || 200, 1000);

  let query = ***REMOVED***SELECT * FROM pollution_events WHERE 1=1***REMOVED***;
  const params: any[] = [];
  let idx = 1;

  if (type && type !== "all") {
    if (!VALID_TYPES.includes(type)) return res.status(400).json({ error: "Invalid pollution type" });
    query ***REMOVED***= ***REMOVED*** AND type = $${idx***REMOVED******REMOVED***}***REMOVED***;
    params.push(type);
  }

  if (severity && severity !== "all") {
    const range = severityRange(severity);
    if (!range) return res.status(400).json({ error: "Invalid severity" });
    query ***REMOVED***= ***REMOVED*** AND severity >= $${idx***REMOVED******REMOVED***} AND severity <= $${idx***REMOVED******REMOVED***}***REMOVED***;
    params.push(range.min, range.max);
  }

  if (region && region !== "all") {
    query ***REMOVED***= ***REMOVED*** AND region = $${idx***REMOVED******REMOVED***}***REMOVED***;
    params.push(region);
  }

  if (status && status !== "all") {
    query ***REMOVED***= ***REMOVED*** AND status = $${idx***REMOVED******REMOVED***}***REMOVED***;
    params.push(status);
  }

  query ***REMOVED***= ***REMOVED*** ORDER BY detected_at DESC LIMIT $${idx***REMOVED******REMOVED***}***REMOVED***;
  params.push(limit);

  try {
    const rows = await dbQuery<any>(query, params);
    const mapped = rows.map((r) => ({
      id: r.id, name: r.name, type: r.type,
      latitude: r.latitude, longitude: r.longitude,
      severity: r.severity, concentration: r.concentration,
      affectedArea: r.affected_area, region: r.region,
      detectedAt: r.detected_at, trend: r.trend, status: r.status,
    }));
    return res.json({ pollution: mapped, total: mapped.length });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const row = await dbQueryOne<any>("SELECT * FROM pollution_events WHERE id = $1", [req.params.id]);
    if (!row) return res.status(404).json({ error: "Not found" });
    const mapped = {
      id: row.id, name: row.name, type: row.type,
      latitude: row.latitude, longitude: row.longitude,
      severity: row.severity, concentration: row.concentration,
      affectedArea: row.affected_area, region: row.region,
      detectedAt: row.detected_at, trend: row.trend, status: row.status,
    };
    return res.json({ event: mapped });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

router.post("/forecast", requireAuth, validate(pollutionForecastSchema), async (req, res) => {
  const { severity, trend, name } = req.body;

  const mlDir = path.join(process.cwd(), "..", "ml");
  const scriptPath = path.join(mlDir, "forecast_spread.py");

  const inputData = { severity, trend, name };

  // Every response from this endpoint is labelled. The model behind it is a
  // Ridge polynomial regression trained on 500 randomly generated rows using
  // (severity, trend sign, hour) only — it has no currents, wind, bathymetry or
  // temperature input and therefore cannot model physical transport. Clients
  // must not present it as a pollution-spread forecast.
  const ILLUSTRATIVE = {
    kind: "illustrative_projection",
    isIllustrative: true,
    notAPhysicalForecast: true,
    disclosure:
      "Illustrative severity projection from a synthetic-data regression model. " ***REMOVED***
      "Not an oceanographic transport forecast and not a prediction of real spill movement.",
    inputsUsed: ["severity", "trend", "hour"],
    inputsNotUsed: ["currents", "wind", "bathymetry", "water_temperature", "location"],
  };

  if (mlServiceEnabled()) {
    try {
      const forecast = await mlServicePost<any>("/forecast", inputData, 20000);
      return res.json({ ...forecast, ...ILLUSTRATIVE });
    } catch (err: any) {
      console.warn("[ML Forecast] Service error:", err?.message);
      return res.status(502).json({ error: "ML forecast service unavailable" });
    }
  }

  execFile(getPythonBin(), [scriptPath, JSON.stringify(inputData)], { cwd: mlDir, timeout: 20_000 }, (error, stdout, stderr) => {
    if (error) {
      // Python stderr can contain absolute paths and a traceback — log it, do
      // not ship it to the caller.
      console.error("[ML Forecast] Error:", stderr || error.message);
      return res.status(502).json({ error: "Forecast model unavailable" });
    }
    try {
      const result = JSON.parse(stdout.trim());
      if (result?.status === "error") {
        return res.status(502).json({ error: "Forecast model failed" });
      }
      return res.json({ ...result, ...ILLUSTRATIVE });
    } catch {
      return res.status(502).json({ error: "Invalid response from model" });
    }
  });
});

export default router;
