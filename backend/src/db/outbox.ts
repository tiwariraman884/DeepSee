/**
 * PostgreSQL Transactional Outbox (S02-03, S04-01..S04-06).
 *
 * - Enqueue happens inside the same PostgreSQL transaction as nonce reservation
 *   and ingestion_records insertion.
 * - Claiming uses short transactions with ***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED*** so workers
 *   never hold DB locks during ML inference or inspection simulation.
 * - Ownership is enforced via ***REMOVED***claim_token***REMOVED***; stale workers cannot overwrite
 *   completed or re-claimed jobs (***REMOVED***rowCount === 0***REMOVED***).
 * - Bounded exponential backoff with jitter for transient errors; immediate
 *   terminal ***REMOVED***'dead'***REMOVED*** state for permanent errors; authorized redrive supported.
 */
import crypto from "crypto";
import { PoolClient } from "pg";
import { pgExecute, pgQuery, pgQueryOne, withPgTransaction } from "./pg";

export interface OutboxEventRow {
  id: number;
  event_key: string;
  topic: string;
  scope_id: string | null;
  reading_id: string | null;
  correlation_id?: string | null;
  payload: any;
  status: "pending" | "processing" | "done" | "dead";
  attempts: number;
  max_attempts: number;
  error_class?: "transient" | "permanent" | null;
  last_error?: string | null;
  worker_id?: string | null;
  last_attempt_at?: string | null;
}

export class PermanentOutboxError extends Error {
  readonly isPermanent = true;
  constructor(message: string) {
    super(message);
    this.name = "PermanentOutboxError";
  }
}

export function classifyOutboxError(err: unknown): "permanent" | "transient" {
  if (err instanceof PermanentOutboxError || (err as any)?.isPermanent === true) {
    return "permanent";
  }
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (/malformed|invalid payload|syntaxerror|missing sensorId|schema/i.test(msg)) {
    return "permanent";
  }
  return "transient";
}

export function computeBackoffSeconds(attempts: number, jitterRatio = 0.2): number {
  const base = Math.min(300, Math.pow(2, Math.max(1, attempts)) * 5);
  const jitter = 1 ***REMOVED*** (Math.random() * 2 - 1) * jitterRatio;
  return Math.max(1, Math.round(base * jitter));
}

export async function enqueueOutboxEvent(
  client: PoolClient,
  params: {
    eventKey: string;
    topic: string;
    scopeId?: string;
    readingId?: string;
    correlationId?: string;
    maxAttempts?: number;
    payload: unknown;
  }
): Promise<void> {
  await client.query(
    ***REMOVED***INSERT INTO outbox_events (event_key, topic, scope_id, reading_id, correlation_id, max_attempts, payload, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'pending')
     ON CONFLICT (event_key) DO NOTHING***REMOVED***,
    [
      params.eventKey,
      params.topic,
      params.scopeId ?? null,
      params.readingId ?? null,
      params.correlationId ?? params.readingId ?? null,
      params.maxAttempts ?? 5,
      JSON.stringify(params.payload),
    ]
  );
}

/**
 * Claim up to ***REMOVED***limit***REMOVED*** pending or expired-claim outbox events in a short ACID TX.
 */
