/**
 * Patch `esbuild-jest`'s jest.mock detection heuristic.
 *
 * ── The bug ──────────────────────────────────────────────────────────────────
 * esbuild-jest decides whether a file needs Babel's hoisting pass with:
 *
 *     if (sources.code.indexOf("ock(") >= 0 || opts.instrument) { …babel… }
 *
 * `indexOf("ock(")` is a substring test, so it also matches **`lock(`** and
 * **`block(`** — any file containing `.lock(`, `db.lock(`, `block(` … is sent
 * through Babel. Babel then emits `oo_`-prefixed temporary variables, which
 * esbuild cannot parse back from stdin; the suite fails with
 *
 *     Transform failed … ERROR: Expected ";" but found ":"
 *     <stdin>:240:13   (or similar)
 *
 * Intermittently — it depends on whether Babel's transform cache was warm, which
 * is why the same file passed and failed on consecutive runs.
 *
 * ── The fix ──────────────────────────────────────────────────────────────────
 * Match the real intent instead of a substring: a `jest.mock(...)`-family call.
 * `opts.instrument` is preserved unchanged.
 *
 * This runs from `postinstall` so `npm ci` / `npm install` cannot reintroduce the
 * bug. It is idempotent and a no-op when esbuild-jest is absent (CI installs
 * production deps only).
 */
const fs = require("fs");
const path = require("path");

const TARGET = path.join(__dirname, "..", "node_modules", "esbuild-jest", "esbuild-jest.js");

const ORIGINAL = 'if (sources.code.indexOf("ock(") >= 0 || (opts === null || opts === void 0 ? void 0 : opts.instrument)) {';
const PATCHED = 'if (/\\bjest\\.(mock|unmock|doMock|enableAutomock)\\(/.test(sources.code) || (opts === null || opts === void 0 ? void 0 : opts.instrument)) {';

function main() {
  if (!fs.existsSync(TARGET)) {
    console.log("[patch-esbuild-jest] esbuild-jest not installed — nothing to do.");
    return;
  }

  const source = fs.readFileSync(TARGET, "utf8");

  if (source.includes(PATCHED)) {
    console.log("[patch-esbuild-jest] already patched.");
    return;
  }

  if (!source.includes(ORIGINAL)) {
    // Upstream changed the line. Do not guess: fail loudly so the reason a suite
    // mysteriously started transforming is visible rather than silent.
    console.error(
      "[patch-esbuild-jest] Could not find the expected line in esbuild-jest.\n" +
      "  The package may have been updated. Re-check whether the `ock(` heuristic\n" +
      "  still exists before removing this patch."
    );
    process.exitCode = 1;
    return;
  }

  fs.writeFileSync(TARGET, source.replace(ORIGINAL, PATCHED), "utf8");
  console.log("[patch-esbuild-jest] patched jest.mock detection heuristic.");
}

main();
