/**
 * S05-06 — Durable Administrative & Security Audit Logging
 *
 * Persists security-sensitive events into ***REMOVED***audit_logs***REMOVED*** with automatic
 * redaction of passwords, signing keys, JWTs, auth headers, and DB URLs.
 * Never claims cryptographic tamper-proofing (append-only DB table).
 */
import crypto from "crypto";
import { dbExecute, dbQuery, parseJsonField } from "../db/adapter";

export interface AuditEventInput {
  actorId?: string | null;
  actorType: "user" | "admin" | "device" | "system" | "anonymous";
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  outcome: "success" | "failure" | "denied";
  correlationId?: string | null;
  metadata?: Record<string, unknown>;
}

const SENSITIVE_KEY_RE = /(password|secret|token|authorization|cookie|key|signature|dsn|connection)/i;

function redactValue(v: unknown): unknown {
  if (typeof v === "string") {
    return v
      .replace(/postgres(?:ql)?:\/\/[^@\s]***REMOVED***@/gi, "postgresql://***:***@")
      .replace(/Bearer\s***REMOVED***[A-Za-z0-9._-]***REMOVED***/gi, "Bearer ***");
  }
  if (Array.isArray(v)) return v.map(redactValue);
  if (v && typeof v === "object") return redactAuditMetadata(v as Record<string, unknown>);
  return v;
}

export function redactAuditMetadata(meta: Record<string, unknown> = {}): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      clean[k] = "[REDACTED]";
    } else {
      clean[k] = redactValue(v);
    }
  }
  return clean;
}

export async function recordAuditEvent(input: AuditEventInput): Promise<void> {
  try {
    const safeMeta = redactAuditMetadata(input.metadata ?? {});
    const correlationId = input.correlationId ?? crypto.randomUUID();
    await dbExecute(
      ***REMOVED***INSERT INTO audit_logs (actor_id, actor_type, action, target_type, target_id, outcome, correlation_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)***REMOVED***,
      [
        input.actorId ?? null,
        input.actorType,
        input.action,
        input.targetType ?? null,
        input.targetId ?? null,
        input.outcome,
        correlationId,
        safeMeta,
      ]
    );
  } catch (err) {
    console.error("[Audit] Failed to persist audit log:", (err as Error)?.message ?? err);
  }
}

export async function listAuditEvents(limit = 50): Promise<any[]> {
  const bounded = Math.max(1, Math.min(200, limit));
  const rows = await dbQuery<any>(
    ***REMOVED***SELECT id, occurred_at, actor_id, actor_type, action, target_type, target_id, outcome, correlation_id, metadata
     FROM audit_logs ORDER BY id DESC LIMIT $1***REMOVED***,
    [bounded]
  );
  return rows.map((r) => ({
    ...r,
    metadata: parseJsonField(r.metadata, {}),
  }));
}