export async function claimOutboxBatch(
  limit = 10,
  claimLeaseSeconds = 60,
  workerId = ***REMOVED***worker-${process.pid}***REMOVED***
): Promise<{ claimToken: string; events: OutboxEventRow[] }> {
  const claimToken = crypto.randomUUID();
  const events = await withPgTransaction(async (client) => {
    const { rows } = await client.query<OutboxEventRow>(
      ***REMOVED***WITH candidate AS (
         SELECT id
         FROM outbox_events
         WHERE (
           (status = 'pending' AND next_attempt_at <= now())
           OR (status = 'processing' AND claim_expires_at < now())
         )
         AND attempts < max_attempts
         ORDER BY next_attempt_at ASC, id ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE outbox_events o
       SET status = 'processing',
           attempts = o.attempts ***REMOVED*** 1,
           claim_token = $2,
           worker_id = $4,
           claimed_at = now(),
           last_attempt_at = now(),
           claim_expires_at = now() ***REMOVED*** ($3 || ' seconds')::interval
       FROM candidate
       WHERE o.id = candidate.id
       RETURNING o.id, o.event_key, o.topic, o.scope_id, o.reading_id, o.correlation_id, o.payload, o.status, o.attempts, o.max_attempts***REMOVED***,
      [limit, claimToken, String(claimLeaseSeconds), workerId]
    );
    return rows;
  });

  return { claimToken, events };
}

/** Renew lease for a long-running job still owned by ***REMOVED***claimToken***REMOVED***. */
export async function renewOutboxLease(
  id: number,
  claimToken: string,
  leaseSeconds = 60
): Promise<boolean> {
  const res = await pgExecute(
    ***REMOVED***UPDATE outbox_events
     SET claim_expires_at = now() ***REMOVED*** ($3 || ' seconds')::interval
     WHERE id = $1 AND claim_token = $2 AND status = 'processing'***REMOVED***,
    [id, claimToken, String(leaseSeconds)]
  );
  return res.rowCount > 0;
}

/** Mark job done only if caller still owns ***REMOVED***claimToken***REMOVED***. Returns false if stale. */
export async function markOutboxDone(id: number, claimToken: string): Promise<boolean> {
  const res = await pgExecute(
    ***REMOVED***UPDATE outbox_events
     SET status = 'done', completed_at = now(), claim_expires_at = NULL, last_error = NULL, error_class = NULL
     WHERE id = $1 AND claim_token = $2 AND status = 'processing'***REMOVED***,
    [id, claimToken]
  );
  return res.rowCount > 0;
}

/** Transition job to pending (with jittered backoff) or terminal 'dead'. */
export async function markOutboxRetryOrDead(
  id: number,
  claimToken: string,
  errorMessage: string,
  attempts: number,
  maxAttempts: number,
  forcedClass?: "transient" | "permanent"
): Promise<{ updated: boolean; status: "pending" | "dead"; errorClass: "transient" | "permanent" }> {
  const errorClass = forcedClass ?? (errorMessage.startsWith("[PERMANENT]") ? "permanent" : "transient");
  const dead = errorClass === "permanent" || attempts >= maxAttempts;
  const backoffSec = dead ? 0 : computeBackoffSeconds(attempts);
  const redacted = errorMessage
    .replace(/postgres(?:ql)?:\/\/[^@\s]***REMOVED***@/gi, "postgresql://***:***@")
    .slice(0, 500);

  const res = await pgExecute(
    ***REMOVED***UPDATE outbox_events
     SET status = $3,
         error_class = $4,
         last_error = $5,
         next_attempt_at = CASE WHEN $3 = 'dead' THEN next_attempt_at ELSE now() ***REMOVED*** ($6 || ' seconds')::interval END,
         claim_expires_at = NULL
     WHERE id = $1 AND claim_token = $2 AND status = 'processing'***REMOVED***,
    [id, claimToken, dead ? "dead" : "pending", errorClass, redacted, String(backoffSec)]
  );
  return { updated: res.rowCount > 0, status: dead ? "dead" : "pending", errorClass };
}

/** Authorized operator redrive of a terminal 'dead' event back to 'pending'. */
export async function redriveDeadOutboxEvent(id: number): Promise<boolean> {
  const res = await pgExecute(
    ***REMOVED***UPDATE outbox_events
     SET status = 'pending',
         attempts = 0,
         next_attempt_at = now(),
         claim_token = NULL,
         claim_expires_at = NULL,
         last_error = NULL,
         error_class = NULL
     WHERE id = $1 AND status = 'dead'***REMOVED***,
    [id]
  );
  return res.rowCount > 0;
}

export interface OutboxStats {
  pending: number;
  processing: number;
  done: number;
  dead: number;
  oldestPendingSeconds: number | null;
}

export async function getOutboxStats(): Promise<OutboxStats> {
  const rows = await pgQuery<{ status: string; c: number }>(
    ***REMOVED***SELECT status, COUNT(*)::int AS c FROM outbox_events GROUP BY status***REMOVED***
  );
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.status] = Number(r.c);

  const oldest = await pgQueryOne<{ age_sec: number | null }>(
    ***REMOVED***SELECT EXTRACT(EPOCH FROM (now() - MIN(created_at)))::float AS age_sec
     FROM outbox_events WHERE status IN ('pending', 'processing')***REMOVED***
  );

  return {
    pending: counts.pending ?? 0,
    processing: counts.processing ?? 0,
    done: counts.done ?? 0,
    dead: counts.dead ?? 0,
    oldestPendingSeconds: oldest?.age_sec !== null && oldest?.age_sec !== undefined
      ? Math.round(oldest.age_sec * 100) / 100
      : null,
  };
}

export function getOutboxRetentionConfig() {
  return {
    doneRetentionDays: Math.max(1, Number(process.env.OUTBOX_DONE_RETENTION_DAYS ?? 14) || 14),
    deadRetentionPolicy: "indefinite_until_admin_redrive",
    nonceRetentionHours: Math.max(1, Number(process.env.NONCE_RETENTION_HOURS ?? 24) || 24),
  };
}

/**
 * Safely prune completed ('done') outbox events older than ***REMOVED***retentionDays***REMOVED***.
 * NEVER deletes pending, processing, or dead events, and never touches sensor_readings or evidence.
 */
export async function pruneCompletedOutboxEvents(
  retentionDays = getOutboxRetentionConfig().doneRetentionDays
): Promise<number> {
  const days = Math.max(1, Math.floor(retentionDays));
  const res = await pgExecute(
    ***REMOVED***DELETE FROM outbox_events
     WHERE status = 'done'
       AND completed_at IS NOT NULL
       AND completed_at < now() - ($1 || ' days')::interval***REMOVED***,
    [String(days)]
  );
  return res.rowCount;
}
