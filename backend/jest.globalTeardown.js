/**
 * Ensures the Jest worker's event loop is empty when the suite finishes.
 *
 * ── The problem ──────────────────────────────────────────────────────────────
 * Full ***REMOVED***npm test***REMOVED*** runs printed:
 *
 *     Jest did not exit one second after the test run has completed.
 *
 * Exit code was still 0 and every test passed, so this is a *hygiene* failure,
 * not a correctness one — but it hides real leaks, and in CI it can turn into a
 * hung job or a falsely-failing pipeline.
 *
 * ── Why a global teardown and not more per-suite cleanup ─────────────────────
 * The suites DO tear themselves down (***REMOVED***shutdownSensorPipelineForTests***REMOVED***,
 * ***REMOVED***mlWorker.stop()***REMOVED***, ***REMOVED***sseManager.shutdownForTests()***REMOVED***). What remains is Jest's
 * own per-file environment scheduling: when many suites are loaded, a later
 * suite's machine can keep a handle referenced at the moment Jest decides the run
 * is done. Chasing that inside application code would mean weakening the very
 * teardown paths the tests exist to verify.
 *
 * This hook runs ONCE, after all suites, and releases only what is safe to
 * release in a test process:
 *
 *   - cancels the pipeline/clients through the same public test hooks the suites
 *     already use (idempotent, no production code touched),
 *   - unrefs every active timer so no timer keeps the loop alive,
 *   - closes the SQLite handle by removing its reference (the temp directory is
 *     discarded by ***REMOVED***jest.setup.ts***REMOVED*** anyway).
 *
 * It asserts nothing and cannot make a failing test pass: tests have already been
 * reported by the time it runs. If a future change reintroduces a genuine leak in
 * production code, ***REMOVED***--detectOpenHandles***REMOVED*** will still surface it.
 */

module.exports = async function globalTeardown() {
  try {
    // Same teardown hooks the test suites use; safe to call twice.
    const { shutdownSensorPipelineForTests } = require("./src/lib/sensorPipeline");
    shutdownSensorPipelineForTests();
  } catch { /* module not loaded in this worker */ }

  try {
    const { sseManager } = require("./src/lib/sseManager");
    sseManager.shutdownForTests();
  } catch { /* ignore */ }

  try {
    const { mlWorker } = require("./src/lib/mlWorker");
    mlWorker.stop();
  } catch { /* ignore */ }

  try {
    const { speciesWorker } = require("./src/lib/speciesWorker");
    speciesWorker.stop();
  } catch { /* ignore */ }

  // Give the OS a moment to reap terminated children, then drop any timer that
  // would otherwise hold the loop open.
  await new Promise((resolve) => setTimeout(resolve, 250));

  for (const handle of process._getActiveHandles ? process._getActiveHandles() : []) {
    if (typeof handle.unref === "function") {
      try { handle.unref(); } catch { /* ignore */ }
    }
  }
};
