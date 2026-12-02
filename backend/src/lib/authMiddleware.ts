/**
 * Authentication middleware for Express routes.
 * Supports both cookie-based sessions (existing) and API key auth (for programmatic access).
 *
 * ── Test-only auth bypass ──────────────────────────────────────────────────────
 * The test suite mounts real routers (demo.ts, settings.ts, …) that sit behind
 * requireAuth/requireAdmin, and drives them over supertest without minting real
 * JWTs. A bypass exists so those suites exercise routing/business logic rather
 * than re-implementing token minting.
 *
 * It is NOT gated on NODE_ENV alone. NODE_ENV is operator-controlled, so
 * `NODE_ENV=test` in a deployed container would otherwise disable
 * authentication entirely. It requires ALL of:
 *   1. NODE_ENV === "test", AND
 *   2. JEST_WORKER_ID is defined — Jest sets this per worker process, so it is
 *      only present inside an actual test run and cannot be set by accident
 *      through a compose/env file in normal operation, AND
 *   3. ALLOW_TEST_AUTH_BYPASS === "true" — an explicit, separate opt-in so a
 *      stray NODE_ENV=test alone is never sufficient.
 *
 * Production never satisfies these: a production server has no JEST_WORKER_ID
 * and the opt-in is absent, so it always performs real JWT verification.
 * See assertSafeProductionAuth() below, which refuses to boot under an unsafe
 * combination.
 */
