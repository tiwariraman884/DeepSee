/**
 * Safe error responses.
 *
 * Why this exists: nearly every route used to do
 * ***REMOVED***res.status(500).json({ error: err.message })***REMOVED***. That hands the client whatever
 * the driver said — SQLite text such as ***REMOVED***SQLITE_ERROR: no such column: foo***REMOVED***,
 * absolute filesystem paths from a failed Python spawn, or a stack-derived
 * message from a library. Those are internal details and occasionally secrets
 * (connection strings, file paths, query fragments).
 *
 * The full error is logged server-side; the client receives a stable, generic
 * message plus a request-scoped id so a user report can be correlated with the
 * log line without disclosing anything.
 */
import crypto from "crypto";
import type { Response } from "express";

export function internalServerError(
  res: Response,
  err: unknown,
  publicMessage = "Internal server error"
): Response {
  const errorId = crypto.randomBytes(6).toString("hex");
  const detail = err instanceof Error ? err.stack ?? err.message : String(err);
  // Server-side only. Never echoed to the client.
  console.error(***REMOVED***[Server Error ${errorId}]***REMOVED***, detail);
  return res.status(500).json({ error: publicMessage, errorId });
}
