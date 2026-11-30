import { Router } from "express";
import { dbQuery, dbQueryOne, toBool } from "../db/adapter";
import { requireAuth } from "../lib/authMiddleware";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

router.get("/overview", requireAuth, async (req, res) => {
  try {
    const pollutionCount = await dbQueryOne<any>("SELECT COUNT(*) as count FROM pollution_events WHERE status = 'active'");
    const speciesCount = await dbQueryOne<any>("SELECT COUNT(*) as count FROM species");
    const sensorsCount = await dbQueryOne<any>("SELECT COUNT(*) as count FROM sensors WHERE online = TRUE");
    const alertsCount = await dbQueryOne<any>("SELECT COUNT(*) as count FROM alerts WHERE resolved = FALSE");
    const dronesActive = await dbQueryOne<any>("SELECT COUNT(*) as count FROM drones WHERE status = 'active'");

    const pollutionRows = await dbQuery<any>("SELECT severity FROM pollution_events WHERE status = 'active'");
    const speciesRows = await dbQuery<any>("SELECT conservation, population_trend FROM species");
    const sensorRows = await dbQuery<any>("SELECT online, last_reading_json FROM sensors");

    const avgSeverity = pollutionRows.length > 0
      ? pollutionRows.reduce((s: number, r: any) => s ***REMOVED*** r.severity, 0) / pollutionRows.length
      : 0;
    const pollutionScore = Math.max(0, 100 - avgSeverity * 10);

    const statusWeight: Record<string, number> = { stable: 1, vulnerable: 0.6, endangered: 0.3 };
    const bioScore = speciesRows.length > 0
      ? speciesRows.reduce((s: number, r: any) => {
          const base = statusWeight[r.conservation] ?? 0.5;
          const adj = r.population_trend === "increasing" ? 0.1 : r.population_trend === "decreasing" ? -0.1 : 0;
          return s ***REMOVED*** Math.max(0, Math.min(100, (base ***REMOVED*** adj) * 100));
        }, 0) / speciesRows.length
      : 100;

    const onlineRatio = sensorRows.length > 0
      ? sensorRows.filter((r: any) => toBool(r.online)).length / sensorRows.length
      : 1;

    const oceanHealth = Math.round(pollutionScore * 0.3 ***REMOVED*** bioScore * 0.3 ***REMOVED*** onlineRatio * 100 * 0.4);

    return res.json({
      oceanHealth,
      pollutionHotspots: Number(pollutionCount?.count ?? 0),
      speciesTracked: Number(speciesCount?.count ?? 0),
      sensorsOnline: Number(sensorsCount?.count ?? 0),
      alerts: Number(alertsCount?.count ?? 0),
      dronesActive: Number(dronesActive?.count ?? 0),
      // Provenance note: these counts are live SQL aggregates over rows that
      // were inserted by the seed script (demo data). The queries are real;
      // the underlying measurements are not from the ocean.
      dataProvenance: "demo_seed",
    });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

export default router;