import type { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import {
  isSessionValid,
  revokeSession,
  purgeExpiredRevocations,
  startRevocationSweeper,
  RevocationUnavailableError,
  type RevocableSession,
} from "./sessionRevocation";

const SECRET = process.env.AUTH_SECRET || process.env.SESSION_SECRET;

if (!SECRET) {
  throw new Error("AUTH_SECRET or SESSION_SECRET must be set");
}

function b64url(data: string): string {
  return Buffer.from(data).toString("base64url");
}

function fromB64url(data: string): string {
  return Buffer.from(data, "base64url").toString("utf8");
}

/** Constant-time string comparison for equal-length tokens (avoids the timing
 * side channel of `!==`, which short-circuits on the first differing byte). */
function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/**
 * True only inside a genuine Jest worker that explicitly opted in.
 * Requires JEST_WORKER_ID (set by Jest per worker, absent in any real server)
 * in addition to NODE_ENV=test, so NODE_ENV alone can never disable auth.
 */
function testAuthBypassEnabled(): boolean {
  return (
    process.env.NODE_ENV === "test" &&
    process.env.JEST_WORKER_ID !== undefined &&
    process.env.ALLOW_TEST_AUTH_BYPASS === "true"
  );
}

/**
 * Refuse to boot when authentication could be silently disabled.
 *
 * NODE_ENV=test on a server that is NOT running under Jest means someone has
 * pointed a real deployment at test mode. Under the old NODE_ENV-only check
 * that single variable disabled authentication for every route. Now it can
 * only disable auth inside Jest, so this is a hard startup error rather than a
 * silent downgrade. Fail closed — do not convert this to a warning.
 */
export function assertSafeProductionAuth(): void {
  if (process.env.NODE_ENV !== "test") return;
  if (testAuthBypassEnabled()) return;
  throw new Error(
    "Refusing to start: NODE_ENV=test without an active Jest worker and " +
      "ALLOW_TEST_AUTH_BYPASS=true. Setting NODE_ENV=test on a real " +
      "deployment would disable authentication. Use NODE_ENV=production."
  );
}

interface VerifiedToken {
  id: string;
  role: string;
  email?: string;
  iat?: number;
  /** Revocation identifier — see sessionRevocation.ts. */
  jti: string;
  /** Session version at mint time; `null` for pre-VFD-06 tokens. */
  ver: number | null;
  /** Token expiry, epoch seconds. */
  exp: number;
}

/**
 * Verify an HMAC-SHA256 session token.
 *
 * A token is accepted only when ALL of the following hold:
 *   - exactly three dot-separated segments
 *   - header declares `alg: HS256` (no `none`, no algorithm confusion)
 *   - the signature matches, compared in CONSTANT TIME
 *   - the payload carries a string `id` and `role`
 *   - `exp` is present and in the future (an absent `exp` is NOT accepted —
 *     previously any token without an expiry was honoured forever)
 */

// ─── Token revocation (VFD-05) ───────────────────────────────────────────────
// Revocation is PERSISTENT and shared: see lib/sessionRevocation.ts, which
// stores only the token's opaque `jti` in the database (PostgreSQL or SQLite
// through the shared adapter). The former in-process Map lost every revocation
// on restart and was invisible to other instances, so a logged-out JWT could
// be replayed after a deploy or against a second application instance.

// Housekeeping for expired revocation rows (VFD-05 expiry cleanup).
startRevocationSweeper();

/**
 * Revoke the session carried by a raw token. Safe with any string — a token
 * that cannot be parsed or has no `jti` is ignored (nothing to revoke).
 *
 * Throws RevocationUnavailableError if the store cannot be written, so callers
 * such as /logout can fail closed instead of silently leaving the token live.
 */
export async function revokeToken(rawToken: string): Promise<void> {
  const session = parseRevocableSession(rawToken);
  if (!session) return;
  await revokeSession(session);
}

/** Extract the revocable identity of a token without trusting its signature. */
function parseRevocableSession(rawToken: string): RevocableSession | null {
  try {
    const parts = rawToken.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(fromB64url(parts[1]));
    if (typeof payload?.jti !== "string" || !payload.jti) return null;
    if (typeof payload?.exp !== "number") return null;
    if (typeof payload?.id !== "string" || !payload.id) return null;
    return {
      jti: payload.jti,
      ver: typeof payload.ver === "number" ? payload.ver : null,
      id: payload.id,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

/**
 * Kept for compatibility with existing test teardown. There is no longer any
 * in-memory state to clear — revocation lives in the database — so this only
 * removes rows for the current test database. Never used in a request path.
 */
export async function clearDenylistForTests(): Promise<void> {
  await purgeExpiredRevocations();
}

function verifyTokenImpl(token: string): VerifiedToken | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, bodyB64, sig] = parts;

    const header = JSON.parse(fromB64url(headerB64));
    if (!header || header.alg !== "HS256") return null;

    const unsigned = `${headerB64}.${bodyB64}`;
    const expectedSig = crypto.createHmac("sha256", SECRET!).update(unsigned).digest("base64url");
    if (!safeEqual(sig, expectedSig)) return null;

    const payload = JSON.parse(fromB64url(bodyB64));
    if (typeof payload?.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (typeof payload.id !== "string" || !payload.id) return null;
    if (typeof payload.role !== "string" || !payload.role) return null;
    // A token with no `jti` cannot be revoked and would be an un-killable
    // credential, so it is rejected outright. A missing `ver` is tolerated:
    // pre-VFD-06 tokens are treated as version 0 and expire at the user's next
    // password change/reset (see isSessionValid).
    if (typeof payload.jti !== "string" || !payload.jti) return null;

    return {
      id: payload.id,
      role: payload.role,
      ...(typeof payload.email === "string" ? { email: payload.email } : {}),
      ...(typeof payload.iat === "number" ? { iat: payload.iat } : {}),
      jti: payload.jti,
      ver: typeof payload.ver === "number" ? payload.ver : null,
      exp: payload.exp,
    };
  } catch { /* invalid token */ }
  return null;
}

/** Exported for the auth regression suite. Not part of the route surface. */
export const verifyToken = verifyTokenImpl;

/**
 * Validate a verified token against the revocation store.
 *
 * Returns "valid", "invalid" (revoked / stale session version) or "unavailable"
 * (store unreadable). The caller must FAIL CLOSED on "unavailable" — an
 * unverifiable session is not a valid session.
 */
async function checkSession(user: VerifiedToken): Promise<"valid" | "invalid" | "unavailable"> {
  try {
    return (await isSessionValid({ jti: user.jti, ver: user.ver, id: user.id, exp: user.exp }))
      ? "valid"
      : "invalid";
  } catch (err) {
    if (err instanceof RevocationUnavailableError) return "unavailable";
    // Any unexpected failure is still a failure to verify — never allow.
    return "unavailable";
  }
}

/**
 * Resolve the user from the request's Bearer token or session cookie, fully
 * validated against the persistent revocation store.
 *
 * Returns `{ user }` on success, `{ status, body }` on rejection. Shared by
 * requireAuth, requireSseAuth and optionalAuth so every authentication path
 * enforces revocation identically.
 */
async function authenticateRequest(
  req: Request
): Promise<{ user: VerifiedToken } | { status: number; body: Record<string, unknown> }> {
  let sawToken = false;
  let unavailable = false;

  const candidates: string[] = [];
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) candidates.push(authHeader.slice(7));
  const cookieToken = req.cookies?.["auth-token"] || req.cookies?.session_token;
  if (typeof cookieToken === "string" && cookieToken) candidates.push(cookieToken);

  for (const token of candidates) {
    const user = verifyToken(token);
    if (!user) continue;
    sawToken = true;
    const state = await checkSession(user);
    if (state === "valid") return { user };
    if (state === "unavailable") unavailable = true;
  }

  if (unavailable) {
    return {
      status: 503,
      body: { error: "Authentication temporarily unavailable", code: "AUTH_UNAVAILABLE" },
    };
  }
  return {
    status: 401,
    body: { error: sawToken ? "Session expired or revoked" : "Authentication required" },
  };
}

/**
 * Require authentication. Checks for:
 * 1. Bearer token in Authorization header (API clients)
 * 2. auth-token cookie (browser sessions)
 * 3. API key in X-API-Key header (programmatic access)
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Test-only bypass — see the header note. Requires a real Jest worker AND an
  // explicit opt-in; NODE_ENV=test by itself falls through to real JWT checks.
  if (testAuthBypassEnabled()) {
    (req as any).user = { id: "test-user", role: "admin" };
    return next();
  }


  // Check API key first. Both sides are compared only when API_KEY is set —
  // otherwise `apiKey === undefined` would authenticate the request by send
  // "X-API-Key: undefined" on a deployment that never configured a key.
  const apiKey = req.headers["x-api-key"] as string | undefined;
  const configuredApiKey = process.env.API_KEY;
  if (
    typeof apiKey === "string" &&
    typeof configuredApiKey === "string" &&
    configuredApiKey.length > 0 &&
    crypto.timingSafeEqual(
      crypto.createHash("sha256").update(apiKey).digest(),
      crypto.createHash("sha256").update(configuredApiKey).digest()
    )
  ) {
    (req as any).user = { id: "api-client", role: "service" };
    return next();
  }

  // Check Bearer token / session cookie through the shared path so both are
  // subject to the same persistent revocation + session-version enforcement.
  const auth = await authenticateRequest(req);
  if ("user" in auth) {
    (req as any).user = auth.user;
    return next();
  }

  res.status(auth.status).json(auth.body);
}

/**
 * Require authentication for a Server-Sent Events endpoint (VFD-05).
 *
 * SSE clients cannot send an Authorization header from an EventSource, so the
 * browser relies on the httpOnly session cookie — which is exactly the path an
 * attacker replays after logout. This runs the SAME revocation and session
 * version checks as requireAuth and fails closed when the store is unreadable.
 *
 * Rejections are plain JSON with a non-2xx status: EventSource treats any
 * non-event-stream response as a connection failure, so no stream is opened.
 */
export async function requireSseAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (testAuthBypassEnabled()) {
    (req as any).user = { id: "test-user", role: "admin" };
    return next();
  }

  const auth = await authenticateRequest(req);
  if ("user" in auth) {
    (req as any).user = auth.user;
    return next();
  }

  res.status(auth.status).json(auth.body);
}

/**
 * Require admin role. Must be used after requireAuth.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  // Test-only bypass — see the header note.
  if (testAuthBypassEnabled()) {
    (req as any).user = { id: "test-user", role: "admin" };
    return next();
  }

  const checkRole = () => {
    const user = (req as any).user;
    if (!user || user.role !== "admin") {
      res.status(403).json({ error: "Admin access required" });
      return;
    }
    next();
  };

  if (!(req as any).user) {
    void requireAuth(req, res, checkRole);
    return;
  }
  checkRole();
}

/**
 * Optional auth — attaches user if token present, but doesn't reject.
 *
 * "Optional" applies to ABSENCE of a session, not to validity: a token that is
 * revoked or carries a stale session version is never attached, even though
 * the request continues unauthenticated.
 */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const auth = await authenticateRequest(req);
    if ("user" in auth) (req as any).user = auth.user;
  } catch {
    // Fail closed — never attach an unverified identity.
  }
  next();
}
