// Automated accessibility audit (Doc 16.9).
// Runs axe-core against each route's rendered DOM via jsdom.
//
//   node scripts/a11y-audit.mjs
//   BASE_URL=http://localhost:3000 node scripts/a11y-audit.mjs
//
// ── Authenticated routes ─────────────────────────────────────────────────────
// Twelve of the fifteen routes are behind src/middleware.ts. The audit used to
// fetch them anonymously, receive the 307 → /login redirect, and run axe against
// the LOGIN page — then print a ✅ for each "audited" route. The authenticated
// UI was therefore never evaluated, and the audit could not fail for anything
// inside it.
//
// Sign in first, then replay the session cookies on every request. If sign-in is
// impossible, the run FAILS LOUDLY rather than silently auditing the redirect:
// an audit that reports on the wrong page is worse than no audit.
//
//   A11Y_EMAIL / A11Y_PASSWORD   credentials for a real account
//   A11Y_ALLOW_ANON=1            audit public routes only (explicit opt-out)
import { JSDOM } from "jsdom";
import axe from "axe-core";
import crypto from "node:crypto";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

const ROUTES = [
  "/",
  "/dashboard",
  "/map",
  "/pollution",
  "/species",
  "/risk",
  "/drones",
  "/alerts",
  "/reports",
  "/assistant",
  "/innovation",
  "/settings",
  "/about",
  "/status",
  "/security",
  "/login",
  "/signup",
];

// Reachable without a session (mirrors PUBLIC_PATHS in src/middleware.ts).
const PUBLIC_ROUTES = new Set([
  "/",
  "/about",
  "/status",
  "/security",
  "/login",
  "/signup",
]);

