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
 * ***REMOVED***NODE_ENV=test***REMOVED*** in a deployed container would otherwise disable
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
import { dbQueryOne } from "../db/adapter";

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
 * side channel of ***REMOVED***!==***REMOVED***, which short-circuits on the first differing byte). */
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
    "Refusing to start: NODE_ENV=test without an active Jest worker and " ***REMOVED***
      "ALLOW_TEST_AUTH_BYPASS=true. Setting NODE_ENV=test on a real " ***REMOVED***
      "deployment would disable authentication. Use NODE_ENV=production."
  );
}

interface VerifiedToken {
  id: string;
  role: string;
  email?: string;
  iat?: number;
}

/**
 * Verify an HMAC-SHA256 session token.
 *
 * A token is accepted only when ALL of the following hold:
 *   - exactly three dot-separated segments
 *   - header declares ***REMOVED***alg: HS256***REMOVED*** (no ***REMOVED***none***REMOVED***, no algorithm confusion)
 *   - the signature matches, compared in CONSTANT TIME
 *   - the payload carries a string ***REMOVED***id***REMOVED*** and ***REMOVED***role***REMOVED***
 *   - ***REMOVED***exp***REMOVED*** is present and in the future (an absent ***REMOVED***exp***REMOVED*** is NOT accepted —
 *     previously any token without an expiry was honoured forever)
 */

// ─── Token denylist (logout revocation) ──────────────────────────────────────
// In-process store keyed by the token's signature (the last segment of the JWT).
// Entries self-expire at the token's own ***REMOVED***exp***REMOVED*** to bound memory growth.
// Survives for the lifetime of the process — a restart clears it, which is
// acceptable because a restart also invalidates every in-flight connection.
// For multi-process deployments, replace with a Redis SET with EXPIREAT.
interface DenyEntry { exp: number }
const _denylist = new Map<string, DenyEntry>();

// Sweep expired entries every 15 minutes.
const _denySweep = setInterval(() => {
  const now = Math.floor(Date.now() / 1000);
  for (const [sig, entry] of _denylist) {
    if (entry.exp < now) _denylist.delete(sig);
  }
}, 15 * 60 * 1000);
_denySweep.unref?.();

/** Revoke a raw JWT string. Safe to call with any string — invalid tokens are ignored. */
export function revokeToken(rawToken: string): void {
  try {
    const parts = rawToken.split(".");
    if (parts.length !== 3) return;
    const payload = JSON.parse(fromB64url(parts[1]));
    if (typeof payload?.exp !== "number") return;
    _denylist.set(parts[2], { exp: payload.exp });
  } catch { /* ignore */ }
}

/** Clear the denylist — test teardown only. */
export function clearDenylistForTests(): void {
  _denylist.clear();
}

function isRevoked(sig: string): boolean {
  return _denylist.has(sig);
}

function verifyTokenImpl(token: string): VerifiedToken | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, bodyB64, sig] = parts;

    const header = JSON.parse(fromB64url(headerB64));
    if (!header || header.alg !== "HS256") return null;

    const unsigned = ***REMOVED***${headerB64}.${bodyB64}***REMOVED***;
    const expectedSig = crypto.createHmac("sha256", SECRET!).update(unsigned).digest("base64url");
    if (!safeEqual(sig, expectedSig)) return null;

    // Check denylist before decoding the payload — revoked tokens are rejected
    // regardless of signature validity or expiry.
    if (isRevoked(sig)) return null;

    const payload = JSON.parse(fromB64url(bodyB64));
    if (typeof payload?.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (typeof payload.id !== "string" || !payload.id) return null;
    if (typeof payload.role !== "string" || !payload.role) return null;

    return {
      id: payload.id,
      role: payload.role,
      ...(typeof payload.email === "string" ? { email: payload.email } : {}),
      ...(typeof payload.iat === "number" ? { iat: payload.iat } : {}),
    };
  } catch { /* invalid token */ }
  return null;
}

/** Exported for the auth regression suite. Not part of the route surface. */
export const verifyToken = verifyTokenImpl;

/**
 * Require authentication. Checks for:
 * 1. Bearer token in Authorization header (API clients)
 * 2. auth-token cookie (browser sessions)
 * 3. API key in X-API-Key header (programmatic access)
 */
async function isSessionInvalidatedByPasswordChange(user: VerifiedToken): Promise<boolean> {
  if (typeof user.iat !== "number") return false;
  try {
    const row = await dbQueryOne<{ password_changed_at: string | Date | null }>(
      "SELECT password_changed_at FROM users WHERE id = $1",
      [user.id]
    );
    if (!row?.password_changed_at) return false;
    const changedMs = new Date(row.password_changed_at).getTime();
    return Number.isFinite(changedMs) && changedMs > user.iat * 1000;
  } catch {
    return false;
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Test-only bypass — see the header note. Requires a real Jest worker AND an
  // explicit opt-in; NODE_ENV=test by itself falls through to real JWT checks.
  if (testAuthBypassEnabled()) {
    (req as any).user = { id: "test-user", role: "admin" };
    return next();
  }


  // Check API key first. Both sides are compared only when API_KEY is set —
  // otherwise ***REMOVED***apiKey === undefined***REMOVED*** would authenticate the request by send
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

  // Check Bearer token
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const user = verifyToken(token);
    if (user && !(await isSessionInvalidatedByPasswordChange(user))) {
      (req as any).user = user;
      return next();
    }
  }

  // Check cookie
  const cookieToken = req.cookies?.["auth-token"] || req.cookies?.session_token;
  if (cookieToken) {
    const user = verifyToken(cookieToken);
    if (user && !(await isSessionInvalidatedByPasswordChange(user))) {
      (req as any).user = user;
      return next();
    }
  }

  res.status(401).json({ error: "Authentication required" });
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
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const user = verifyToken(authHeader.slice(7));
    if (user) (req as any).user = user;
  }
  if (!(req as any).user) {
    const cookieToken = req.cookies?.["auth-token"] || req.cookies?.session_token;
    if (cookieToken) {
      const user = verifyToken(cookieToken);
      if (user) (req as any).user = user;
    }
  }
  next();
}
