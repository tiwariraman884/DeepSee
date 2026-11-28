import { Router } from "express";
import { dbQuery, parseJsonField } from "../db/adapter";
import { requireAuth } from "../lib/authMiddleware";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const status = req.query.status as string;
  const limit = Math.min(Number(req.query.limit) || 200, 1000);

  let query = ***REMOVED***SELECT * FROM missions WHERE 1=1***REMOVED***;
  const params: any[] = [];
  let idx = 1;

  if (status && status !== "all") {
    query ***REMOVED***= ***REMOVED*** AND status = $${idx***REMOVED******REMOVED***}***REMOVED***;
    params.push(status);
  }

  query ***REMOVED***= ***REMOVED*** ORDER BY started_at DESC LIMIT $${idx***REMOVED******REMOVED***}***REMOVED***;
  params.push(limit);

  try {
    const rows = await dbQuery<any>(query, params);
    const mapped = rows.map(r => ({
      id: r.id, droneId: r.drone_id, droneName: r.drone_name,
      name: r.name, status: r.status, progress: r.progress,
      route: parseJsonField(r.route_json, []),
      startedAt: r.started_at, objective: r.objective, coverage: r.coverage
    }));
    return res.json({ missions: mapped, total: mapped.length });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

export default router;
