/**
 * S09-01 & S09-05 — Structured JSON Logger, Secret Redaction & Trace Correlation
 *
 * - Machine-readable single-line JSON logs on stdout/stderr (never breaks Python NDJSON).
 * - Automatic redaction of passwords, secrets, tokens, cookies, signatures, and DSNs.
 * - AsyncLocalStorage trace/correlation propagation ***REMOVED*** bounded local span ring buffer.
 */
import crypto from "crypto";
import { AsyncLocalStorage } from "async_hooks";
import { redactAuditMetadata } from "./auditLog";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface TraceContext {
  requestId: string;
  correlationId: string;
  traceId: string;
  spanId: string;
}

export interface RecordedSpan {
  traceId: string;
  spanId: string;
  parentSpanId?: string | null;
  linkedTraceId?: string | null;
  name: string;
  service: string;
  correlationId: string;
  startedAt: string;
  durationMs: number;
  status: "ok" | "error";
  attributes: Record<string, string | number | boolean | null>;
}

const traceStorage = new AsyncLocalStorage<TraceContext>();
const MAX_SPANS = 200;
const recentSpans: RecordedSpan[] = [];

export function getTraceContext(): TraceContext | undefined {
  return traceStorage.getStore();
}

export function runWithTraceContext<T>(ctx: TraceContext, fn: () => T): T {
  return traceStorage.run(ctx, fn);
}

export function newTraceId(): string {
  return crypto.randomBytes(16).toString("hex");
}

export function newSpanId(): string {
  return crypto.randomBytes(8).toString("hex");
}

export function recordSpan(span: Omit<RecordedSpan, "attributes"> & { attributes?: Record<string, unknown> }): RecordedSpan {
  const cleanAttrs = redactAuditMetadata(span.attributes ?? {}) as Record<string, string | number | boolean | null>;
  const entry: RecordedSpan = {
    ...span,
    attributes: cleanAttrs,
  };
  recentSpans.push(entry);
  if (recentSpans.length > MAX_SPANS) {
    recentSpans.splice(0, recentSpans.length - MAX_SPANS);
  }
  return entry;
}

export function getRecentSpans(correlationId?: string): RecordedSpan[] {
  if (!correlationId) return [...recentSpans];
  return recentSpans.filter((s) => s.correlationId === correlationId || s.traceId === correlationId);
}

export function clearRecentSpansForTests(): void {
  recentSpans.length = 0;
}

export function buildLogRecord(
  level: LogLevel,
  event: string,
  fields: Record<string, unknown> = {}
): Record<string, unknown> {
  const ctx = getTraceContext();
  const safeFields = redactAuditMetadata(fields);
  return {
    timestamp: new Date().toISOString(),
    level,
    service: "deepsea-backend",
    environment: process.env.NODE_ENV || "development",
    event,
    requestId: (safeFields.requestId as string) ?? ctx?.requestId ?? null,
    correlationId: (safeFields.correlationId as string) ?? ctx?.correlationId ?? null,
    traceId: (safeFields.traceId as string) ?? ctx?.traceId ?? null,
    ...safeFields,
  };
}

export function logStructured(level: LogLevel, event: string, fields: Record<string, unknown> = {}): Record<string, unknown> {
  const record = buildLogRecord(level, event, fields);
  if (process.env.NODE_ENV !== "test") {
    const line = JSON.stringify(record);
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  }
  return record;
}
