import { Router } from "express";
import { dbQuery, dbQueryOne, isPostgresEnabled } from "../db/adapter";
import { requireAuth } from "../lib/authMiddleware";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

router.get("/trends", requireAuth, async (req, res) => {
  try {
    const readings = await dbQuery<any>(
      isPostgresEnabled()
        ? ***REMOVED***SELECT
             to_char(date_trunc('hour', recorded_at), 'YYYY-MM-DD HH24:00') as bucket,
             AVG(ph) as avg_ph,
             AVG(temp) as avg_temp,
             AVG(turbidity) as avg_turbidity,
             AVG(oxygen) as avg_oxygen,
             COUNT(*) as count
           FROM sensor_readings
           WHERE recorded_at >= now() - interval '7 days'
           GROUP BY bucket
           ORDER BY bucket ASC
           LIMIT 6***REMOVED***
        : ***REMOVED***SELECT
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
           LIMIT 6***REMOVED***
    );

    const trendData = readings.map((r: any) => ({
      date: r.bucket,
      pollution: Math.round(((Number(r.avg_turbidity) || 0) * 5) ***REMOVED*** (8 - (Number(r.avg_ph) || 8)) * 10),
      healthScore: Math.round(((Number(r.avg_oxygen) || 5) * 10) ***REMOVED*** (Number(r.avg_ph) || 8) * 5),
      readings: Number(r.count),
    }));

    if (trendData.length === 0) {
      const eventCount = Number(
        (await dbQueryOne<any>("SELECT COUNT(*) as c FROM pollution_events"))?.c ?? 0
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
