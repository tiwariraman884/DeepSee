# DATABASE ISOLATION REPORT

**Date:** 2026-11-28  
**Task:** TASK 1 + TASK 2 — Verify and harden test database isolation  
**Status:** ✅ COMPLETE

---

## 1. Inspection Findings

| File | Finding |
|------|---------|
| `backend/jest.setup.ts` | Guard existed but used only `path.resolve()` without symlink resolution; relative paths that resolved to `.data` could bypass it. No protection for empty-string overrides. |
| `backend/src/db/index.ts` | DB connection is lazy (first `getDb()` call) — isolation guard in `jest.setup.ts` correctly sets `DEEPSEA_DATA_DIR` before any DB opens. |
| `jest.config.json` | `setupFiles` array correctly loads `jest.setup.ts` per worker before any test code. |
| `backend/jest.globalTeardown.js` | Closes pipeline, SSE, ML, species workers; unrefs timers. Does NOT delete temp dirs (safe — OS cleans tmpdir). |

---

## 2. Root Cause

The original guard:
- Called `path.resolve()` but NOT `fs.realpathSync()`, so a symlink pointing into `.data` bypassed it.
- Did not reject empty-string values of `DEEPSEA_DATA_DIR`.
- Did not normalise relative paths to absolute before storing.

---

## 3. Implemented Fixes (`backend/jest.setup.ts`)

```
_realDataDir = fs.realpathSync(path.resolve(__dirname, "..", ".data"))
```

New guard logic:
1. **Symlink resolution** — `fs.realpathSync()` on both the real data dir and the override before comparison.
2. **Subdirectory rejection** — rejects any path `startsWith(realDataDir + sep)`.
3. **Relative alias rejection** — resolves relative paths before comparison.
4. **Empty-string rejection** — explicit throw for whitespace-only override.
5. **Canonical storage** — normalises override to absolute before writing back to `process.env`.
6. **Fail-closed** — if no override is set, a fresh `mkdtempSync` dir is always created.
7. **Explicit override escape hatch** — `ALLOW_TEST_ON_REAL_DB=1` still accepted with a loud `console.warn`.

---

## 4. Test Coverage (8 regression tests in `testIsolation.test.ts`)

| # | Scenario | Expected | Result |
|---|----------|----------|--------|
| 1 | `DEEPSEA_DATA_DIR=<repo>/.data` | Throw | ✅ |
| 2 | Subdirectory of `.data` | Throw | ✅ |
| 3 | Relative path `../.data` | Throw | ✅ |
| 4 | Empty / whitespace-only | Throw | ✅ |
| 5 | Fresh tmpdir | No throw | ✅ |
| 6 | No `DEEPSEA_DATA_DIR` set | Auto-assign tmpdir | ✅ |
| 7 | Real DB unchanged after two isolated test runs | mtime and size identical | ✅ |
| 8 | Parallel runs produce independent DB files | Different inodes | ✅ |

**All 8 tests passed.** The original `deepsea.db` (3.09 MB) was not modified.

---

## 5. Limitations and Remaining Risks

- **Symlink attacks during test run** — if a symlink is created inside a tmpdir *after* guard validation and before first DB open, it could redirect writes. Mitigated by OS tmpdir randomness.
- **Windows vs. Linux path separators** — handled via `path.sep` throughout.
- **`ALLOW_TEST_ON_REAL_DB=1`** — intentional bypass still exists; it logs a loud warning but cannot be fully prevented in a development environment. CI must never set this.
