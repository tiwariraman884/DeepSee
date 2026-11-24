/**
 * Client for the Python ML service over HTTP.
 *
 * Why this exists: in production the backend and ***REMOVED***ml/***REMOVED*** are separate deployments
 * (Vercel services — see vercel.json), so the backend cannot spawn a Python child
 * process. Vercel injects the ML service's internal base URL into this service
 * through a binding; this module is the single place that reads it.
 *
 * Resolution order:
 *   1. ML_URL         — injected by the Vercel binding (do not set it yourself)
 *   2. ML_SERVICE_URL — optional override for running against the HTTP service
 *      locally (***REMOVED***python -m uvicorn main:app***REMOVED*** in ml/, or a container)
 *   3. unset          — callers fall back to the local Python child-process
 *      transport (mlWorker / speciesWorker), which is how desktop and Docker
 *      deployments run without an HTTP service.
 *
 * Bindings resolve at runtime only — never during the frontend build or in
 * middleware — so this module is imported lazily by the backend, which is fine.
 */

/** Base URL of the ML service, or null when no HTTP service is configured. */
export function mlServiceUrl(): string | null {
  const configured = process.env.ML_URL?.trim() || process.env.ML_SERVICE_URL?.trim();
  return configured ? configured.replace(/\/***REMOVED***$/, "") : null;
}

export function mlServiceEnabled(): boolean {
  return mlServiceUrl() !== null;
}

/** POST JSON to the ML service and return the parsed response body. */
export async function mlServicePost<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
  const base = mlServiceUrl();
  if (!base) throw new Error("ML service URL is not configured (ML_URL / ML_SERVICE_URL)");

  const res = await fetch(new URL(path.replace(/^\/***REMOVED***/, ""), ***REMOVED***${base}/***REMOVED***), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const detail = parsed?.message || parsed?.detail || text.slice(0, 200) || ***REMOVED***HTTP ${res.status}***REMOVED***;
    throw new Error(***REMOVED***ML service ${path} failed: ${detail}***REMOVED***);
  }
  return parsed as T;
}
