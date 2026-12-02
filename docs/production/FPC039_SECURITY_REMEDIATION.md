# FPC-039 Security Remediation and RDY-01 Verification

Verification date: 2026-12-02 IST

## Status

- Available-patch backend remediation: VERIFIED
- RDY-01 startup readiness correction: VERIFIED
- FPC-039 formal closure: OPEN
- Residual risk acceptance: PENDING
- Production promotion: NOT PERFORMED

## Verified image

Image: deepsea-backend:fpc039-rdy01

Image ID:
sha256:701df310efc169ded0f33b4efa02eb44d7110c385ce26e69a23afdca70c4c1ac

Build-time Git HEAD:
a8c23e2b9bb9a2a10cc2d0eca8232abef0882e4a

The image was built from an uncommitted working tree.
It is not a frozen, commit-identical production release.

## Security results

| Metric | Before | After |
|---|---:|---:|
| Total HIGH/CRITICAL findings | 81 | 77 |
| HIGH | 79 | 77 |
| CRITICAL | 2 | 0 |
| Findings with fixes listed | 4 | 0 |
| Newly introduced findings | - | 0 |

Residual findings: 77 HIGH across 22 unique CVEs.
70 findings affected; 7 findings fix_deferred.

## Remediation

- Moved tsx 4.23.5 to production dependencies.
- Removed the second npm install operation.
- Restricted container dependency installation to production.
- Excluded backend/node_modules from the Docker build context.

Removed findings:
- CVE-2024-4068: braces 2.3.2
- CVE-2026-137199: cross-spawn 6.0.6
- CVE-2026-137199: cross-spawn 7.0.6
- CVE-2026-118664: decode-uri-component 0.2.2

These findings were removed from the candidate runtime image.
Development dependency remediation is not established.

## OS and isolation evidence

- Debian 13.8.
- Configured Debian repositories report zero available upgrades.
- Runtime UID: 1000.
- Effective, permitted and bounding capabilities: zero.
- NoNewPrivs: 1.
- Seccomp filtering enabled.

Static source screening does not prove non-exploitability.
Individual residual CVE dispositions remain subject to review.
No vulnerability suppression or blanket risk waiver was applied.

## RDY-01

Root cause:
Readiness omitted sensor pipeline activation.

Corrected criteria:
Database ready AND ML ready AND sensor pipeline active
AND storage healthy.

Verification:
- Existing targeted regression suite: 7/7 passed.
- Database migrations: 7/7.
- Premature HTTP 200: not observed after correction.
- HTTP 503 during inactive pipeline startup: observed.
- First observed full readiness: 29.81 seconds.
- Consecutive successful readiness checks: 3.
- Temporary test resources removed.

## Evidence

Scanner: Trivy 0.76.2.
Final scan reused the existing vulnerability database.

External local evidence files:
- backend.json
- backend-fpc039-candidate.json
- backend-fpc039-rdy01.json
- fpc039-residual-vulnerabilities.csv
- fpc039-os-updates.txt
- fpc039-final-readiness.json
- rdy01-final-regression.json
- fpc039-final-summary.json

## Remaining conditions

- Residual vulnerability applicability and risk approval.
- Other production service image security disposition.
- Development and CI dependency security disposition.
- VFD-09 source reconciliation.
- Frozen release verification.

FPC-039 must not be marked closed solely because no
additional patches are currently listed by the scanner.