function decodeJwtPayload(token) {
  const [, body] = token.split(".");
  if (!body) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

/**
 * Produce a Cookie header for an authenticated request.
 * Preference order:
 *   1. A11Y_EMAIL / A11Y_PASSWORD → real POST /api/auth/login.
 *   2. AUTH_SECRET → mint a token the same way backend/src/routes/auth.ts does.
 *      The audit only READS pages, so a locally minted session is sufficient to
 *      reach the authenticated UI; it is never a substitute for the login test.
 */
async function getSessionCookie() {
  const email = process.env.A11Y_EMAIL;
  const password = process.env.A11Y_PASSWORD;
  if (email && password) {
    const res = await fetch(***REMOVED***${BASE_URL}/api/auth/login***REMOVED***, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      throw new Error(***REMOVED***A11Y_EMAIL login failed with HTTP ${res.status}***REMOVED***);
    }
    const setCookies = res.headers.getSetCookie?.() ?? [];
    const cookie = setCookies.map((c) => c.split(";")[0]).join("; ");
    if (!cookie) throw new Error("Login succeeded but returned no session cookie");
    return cookie;
  }

  const secret = process.env.AUTH_SECRET;
  if (secret) {
    // Mint with node:crypto (no extra dependency) exactly as
    // backend/src/routes/auth.ts issueToken() does: HS256 over
    // base64url(header).base64url(payload).
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(
      JSON.stringify({ id: "a11y-audit", role: "admin", email: "a11y@example.test", iat: now, exp: now ***REMOVED*** 3600 })
    ).toString("base64url");
    const sig = crypto.createHmac("sha256", secret).update(***REMOVED***${header}.${body}***REMOVED***).digest("base64url");
    return ***REMOVED***auth-token=${header}.${body}.${sig}***REMOVED***;
  }

  return null;
}

/** True when ***REMOVED***res***REMOVED*** was redirected to the login page (i.e. not really audited). */
function redirectedToLogin(res, route) {
  if (res.status >= 300 && res.status < 400) {
    const loc = res.headers.get("location") || "";
    return loc.includes("/login");
  }
  // Next may serve the login page with a 200 after a client-side redirect.
  return res.url?.includes("/login") && route !== "/login";
}

async function auditRoute(route, cookie) {
  const res = await fetch(***REMOVED***${BASE_URL}${route}***REMOVED***, {
    headers: cookie ? { cookie } : {},
    redirect: "manual",
  });

  if (redirectedToLogin(res, route)) {
    throw new Error(
      "unauthenticated — request was redirected to /login, so the page content was not audited"
    );
  }
  if (!res.ok) {
    throw new Error(***REMOVED***HTTP ${res.status}***REMOVED***);
  }

  const html = await res.text();
  const dom = new JSDOM(html, {
    url: ***REMOVED***${BASE_URL}${route}***REMOVED***,
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const { window } = dom;

  // jsdom has no canvas implementation; stub getContext so axe (and chart
  // libraries) don't throw "Not implemented" during analysis.
  window.HTMLCanvasElement.prototype.getContext = () => null;

  // Inject axe-core into the jsdom window and run it.
  window.eval(axe.source);
  const results = await window.axe.run(window.document, {
    runOnly: {
      type: "tag",
      values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
    },
    // color-contrast requires real layout/painting; unreliable under jsdom.
    rules: { "color-contrast": { enabled: false } },
    resultTypes: ["violations"],
  });
  return results.violations;
}

function printViolations(route, violations) {
  if (violations.length === 0) {
    console.log(***REMOVED***  ✅ ${route}***REMOVED***);
    return 0;
  }
  console.log(***REMOVED***  ❌ ${route} — ${violations.length} violation group(s)***REMOVED***);
  for (const v of violations) {
    console.log(***REMOVED***     • [${v.impact}] ${v.id}: ${v.help}***REMOVED***);
    console.log(***REMOVED***       ${v.helpUrl}***REMOVED***);
    const nodes = v.nodes.slice(0, 3);
    for (const n of nodes) {
      const target = Array.isArray(n.target) ? n.target.join(" ") : String(n.target);
      console.log(***REMOVED***       ↳ ${target}***REMOVED***);
    }
    if (v.nodes.length > 3) console.log(***REMOVED***       … and ${v.nodes.length - 3} more***REMOVED***);
  }
  return violations.length;
}

async function main() {
  console.log(***REMOVED***\n♿ DeepSea Guardian — axe accessibility audit***REMOVED***);
  console.log(***REMOVED***   Target: ${BASE_URL}\n***REMOVED***);

  const allowAnon = process.env.A11Y_ALLOW_ANON === "1";
  let cookie = null;
  let authNote = "unauthenticated (public routes only)";
  try {
    cookie = await getSessionCookie();
    if (cookie) {
      const payload = decodeJwtPayload(cookie.split("=")[1]?.split(";")[0] ?? "");
      authNote = ***REMOVED***authenticated as ${payload?.id ?? "session"}${process.env.A11Y_EMAIL ? " (password login)" : " (minted AUTH_SECRET token)"
        }***REMOVED***;
    }
  } catch (err) {
    console.log(***REMOVED***  ⚠️  Could not establish a session: ${err.message}***REMOVED***);
  }

  if (!cookie && !allowAnon) {
    console.log(
      ***REMOVED***\n❌ FAIL: no authenticated session. Set A11Y_EMAIL/A11Y_PASSWORD or AUTH_SECRET,\n***REMOVED*** ***REMOVED***
      ***REMOVED***   or set A11Y_ALLOW_ANON=1 to audit public routes only.\n***REMOVED***
    );
    process.exit(1);
  }

  const routes = cookie ? ROUTES : ROUTES.filter((r) => PUBLIC_ROUTES.has(r));
  console.log(***REMOVED***   Session: ${authNote}***REMOVED***);
  console.log(***REMOVED***   Routes:  ${routes.length}/${ROUTES.length}\n***REMOVED***);

  let total = 0;
  const failed = [];
  const skipped = [];
  for (const route of routes) {
    try {
      const violations = await auditRoute(route, cookie);
      total ***REMOVED***= printViolations(route, violations);
      if (violations.length) failed.push(route);
    } catch (err) {
      // A route that could not be genuinely audited is a FAILURE, not a pass.
      console.log(***REMOVED***  ❌ ${route} — could not audit (${err.message})***REMOVED***);
      skipped.push(route);
    }
  }

  const audited = routes.length - skipped.length;
  const ok = total === 0 && skipped.length === 0;
  console.log(
    ***REMOVED***\n${ok ? "✅ PASS" : "❌ FAIL"}: ${total} violation group(s) across ${audited}/${routes.length} routes audited***REMOVED*** ***REMOVED***
    (skipped.length ? ***REMOVED***, ${skipped.length} route(s) NOT audited***REMOVED*** : "") ***REMOVED***
    ***REMOVED***.\n***REMOVED***
  );
  process.exit(ok ? 0 : 1);
}

main();
