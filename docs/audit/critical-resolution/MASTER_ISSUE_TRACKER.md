# MASTER ISSUE TRACKER — DeepSea Guardian CIRM

## Mission Overview
All Phase 8***REMOVED*** development is on HOLD. Sole mission: resolve ten critical issues across Gates A–E.

## Gate A — Repository and Security Safety (IN PROGRESS)

| Issue | Title | Status | Root Cause | Blocker |
|-------|-------|--------|------------|---------|
| CIRM-01 | Review uncommitted changes | IN PROGRESS | 56 modified files, 12 untracked; credential in .env | None |
| CIRM-02 | Verify concurrent commit integration | IN PROGRESS | c2b1315 is HEAD merge; stabilization changes uncommitted on top | None |
| CIRM-03 | Resolve exposed administrator credential | BLOCKED | Plaintext ADMIN_PASSWORD in .env (***REMOVED******REDACTED-HISTORICAL-CREDENTIAL******REMOVED***); historical credential in git history (4bad035, 8ca2d32, 1d84505) | **User approval required for credential rotation** |

## Gate B — Runtime Reliability (NOT STARTED)

| Issue | Title | Status | Blocker |
|-------|-------|--------|---------|
| CIRM-04 | Docker image build and startup | NOT RUN | Docker daemon unavailable |
| CIRM-05 | Complete runtime end-to-end validation | NOT RUN | Depends on CIRM-04 |

## Gate C — Ingestion Security and Data Integrity (NOT STARTED)

| Issue | Title | Status | Blocker |
|-------|-------|--------|---------|
| CIRM-06 | Implement ingestion idempotency | NOT RUN | Depends on CIRM-05 |
| CIRM-07 | Implement replay attack protection | NOT RUN | Depends on CIRM-06 |

## Gate D — Public Deployment (NOT STARTED)

| Issue | Title | Status | Blocker |
|-------|-------|--------|---------|
| CIRM-08 | Verify public deployment | NOT RUN | Requires user approval for paid resources |

## Gate E — Physical and Scientific Validation (NOT STARTED)

| Issue | Title | Status | Blocker |
|-------|-------|--------|---------|
| CIRM-09 | Physical hardware validation | NOT RUN | No hardware available; requires user participation |
| CIRM-10 | Real-world scientific ML validation | NOT RUN | No real-world data available |

## Final Verification Gate (NOT STARTED)

All checks: NOT RUN

## Credential Incident — Immediate Actions Required

1. **Rotate ADMIN_PASSWORD** — currently ***REMOVED******REDACTED-HISTORICAL-CREDENTIAL******REMOVED*** in ***REMOVED***.env***REMOVED*** (gitignored, active)
2. **Rotate AUTH_SECRET** — currently ***REMOVED******REDACTED-HISTORICAL-CREDENTIAL******REMOVED*** in ***REMOVED***.env***REMOVED*** (gitignored, active)
3. **Historical exposure** — plaintext admin password in git history at commits 4bad035, 8ca2d32, 1d84505 (removed from working tree in df549a2)
4. **Do NOT rewrite history** without explicit user approval
5. **Do NOT commit or push** without user approval