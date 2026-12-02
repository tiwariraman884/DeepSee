# VFD-09 Final Evidence Reconciliation

Date: 2026-12-02
Tested source commit: 6c09d6462d02cc7b5ccfa5231518e78814f45fbe
Candidate image: deepsea-backend:rec08-6c09d6462d02-d26ea3e1
Image ID: sha256:61185522f85e3d91a3a3ab61c7d112b37fc8c1fcd986c7be120ac7e3fc9c6265

## Disposition

Local targeted reconciliation complete.
Formal production acceptance remains pending.
This report supersedes unsupported performance claims
in VFD09_INTEGRATED_RUNTIME_VERIFICATION.md.

## Reconciliation Matrix

| ID | Scope | Result |
|---|---|---|
| REC-01 | Fail-closed retention | Targeted PASS |
| REC-02 | ML worker lifecycle | 6/6 mocked tests PASS |
| REC-03 | SQL adapter compatibility | Corrected |
| REC-04 | Observability and durable outbox | SQLite and PostgreSQL PASS |
| REC-05 | ML artifact integrity | PASS |
| REC-06 | Signed-device performance | PASS |
| REC-07 | Clean committed build context | PASS |
| REC-08 | Final candidate evidence | Collected and reconciled |

## Runtime Performance

- Duration: 600 seconds
- Independently signed virtual devices: 100
- Bound sensor stations: 1
- Attempted readings: 3000
- Accepted readings: 3000
- Persisted unique readings: 3000
- Ingestion p50: 21.31 ms
- Ingestion p95: 40.56 ms
- Ingestion p99: 47.36 ms
- API p95: 31.99 ms
- HTTP 429: 0
- HTTP 409: 0
- HTTP 5xx: 0
- Unfinished outbox events: 0
- Retried outbox events: 0
- SSE delivery coverage: 100 percent
- Missions: 7
- Duplicate mission groups: 0
- Stranded reservations: 0
- Provenance: hardware_test / SYNTHETIC
- Production rate limit changes: none
- Physical hardware tested: no

## Security

- HIGH findings: 77
- CRITICAL findings: 0
- Patchable HIGH/CRITICAL findings: 0
- Unique residual CVEs: 22
- Image secret findings: 0
- Vulnerability database: cached Trivy database
- FPC-039: OPEN
- Production promotion: not performed

## Evidence

- Performance run: 52360249130d
- Performance evidence SHA256: E1EC5FA2A931D261936AE53BCEE52A6CC320ED3170C8EBF81251F9C3B1650F64
- External reports:
  - rec06-signed-52360249130d.json
  - rec-postgres-a0ba7946.json
  - backend-rec08-final.json
  - backend-rec08-secrets.json
  - rec08-final-summary.json

External evidence is retained in DeepSea-Security-Reports.

Earlier failed performance attempts are retained.
The shared-admin workload exceeded its identity rate limit.
The accepted signed-device workload used unchanged security limits.

## Outstanding Limitations

- BOOT-01: secure first-admin provisioning not verified.
- Actual SQLite application-schema retention compatibility.
- Real Python process crash recovery and remote ML transport.
- Residual vulnerability applicability and risk acceptance.
- Security verification of remaining release images.
- Independent scientific validation.
- T09 continuous 72-hour soak.
- Existing frontend lockfile change not included.
- No public deployment or remote push performed.

The signed-device result is synthetic software evidence.
It is not physical hardware or scientific field validation.
