/**
 * Persistent session revocation (VFD-05) and session-version checks (VFD-06).
 * ============================================================================
 *
 * Two distinct problems, one storage layer:
 *
 *   VFD-05 — Logout revocation used an in-process `Map`, so it vanished on
 *   restart and was invisible to any other application instance. Revoked
 *   JWTs were replayable against a second process or after a deploy.
 *
 *   VFD-06 — Password change/reset invalidated sessions by comparing
 *   `password_changed_at` against `iat`, both at SECOND resolution. A token
 *   minted in the same second as the change satisfied `changedMs > iat*1000`
 *   exactly and survived, leaving a one-second invalidation gap.
 *
 * ── Storage ───────────────────────────────────────────────────────────────────
 * Both solutions live in the shared database (PostgreSQL or SQLite through the
 * existing adapter), so every instance sees the same state:
 *
 *   revoked_sessions   (jti TEXT PK, user_id, expires_at BIGINT)
 *       One row per revoked token.
 *
 *   users.session_version (INTEGER, default 0)
 *       Monotonic per-user counter. Every issued token embeds the `ver` it was
 *       minted with; a password change/reset increments the counter, so every
 *       previously issued token is rejected — while the token issued by that
 *       same request carries the NEW version and stays valid. No timestamps
 *       are compared, so the same-second gap cannot exist.
 *
 * ── What is stored ────────────────────────────────────────────────────────────
 * Tokens now carry a random `jti`. Revocation stores ONLY that opaque
 * identifier — never the token, signature, payload or any credential
 * material. A database read cannot reconstruct a usable token.
 *
 * ── Fail closed ───────────────────────────────────────────────────────────────
 * `isSessionValid` throws when the revocation store cannot be read. Callers
 * (requireAuth, requireSseAuth) translate that into a 401/503 rather than
 * letting the request through. An unverifiable session is not a valid session.
 *
 * ── Expiry cleanup ────────────────────────────────────────────────────────────
 * A revocation record is only needed until the token's own `exp`, so
 * `purgeExpiredRevocations()` deletes rows past that point. It runs on an
 * unref'd interval, and is also called opportunistically on each revocation.
 */
import crypto from "crypto";
import { dbExecute, dbQueryOne } from "../db/adapter";
import { sseManager } from "./sseManager";

/** Revocation rows past their token expiry are garbage; sweep this often. */
const SWEEP_INTERVAL_MS = 15 * 60 * 1000;

export interface RevocableSession {
  /** Random token identifier minted into the JWT as `jti`. */
  jti: string;
  /**
   * The user's session version at mint time (`ver`). `null` for a token minted
   * before VFD-06 existed — such a token must be accepted until the user's
   * FIRST password change/reset, which raises the version above the implicit
   * 0 the token represents.
   */
  ver: number | null;
  /** User id — used for the ownership check on version mismatch. */
  id: string;
  /** Token expiry, epoch seconds. Bounds the life of the revocation row. */
  exp: number;
}

/**
 * Raised when the revocation store cannot be read or written. Callers must
 * treat this as "not authenticated" — never as "no revocation found".
 */
export class RevocationUnavailableError extends Error {
  constructor(cause: unknown) {
    super(
      `Session revocation store unavailable: ${
        cause instanceof Error ? cause.message : String(cause)
      }`
    );
    this.name = "RevocationUnavailableError";
  }
}

/** Revoke one token identifier until `expiresAtSec`. Idempotent. */
export async function revokeSession(session: RevocableSession): Promise<void> {
  const nowSec = Math.floor(Date.now() / 1000);
  // A token that has already expired needs no record — it fails its own exp
  // check. Skipping keeps the table from growing on late/duplicate logouts.
  if (session.exp <= nowSec) return;

  try {
    await dbExecute(
      `INSERT INTO revoked_sessions (jti, user_id, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (jti) DO UPDATE SET expires_at = EXCLUDED.expires_at`,
      [session.jti, session.id, session.exp]
    );
  } catch (err) {
    throw new RevocationUnavailableError(err);
  }

  // Terminate streams this exact token already has open. Without this the
  // revocation only takes effect on the NEXT request, and an established SSE
  // socket (authorised once, at connect time) would keep streaming after
  // logout. Best-effort: a failure here must not fail the revocation, which is
  // already durable.
  try {
    sseManager.disconnectSessions({ jti: session.jti });
  } catch { /* stream teardown is best effort */ }

  // Opportunistic cleanup — best effort, must not fail the revocation itself.
  void purgeExpiredRevocations().catch(() => {});
}

