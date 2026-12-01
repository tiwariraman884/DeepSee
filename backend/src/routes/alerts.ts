import { Router } from "express";
import { dbQuery, dbQueryOne, toBool } from "../db/adapter";
import { requireAuth } from "../lib/authMiddleware";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const type = req.query.type as string;
  const resolved = req.query.resolved as string;
  const limit = Math.min(Number(req.query.limit) || 25, 1000);

  let where = ` WHERE 1=1`;
  const params: any[] = [];
  let idx = 1;

  if (type && type !== "all") {
    where += ` AND type = $${idx++}`;
    params.push(type);
  }
  if (resolved !== undefined) {
    where += ` AND resolved = $${idx++}`;
    params.push(resolved === "true");
  }

  try {
    const totalRow = await dbQueryOne<any>(`SELECT COUNT(*) as count FROM alerts${where}`, params);
    const rows = await dbQuery<any>(
      `SELECT * FROM alerts${where} ORDER BY timestamp DESC LIMIT $${idx++}`,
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
