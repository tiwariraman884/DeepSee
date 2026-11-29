/**
 * Persistent Mission Lifecycle & Atomic Drone Reservation (S07-01, S07-02, S07-03, S07-06).
 * Uses existing ***REMOVED***drone_inspections***REMOVED*** and ***REMOVED***drones***REMOVED*** tables without duplicating entities.
 */
import { dbExecute, dbQuery, dbQueryOne, parseJsonField } from "../db/adapter";

export type MissionState =
  | "detected"
  | "planned"
  | "authorized"
  | "en_route"
  | "arrived"
  | "inspecting"
  | "report_ready"
  | "complete"
  | "cancelled"
  | "failed";

export const TERMINAL_MISSION_STATES = new Set<MissionState>(["complete", "cancelled", "failed"]);

export const ALLOWED_MISSION_TRANSITIONS: Record<MissionState, MissionState[]> = {
  detected: ["planned", "cancelled", "failed"],
  planned: ["authorized", "en_route", "cancelled", "failed"],
  authorized: ["en_route", "cancelled", "failed"],
  en_route: ["arrived", "cancelled", "failed"],
  arrived: ["inspecting", "cancelled", "failed"],
  inspecting: ["report_ready", "complete", "cancelled", "failed"],
  report_ready: ["complete", "failed"],
  complete: [],
  cancelled: [],
  failed: ["planned"], // explicit operator retry only
};

export class MissionNotFoundError extends Error {
  constructor(id: string) {
    super(***REMOVED***Mission '${id}' not found***REMOVED***);
    this.name = "MissionNotFoundError";
  }
}

export class InvalidMissionTransitionError extends Error {
  constructor(from: string, to: string) {
    super(***REMOVED***Invalid mission transition from '${from}' to '${to}'***REMOVED***);
    this.name = "InvalidMissionTransitionError";
  }
}

/**
 * Atomically reserve an idle simulated drone for a mission.
 * Returns true if reserved, false if another mission already reserved it.
 */
export async function reserveDroneAtomic(droneId: string, inspectionId: string): Promise<boolean> {
  const now = new Date().toISOString();
  const row = await dbQueryOne<{ id: string }>(
    ***REMOVED***UPDATE drones
        SET status = 'active', current_mission_id = $1, last_update = $2
      WHERE id = $3 AND status = 'idle'
      RETURNING id***REMOVED***,
    [inspectionId, now, droneId]
  );
  return Boolean(row?.id);
}

/** Release a simulated drone reservation back to idle. */
export async function releaseDroneReservation(droneId: string): Promise<void> {
  if (!droneId) return;
  await dbExecute(
    ***REMOVED***UPDATE drones SET status = 'idle', current_mission_id = NULL, last_update = $1 WHERE id = $2***REMOVED***,
    [new Date().toISOString(), droneId]
  );
}

export interface TransitionInput {
  inspectionId: string;
  toState: MissionState;
  actorId?: string | null;
  reason?: string | null;
  correlationId?: string | null;
}

export interface TransitionResult {
  inspectionId: string;
  fromState: MissionState;
  toState: MissionState;
  duplicate: boolean;
  droneId: string;
}

/**
 * Validate and persist a mission lifecycle transition, releasing the drone
 * reservation on terminal states.
 */
export async function transitionMissionState(input: TransitionInput): Promise<TransitionResult> {
  const row = await dbQueryOne<any>(
    ***REMOVED***SELECT id, drone_id, phase, lifecycle_state, transition_log
       FROM drone_inspections
      WHERE id = $1***REMOVED***,
    [input.inspectionId]
  );
  if (!row) throw new MissionNotFoundError(input.inspectionId);

  const current = (row.lifecycle_state || row.phase || "en_route") as MissionState;
  if (current === input.toState) {
    return {
      inspectionId: row.id,
      fromState: current,
      toState: input.toState,
      duplicate: true,
      droneId: row.drone_id,
    };
  }

  const allowed = ALLOWED_MISSION_TRANSITIONS[current] ?? [];
  if (!allowed.includes(input.toState)) {
    throw new InvalidMissionTransitionError(current, input.toState);
  }

  const now = new Date().toISOString();
  const log = parseJsonField<any[]>(row.transition_log, []);
  log.push({
    from: current,
    to: input.toState,
    actorId: input.actorId ?? "system",
    reason: input.reason ?? null,
    correlationId: input.correlationId ?? null,
    at: now,
  });

  const nextPhase =
    input.toState === "en_route" ||
    input.toState === "arrived" ||
    input.toState === "inspecting" ||
    input.toState === "complete"
      ? input.toState
      : row.phase;

  await dbExecute(
    ***REMOVED***UPDATE drone_inspections
        SET lifecycle_state = $1,
            phase = $2,
            authorized_by = COALESCE($3, authorized_by),
            authorized_at = COALESCE($4, authorized_at),
            cancelled_by = COALESCE($5, cancelled_by),
            cancelled_at = COALESCE($6, cancelled_at),
            cancel_reason = COALESCE($7, cancel_reason),
            failure_reason = COALESCE($8, failure_reason),
            correlation_id = COALESCE($9, correlation_id),
            transition_log = $10::jsonb,
            completed_at = COALESCE($11, completed_at),
            updated_at = $12
      WHERE id = $13***REMOVED***,
    [
      input.toState,
      nextPhase,
      input.toState === "authorized" ? input.actorId ?? "system" : null,
      input.toState === "authorized" ? now : null,
      input.toState === "cancelled" ? input.actorId ?? "system" : null,
      input.toState === "cancelled" ? now : null,
      input.toState === "cancelled" ? input.reason ?? "Cancelled by operator" : null,
      input.toState === "failed" ? input.reason ?? "Mission failed" : null,
      input.correlationId ?? null,
      JSON.stringify(log),
      TERMINAL_MISSION_STATES.has(input.toState) ? now : null,
      now,
      input.inspectionId,
    ]
  );

  if (TERMINAL_MISSION_STATES.has(input.toState) && row.drone_id) {
    await releaseDroneReservation(row.drone_id);
  }

  return {
    inspectionId: row.id,
    fromState: current,
    toState: input.toState,
    duplicate: false,
    droneId: row.drone_id,
  };
}

/**
 * Recover interrupted in-flight/inspecting missions after a backend restart:
 * marks them failed with an explicit reason and releases reserved drones so
 * the fleet cannot remain permanently stuck.
 */
export async function recoverInterruptedMissions(): Promise<{ recoveredCount: number; inspectionIds: string[] }> {
  const stuck = await dbQuery<any>(
    ***REMOVED***SELECT id, drone_id
       FROM drone_inspections
      WHERE COALESCE(lifecycle_state, phase) IN ('planned', 'authorized', 'en_route', 'arrived', 'inspecting', 'report_ready')***REMOVED***
  );
  const recoveredIds: string[] = [];
  for (const row of stuck) {
    try {
      await transitionMissionState({
        inspectionId: row.id,
        toState: "failed",
        actorId: "system_recovery",
        reason: "Interrupted by backend restart — drone reservation released",
      });
      recoveredIds.push(row.id);
    } catch {
      if (row.drone_id) await releaseDroneReservation(row.drone_id).catch(() => {});
    }
  }
  return { recoveredCount: recoveredIds.length, inspectionIds: recoveredIds };
}