/** True when `jti` has been revoked. Throws if the store cannot be read. */
export async function isSessionRevoked(jti: string): Promise<boolean> {
  try {
    const row = await dbQueryOne<{ jti: string }>(
      "SELECT jti FROM revoked_sessions WHERE jti = $1",
      [jti]
    );
    return Boolean(row);
  } catch (err) {
    throw new RevocationUnavailableError(err);
  }
}

/**
 * Read a user's current session version.
 *
 * Throws RevocationUnavailableError when the store cannot be read, and returns
 * `null` when the user does not exist. A deleted user must never be treated as
 * "version 0" — that would let a token minted before deletion (which also
 * carries ver 0) keep authenticating forever, surviving account deletion.
 */
export async function getSessionVersion(userId: string): Promise<number | null> {
  try {
    const row = await dbQueryOne<{ session_version: number | string | null }>(
      "SELECT session_version FROM users WHERE id = $1",
      [userId]
    );
    if (!row) return null; // no such user — deleted or never existed
    const v = Number(row.session_version ?? 0);
    return Number.isFinite(v) ? v : 0;
  } catch (err) {
    throw new RevocationUnavailableError(err);
  }
}

/**
 * Atomically bump a user's session version and return the NEW value. Every
 * token minted before this call is invalidated; a token embedding the returned
 * value is the only one that will pass. Used by password change and reset.
 */
export async function bumpSessionVersion(userId: string): Promise<number> {
  try {
    await dbExecute(
      "UPDATE users SET session_version = COALESCE(session_version, 0) + 1 WHERE id = $1",
      [userId]
    );
    const next = await getSessionVersion(userId);
    // The user vanished between the UPDATE and the read — surface it rather
    // than minting a token for a non-existent account.
    if (next === null) throw new RevocationUnavailableError("user no longer exists");

    // A version bump invalidates every token for this user; close all of their
    // open streams too, so a password change takes effect immediately rather
    // than at the next reconnect.
    try {
      sseManager.disconnectSessions({ userId });
    } catch { /* stream teardown is best effort */ }

    return next;
  } catch (err) {
    if (err instanceof RevocationUnavailableError) throw err;
    throw new RevocationUnavailableError(err);
  }
}

/**
 * Full session-validity check: revoked identifier + session version.
 *
 * Returns true only when BOTH hold. Throws RevocationUnavailableError when the
 * store cannot be read, so callers fail closed.
 */
export async function isSessionValid(session: RevocableSession): Promise<boolean> {
  if (await isSessionRevoked(session.jti)) return false;
  const current = await getSessionVersion(session.id);

  // A deleted (or never-existent) user has no session version. Reject outright:
  // treating absence as version 0 would let a token minted before deletion keep
  // working, so deleting an account would not actually revoke access.
  if (current === null) return false;

  // A token minted before session versions existed carries no `ver`. It is
  // treated as claiming the prebump value of 0, so it stays valid (this
  // preserves live sessions across the upgrade) and is invalidated by the
  // user's first password change/reset, which moves the version to 1.
  //
  // A token that DID declare a version must match exactly. Comparing claimed
  // versions — not `tokenVersion < currentVersion` — is what makes this
  // reliable: a stale token can never be "newer" than the user's version, and
  // a token minted by the password-change request itself embeds the new value.
  const claimed = session.ver ?? 0;
  return claimed === current;
}

/** Delete revocation rows whose token has expired. Returns rows removed. */
export async function purgeExpiredRevocations(): Promise<number> {
  const nowSec = Math.floor(Date.now() / 1000);
  try {
    const res = await dbExecute("DELETE FROM revoked_sessions WHERE expires_at <= $1", [
      nowSec,
    ]);
    return res.rowCount;
  } catch {
    // Cleanup is housekeeping; a failure here must not surface to a request.
    return 0;
  }
}

let _sweep: NodeJS.Timeout | null = null;

/** Start the periodic sweep (idempotent). unref'd so it never holds Node open. */
export function startRevocationSweeper(): void {
  if (_sweep) return;
  _sweep = setInterval(() => {
    void purgeExpiredRevocations();
  }, SWEEP_INTERVAL_MS);
  _sweep.unref?.();
}

export function stopRevocationSweeper(): void {
  if (_sweep) {
    clearInterval(_sweep);
    _sweep = null;
  }
}

/** Random, unguessable token identifier. 128 bits of entropy, URL-safe. */
export function newSessionId(): string {
  return crypto.randomBytes(16).toString("base64url");
}
