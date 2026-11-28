/**
 * PostgreSQL Transactional Outbox (S02-03, ADR-003).
 *
 * - Enqueue happens inside the same PostgreSQL transaction as nonce reservation
 *   and ingestion_records insertion.
 * - Claiming uses short transactions with ***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED*** so workers
 *   never hold DB locks during ML inference or inspection simulation.
 * - Expired claims (***REMOVED***claim_expires_at < now()***REMOVED***) are automatically reclaimed.
 */
import crypto from "crypto";
import { PoolClient } from "pg";
import { pgExecute, withPgTransaction } from "./pg";

export interface OutboxEventRow {
  id: number;
  event_key: string;
  topic: string;
  scope_id: string | null;
  reading_id: string | null;
  payload: any;
  status: "pending" | "processing" | "done" | "dead";
  attempts: number;
  max_attempts: number;
}

export async function enqueueOutboxEvent(
  client: PoolClient,
  params: {
    eventKey: string;
    topic: string;
    scopeId?: string;
    readingId?: string;
    payload: unknown;
  }
): Promise<void> {
  await client.query(
    ***REMOVED***INSERT INTO outbox_events (event_key, topic, scope_id, reading_id, payload, status)
     VALUES ($1, $2, $3, $4, $5::jsonb, 'pending')
     ON CONFLICT (event_key) DO NOTHING***REMOVED***,
    [
      params.eventKey,
      params.topic,
      params.scopeId ?? null,
      params.readingId ?? null,
      JSON.stringify(params.payload),
    ]
  );
}

/**
 * Claim up to ***REMOVED***limit***REMOVED*** pending or expired-claim outbox events in a short ACID TX.
 */
export async function claimOutboxBatch(
  limit = 10,
  claimLeaseSeconds = 60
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
           claimed_at = now(),
           claim_expires_at = now() ***REMOVED*** ($3 || ' seconds')::interval
       FROM candidate
       WHERE o.id = candidate.id
       RETURNING o.id, o.event_key, o.topic, o.scope_id, o.reading_id, o.payload, o.status, o.attempts, o.max_attempts***REMOVED***,
      [limit, claimToken, String(claimLeaseSeconds)]
    );
    return rows;
  });

  return { claimToken, events };
}

export async function markOutboxDone(id: number, claimToken: string): Promise<void> {
  await pgExecute(
    ***REMOVED***UPDATE outbox_events
     SET status = 'done', completed_at = now(), claim_expires_at = NULL
     WHERE id = $1 AND claim_token = $2***REMOVED***,
    [id, claimToken]
  );
}

export async function markOutboxRetryOrDead(
  id: number,
  claimToken: string,
  errorMessage: string,
  attempts: number,
  maxAttempts: number
): Promise<void> {
  const dead = attempts >= maxAttempts;
  const backoffSec = Math.min(300, Math.pow(2, attempts) * 5);
  await pgExecute(
    ***REMOVED***UPDATE outbox_events
     SET status = $3,
         last_error = $4,
         next_attempt_at = CASE WHEN $3 = 'dead' THEN next_attempt_at ELSE now() ***REMOVED*** ($5 || ' seconds')::interval END,
         claim_expires_at = NULL
     WHERE id = $1 AND claim_token = $2***REMOVED***,
    [id, claimToken, dead ? "dead" : "pending", errorMessage.slice(0, 500), String(backoffSec)]
  );
}
