# DATABASE ISOLATION REPORT

**Date:** 2026-11-28  
**Task:** TASK 1 ***REMOVED*** TASK 2 — Verify and harden test database isolation  
**Status:** ✅ COMPLETE

---

## 1. Inspection Findings

| File | Finding |
|------|---------|
| ***REMOVED***backend/jest.setup.ts***REMOVED*** | Guard existed but used only ***REMOVED***path.resolve()***REMOVED*** without symlink resolution; relative paths that resolved to ***REMOVED***.data***REMOVED*** could bypass it. No protection for empty-string overrides. |
| ***REMOVED***backend/src/db/index.ts***REMOVED*** | DB connection is lazy (first ***REMOVED***getDb()***REMOVED*** call) — isolation guard in ***REMOVED***jest.setup.ts***REMOVED*** correctly sets ***REMOVED***DEEPSEA_DATA_DIR***REMOVED*** before any DB opens. |
| ***REMOVED***jest.config.json***REMOVED*** | ***REMOVED***setupFiles***REMOVED*** array correctly loads ***REMOVED***jest.setup.ts***REMOVED*** per worker before any test code. |
| ***REMOVED***backend/jest.globalTeardown.js***REMOVED*** | Closes pipeline, SSE, ML, species workers; unrefs timers. Does NOT delete temp dirs (safe — OS cleans tmpdir). |

---

## 2. Root Cause

The original guard:
- Called ***REMOVED***path.resolve()***REMOVED*** but NOT ***REMOVED***fs.realpathSync()***REMOVED***, so a symlink pointing into ***REMOVED***.data***REMOVED*** bypassed it.
- Did not reject empty-string values of ***REMOVED***DEEPSEA_DATA_DIR***REMOVED***.
- Did not normalise relative paths to absolute before storing.

---

## 3. Implemented Fixes (***REMOVED***backend/jest.setup.ts***REMOVED***)

***REMOVED******REMOVED******REMOVED***
_realDataDir = fs.realpathSync(path.resolve(__dirname, "..", ".data"))
***REMOVED******REMOVED******REMOVED***

New guard logic:
1. **Symlink resolution** — ***REMOVED***fs.realpathSync()***REMOVED*** on both the real data dir and the override before comparison.
2. **Subdirectory rejection** — rejects any path ***REMOVED***startsWith(realDataDir ***REMOVED*** sep)***REMOVED***.
3. **Relative alias rejection** — resolves relative paths before comparison.
4. **Empty-string rejection** — explicit throw for whitespace-only override.
5. **Canonical storage** — normalises override to absolute before writing back to ***REMOVED***process.env***REMOVED***.
6. **Fail-closed** — if no override is set, a fresh ***REMOVED***mkdtempSync***REMOVED*** dir is always created.
7. **Explicit override escape hatch** — ***REMOVED***ALLOW_TEST_ON_REAL_DB=1***REMOVED*** still accepted with a loud ***REMOVED***console.warn***REMOVED***.

---

## 4. Test Coverage (8 regression tests in ***REMOVED***testIsolation.test.ts***REMOVED***)

| # | Scenario | Expected | Result |
|---|----------|----------|--------|
| 1 | ***REMOVED***DEEPSEA_DATA_DIR=<repo>/.data***REMOVED*** | Throw | ✅ |
| 2 | Subdirectory of ***REMOVED***.data***REMOVED*** | Throw | ✅ |
| 3 | Relative path ***REMOVED***../.data***REMOVED*** | Throw | ✅ |
| 4 | Empty / whitespace-only | Throw | ✅ |
| 5 | Fresh tmpdir | No throw | ✅ |
| 6 | No ***REMOVED***DEEPSEA_DATA_DIR***REMOVED*** set | Auto-assign tmpdir | ✅ |
| 7 | Real DB unchanged after two isolated test runs | mtime and size identical | ✅ |
| 8 | Parallel runs produce independent DB files | Different inodes | ✅ |

**All 8 tests passed.** The original ***REMOVED***deepsea.db***REMOVED*** (3.09 MB) was not modified.

---

## 5. Limitations and Remaining Risks

- **Symlink attacks during test run** — if a symlink is created inside a tmpdir *after* guard validation and before first DB open, it could redirect writes. Mitigated by OS tmpdir randomness.
- **Windows vs. Linux path separators** — handled via ***REMOVED***path.sep***REMOVED*** throughout.
- *****REMOVED***ALLOW_TEST_ON_REAL_DB=1***REMOVED***** — intentional bypass still exists; it logs a loud warning but cannot be fully prevented in a development environment. CI must never set this.
