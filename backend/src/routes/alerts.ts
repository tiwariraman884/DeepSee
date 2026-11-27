import { Router } from "express";
import { getDb } from "../db";
import { requireAuth } from "../lib/authMiddleware";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

router.get("/", requireAuth, (req, res) => {
  const type = req.query.type as string;
  const resolved = req.query.resolved as string;
  const limit = Math.min(Number(req.query.limit) || 25, 1000);

  let where = ***REMOVED*** WHERE 1=1***REMOVED***;
  const params: any[] = [];

  if (type && type !== "all") {
    where ***REMOVED***= ***REMOVED*** AND type = ?***REMOVED***;
    params.push(type);
  }
  if (resolved !== undefined) {
    where ***REMOVED***= ***REMOVED*** AND resolved = ?***REMOVED***;
    params.push(resolved === "true" ? 1 : 0);
  }

  try {
    const db = getDb();
    const totalRow = db.prepare(***REMOVED***SELECT COUNT(*) as count FROM alerts${where}***REMOVED***).get(...params) as any;
    const rows = db
      .prepare(***REMOVED***SELECT * FROM alerts${where} ORDER BY timestamp DESC LIMIT ?***REMOVED***)
      .all(...params, limit) as any[];
    const mapped = rows.map(r => ({
      id: r.id, type: r.type, message: r.message,
      location: r.location, timestamp: r.timestamp,
      read: r.read === 1, resolved: r.resolved === 1,
      category: r.category, relatedEntity: r.related_entity,
      createdAt: r.created_at
    }));
    return res.json({ alerts: mapped, total: totalRow.count, limit, returned: mapped.length });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

export default router;
