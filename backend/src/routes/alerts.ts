import { Router } from "express";
import { dbQuery, dbQueryOne, toBool } from "../db/adapter";
import { requireAuth } from "../lib/authMiddleware";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const type = req.query.type as string;
  const resolved = req.query.resolved as string;
  const limit = Math.min(Number(req.query.limit) || 25, 1000);

  let where = ***REMOVED*** WHERE 1=1***REMOVED***;
  const params: any[] = [];
  let idx = 1;

  if (type && type !== "all") {
    where ***REMOVED***= ***REMOVED*** AND type = $${idx***REMOVED******REMOVED***}***REMOVED***;
    params.push(type);
  }
  if (resolved !== undefined) {
    where ***REMOVED***= ***REMOVED*** AND resolved = $${idx***REMOVED******REMOVED***}***REMOVED***;
    params.push(resolved === "true");
  }

  try {
    const totalRow = await dbQueryOne<any>(***REMOVED***SELECT COUNT(*) as count FROM alerts${where}***REMOVED***, params);
    const rows = await dbQuery<any>(
      ***REMOVED***SELECT * FROM alerts${where} ORDER BY timestamp DESC LIMIT $${idx***REMOVED******REMOVED***}***REMOVED***,
      [...params, limit]
    );
    const mapped = rows.map(r => ({
      id: r.id, type: r.type, message: r.message,
      location: r.location, timestamp: r.timestamp,
      read: toBool(r.read), resolved: toBool(r.resolved),
      category: r.category, relatedEntity: r.related_entity,
      createdAt: r.created_at
    }));
    return res.json({ alerts: mapped, total: Number(totalRow?.count ?? 0), limit, returned: mapped.length });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

export default router;
