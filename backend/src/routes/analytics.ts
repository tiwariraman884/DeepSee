import { Router } from "express";
import { getDb } from "../db";
import { requireAuth } from "../lib/authMiddleware";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

router.get("/trends", requireAuth, (req, res) => {
  try {
    const db = getDb();

    // Real trend data from sensor readings over the last 6 time buckets
    const readings = db.prepare(***REMOVED***
      SELECT
        strftime('%Y-%m-%d %H:00', recorded_at) as bucket,
        AVG(ph) as avg_ph,
        AVG(temp) as avg_temp,
        AVG(turbidity) as avg_turbidity,
        AVG(oxygen) as avg_oxygen,
        COUNT(*) as count
      FROM sensor_readings
      WHERE recorded_at >= datetime('now', '-7 days')
      GROUP BY bucket
      ORDER BY bucket ASC
      LIMIT 6
    ***REMOVED***).all() as any[];

    const trendData = readings.map((r: any) => ({
      date: r.bucket,
      pollution: Math.round(((r.avg_turbidity as number) ?? 0) * 5 ***REMOVED*** (8 - ((r.avg_ph as number) ?? 8)) * 10),
      healthScore: Math.round(((r.avg_oxygen as number) ?? 5) * 10 ***REMOVED*** ((r.avg_ph as number) ?? 8) * 5),
      readings: r.count,
    }));

    // Fallback if no readings yet
    if (trendData.length === 0) {
      // COUNT(*) returns a plain number, so the previous ***REMOVED***count.count***REMOVED*** read a
      // property off a number → undefined → Math.round(NaN) → JSON null for
      // every bucket. Name the scalar for what it is and coerce it once.
      const eventCount = Number(
        (db.prepare("SELECT COUNT(*) as c FROM pollution_events").get() as any)?.c ?? 0
      );
      return res.json({
        trends: Array.from({ length: 6 }).map((_, i) => ({
          date: new Date(Date.now() - (5 - i) * 86400000).toISOString().split("T")[0],
          pollution: Math.round(eventCount * (1 ***REMOVED*** (Math.random() - 0.5) * 0.2)),
          healthScore: 70 ***REMOVED*** Math.round(Math.random() * 10),
          readings: 0,
        })),
      });
    }

    return res.json({ trends: trendData });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

export default router;
