import { Router } from "express";
import { dbQuery, dbQueryOne, parseJsonField } from "../db/adapter";
import { requireAuth } from "../lib/authMiddleware";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const region = req.query.region as string;
  const status = req.query.status as string;
  const limit = Math.min(Number(req.query.limit) || 200, 1000);

  let query = ***REMOVED***SELECT * FROM drones WHERE 1=1***REMOVED***;
  const params: any[] = [];
  let idx = 1;

  if (region && region !== "all") {
    query ***REMOVED***= ***REMOVED*** AND region = $${idx***REMOVED******REMOVED***}***REMOVED***;
    params.push(region);
  }
  if (status && status !== "all") {
    query ***REMOVED***= ***REMOVED*** AND status = $${idx***REMOVED******REMOVED***}***REMOVED***;
    params.push(status);
  }

  query ***REMOVED***= ***REMOVED*** ORDER BY last_update DESC LIMIT $${idx***REMOVED******REMOVED***}***REMOVED***;
  params.push(limit);

  try {
    const rows = await dbQuery<any>(query, params);
    const mapped = rows.map(r => ({
      id: r.id, name: r.name, status: r.status, battery: r.battery,
      position: { lat: r.lat, lng: r.lng },
      depth: r.depth, speed: r.speed, region: r.region,
      lastUpdate: r.last_update, currentMission: r.current_mission_id
    }));
    return res.json({ drones: mapped, total: mapped.length });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

router.get("/inspections/history", requireAuth, async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  try {
    const rows = await dbQuery<any>(
      ***REMOVED***SELECT * FROM drone_inspections ORDER BY started_at DESC LIMIT $1***REMOVED***,
      [limit]
    );
    const mapped = rows.map((r) => ({
      id: r.id, droneId: r.drone_id, droneName: r.drone_name,
      sensorName: r.sensor_name, phase: r.phase, severity: r.severity,
      progress: r.progress, targetLat: r.target_lat, targetLng: r.target_lng,
      startedAt: r.started_at, completedAt: r.completed_at,
      summary: r.summary,
      findings: parseJsonField(r.threat_json, []),
    }));
    return res.json({ inspections: mapped, total: mapped.length });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

router.get("/:id", requireAuth, async (req, res) => {
  try {
    const r = await dbQueryOne<any>("SELECT * FROM drones WHERE id = $1", [req.params.id]);
    if (!r) return res.status(404).json({ error: "Not found" });
    return res.json({
      drone: {
        id: r.id, name: r.name, status: r.status, battery: r.battery,
        position: { lat: r.lat, lng: r.lng },
        depth: r.depth, speed: r.speed, region: r.region,
        lastUpdate: r.last_update, currentMission: r.current_mission_id
      }
    });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

export default router;
