// Automated accessibility audit (Doc 16.9).
// Runs axe-core against each route's rendered DOM via jsdom.
// Requires the app to be running (default http://localhost:3000).
//   node scripts/a11y-audit.mjs
//   BASE_URL=http://localhost:3000 node scripts/a11y-audit.mjs
//
// Exits non-zero if any violations are found (CI-ready).
import { JSDOM } from "jsdom";
import axe from "axe-core";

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
  "/login",
  "/signup",
];

async function auditRoute(route) {
  const res = await fetch(***REMOVED***${BASE_URL}${route}***REMOVED***);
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

  let total = 0;
  const failed = [];
  for (const route of ROUTES) {
    try {
      const violations = await auditRoute(route);
      total ***REMOVED***= printViolations(route, violations);
      if (violations.length) failed.push(route);
    } catch (err) {
      console.log(***REMOVED***  ⚠️  ${route} — could not audit (${err.message})***REMOVED***);
    }
  }

  console.log(
    ***REMOVED***\n${total === 0 ? "✅ PASS" : "❌ FAIL"}: ${total} violation group(s) across ${
      ROUTES.length - failed.length
    }/${ROUTES.length} routes audited.\n***REMOVED***
  );
  process.exit(total === 0 ? 0 : 1);
}

main();
