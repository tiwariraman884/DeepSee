/**
 * Simple in-memory rate limiter middleware.
 * For production, replace with Redis-backed rate limiting.
 *
 * Serverless note (Vercel services): instances are created per request, so a
 * per-instance counter would reset on every invocation and limit nothing. Set
 * RATE_LIMIT_NAMESPACE to a constant that is identical across instances (e.g.
 * the deployment id) to share one key namespace per ***REMOVED***name***REMOVED*** (default "api");
 * leave it unset for local, Docker, and tests where each app instance keeps
 * its own counters.
 */
import type { Request, Response, NextFunction } from "express";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const clients = new Map<string, RateLimitEntry>();

// Each limiter instance gets its own counter namespace. Keying by IP alone made
// the 5/min auth limiter count every general API request, so one dashboard load
// exhausted it and /api/auth/me answered 429.
let nextLimiterId = 0;

// Clean up expired entries every minute.
//
// ***REMOVED***unref()***REMOVED*** is required, not cosmetic: this timer lives for the module's whole
// lifetime and otherwise holds the event loop open. A Jest worker that imports
// any route (all of them pull in the limiter via app.ts) then never exits on its
// own and Jest reports "did not exit one second after the test run". In
// production the HTTP server keeps the process alive regardless, so unref'ing
// changes nothing there.
const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of clients) {
    if (entry.resetAt < now) {
      clients.delete(key);
    }
  }
}, 60_000);
sweeper.unref?.();

export function rateLimit(
  maxRequests = 100,
  windowMs = 60_000,
  name?: string,
  keyFn?: (req: Request) => string
) {
  const namespace = process.env.RATE_LIMIT_NAMESPACE?.trim();
  const limiterId = namespace ? ***REMOVED***${namespace}:${name ?? "api"}***REMOVED*** : ***REMOVED******REMOVED***nextLimiterId;
  return (req: Request, res: Response, next: NextFunction) => {
    const identity = keyFn ? keyFn(req) : (req.ip || req.socket.remoteAddress || "unknown");
    const key = ***REMOVED***${limiterId}:${identity}***REMOVED***;
    const now = Date.now();

    let entry = clients.get(key);
    if (!entry || entry.resetAt < now) {
      entry = { count: 0, resetAt: now ***REMOVED*** windowMs };
      clients.set(key, entry);
    }

    entry.count***REMOVED******REMOVED***;

    if (entry.count > maxRequests) {
      const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
      res.setHeader("Retry-After", retryAfter);
      return res.status(429).json({
        error: "Too many requests",
        retryAfter,
      });
    }

    next();
  };
}
