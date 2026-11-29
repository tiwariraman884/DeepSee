import { Router } from "express";
import { dbQuery, dbQueryOne, parseJsonField } from "../db/adapter";
import { requireAuth } from "../lib/authMiddleware";
import { internalServerError } from "../lib/httpErrors";
import { recordAuditEvent } from "../lib/auditLog";
import {
  transitionMissionState,
  MissionNotFoundError,
  InvalidMissionTransitionError,
  type MissionState,
} from "../lib/missionLifecycle";
import { getDroneDispatcher } from "../lib/sensorPipeline";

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

router.get("/inspections/:id", requireAuth, async (req, res) => {
  try {
    const row = await dbQueryOne<any>("SELECT * FROM drone_inspections WHERE id = $1", [req.params.id]);
    if (!row) return res.status(404).json({ error: "Mission inspection not found" });
    return res.json({
      inspection: {
        id: row.id,
        droneId: row.drone_id,
        droneName: row.drone_name,
        alertId: row.alert_id,
        sensorId: row.sensor_id,
        sensorName: row.sensor_name,
        phase: row.phase,
        lifecycleState: row.lifecycle_state ?? row.phase,
        progress: row.progress,
        severity: row.severity,
        startedAt: row.started_at,
        completedAt: row.completed_at,
        authorizedBy: row.authorized_by ?? null,
        authorizedAt: row.authorized_at ?? null,
        cancelledBy: row.cancelled_by ?? null,
        cancelledAt: row.cancelled_at ?? null,
        cancelReason: row.cancel_reason ?? null,
        failureReason: row.failure_reason ?? null,
        correlationId: row.correlation_id ?? row.source_reading_id ?? null,
        transitionLog: parseJsonField(row.transition_log, []),
        simulation: true,
      },
    });
  } catch (err: any) {
    return internalServerError(res, err);
  }
});

async function handleMissionAction(req: any, res: any, toState: MissionState, actionName: string) {
  const user = req.user;
  if (!user || !["admin", "operator"].includes(user.role)) {
    await recordAuditEvent({
      actorId: user?.id ?? null,
      actorType: "user",
      action: ***REMOVED***mission.${actionName}***REMOVED***,
      targetType: "mission",
      targetId: String(req.params.id),
      outcome: "denied",
      metadata: { reason: "insufficient_role", role: user?.role ?? null },
    });
    return res.status(403).json({ error: "Operator or admin access required" });
  }

  const reason = typeof req.body?.reason === "string" ? req.body.reason.slice(0, 300) : null;
  const correlationId = typeof req.body?.correlationId === "string" ? req.body.correlationId.slice(0, 128) : null;

  try {
    const result = await transitionMissionState({
      inspectionId: String(req.params.id),
      toState,
      actorId: user.id,
      reason,
      correlationId,
    });
    const dispatcher = getDroneDispatcher();
    if ((toState === "cancelled" || toState === "failed") && dispatcher?.getActiveInspectionId() === result.inspectionId) {
      dispatcher.resetGuard();
    }
    await recordAuditEvent({
      actorId: user.id,
      actorType: user.role === "admin" ? "admin" : "user",
      action: ***REMOVED***mission.${actionName}***REMOVED***,
      targetType: "mission",
      targetId: result.inspectionId,
      outcome: "success",
      correlationId,
      metadata: { fromState: result.fromState, toState: result.toState, duplicate: result.duplicate, reason },
    });
    return res.json({ status: "ok", ...result, simulation: true });
  } catch (err: any) {
    if (err instanceof MissionNotFoundError) return res.status(404).json({ error: err.message });
    if (err instanceof InvalidMissionTransitionError) return res.status(409).json({ error: err.message });
    return internalServerError(res, err);
  }
}

router.post("/:id/authorize", requireAuth, (req, res) => handleMissionAction(req, res, "authorized", "authorize"));
router.post("/:id/cancel", requireAuth, (req, res) => handleMissionAction(req, res, "cancelled", "cancel"));
router.post("/:id/fail", requireAuth, (req, res) => handleMissionAction(req, res, "failed", "fail"));
router.post("/:id/retry", requireAuth, (req, res) => handleMissionAction(req, res, "planned", "retry"));

export default router;
