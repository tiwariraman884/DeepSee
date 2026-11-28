# DeepSea Guardian — Non-Functional Requirements (NFRs)

**Date:** 2026-11-28  
**Important:** Proposed targets below are **engineering objectives for production readiness**, NOT achieved SLAs. Measured baselines are explicitly separated from unverified targets.

---

## 1. NFR Targets, Baselines, and Measurement Methods

| ID | Category | Proposed Target (SLO / Acceptance) | Measured Baseline (Current) | Status / Gap | Measurement Method |
|---|---|---|---|---|---|
| **NFR-01** | Availability | 99.9% monthly (~43.8m downtime/mo) | Not measured over 30d; single-node Docker verified on-demand | ***REMOVED***UNVERIFIED***REMOVED*** | Synthetic ***REMOVED***/api/ready***REMOVED*** probe every 30s ***REMOVED*** uptime calculation in staging/prod. |
| **NFR-02** | Standard API Latency | p95 <= 300 ms under initial prod workload (100 devices) | Not benchmarked under load; unit supertest calls < 50 ms | ***REMOVED***UNVERIFIED***REMOVED*** | k6 / autocannon load test against ***REMOVED***/api/sensors***REMOVED***, ***REMOVED***/api/alerts***REMOVED***, ***REMOVED***/api/dashboard***REMOVED***. |
| **NFR-03** | Telemetry Acceptance Latency | p95 <= 500 ms for ***REMOVED***POST /api/sensors/ingest***REMOVED*** (signed v2 ***REMOVED*** DB reserve) | Single-request local Docker < 100 ms; ML round-trip ~1-5 ms in RAM | ***REMOVED***UNVERIFIED_AT_LOAD***REMOVED*** | Concurrent signed ingest load test (100–1,000 devices) measuring HTTP p50/p95/p99. |
| **NFR-04** | ML Inference Latency | Anomaly p95 <= 25 ms; Species image classify p95 <= 1,500 ms | Anomaly ~1-5 ms (in-process NDJSON); Species PyTorch ~3-6 s cold load, <1s warm | ***REMOVED***PARTIALLY_MEASURED***REMOVED*** | ***REMOVED***runtimeMetrics.ts***REMOVED*** histograms (***REMOVED***mlInferenceLatencyMs***REMOVED***). |
| **NFR-05** | Data Durability | Zero silent loss of acknowledged (***REMOVED***202***REMOVED***) telemetry on crash/restart | Verified for simulated crash via ***REMOVED***GC-09***REMOVED*** (***REMOVED***ingestion_records***REMOVED*** recovery) | ***REMOVED***PASS_IN_TESTS***REMOVED*** | Kill-9 / restart chaos test mid-ingestion; assert 100% persisted count. |
| **NFR-06** | Duplicate Prevention | Zero duplicate readings/alerts/missions within retry & recovery model | Verified in ***REMOVED***GC-01***REMOVED***, ***REMOVED***GC-08***REMOVED***, ***REMOVED***GC-09***REMOVED*** (SQLite unique constraints) | ***REMOVED***PASS_IN_TESTS***REMOVED*** | 5-way concurrent duplicate anomaly test ***REMOVED*** restart replay test. |
| **NFR-07** | Recovery Point Objective (RPO) | <= 15 minutes | Current nightly/manual backup RPO = up to 24h (***REMOVED***UNVERIFIED***REMOVED*** for 15m) | ***REMOVED***GAP_FOR_PROD***REMOVED*** | Requires PostgreSQL WAL archiving / PITR or 15-min incremental snapshots. |
| **NFR-08** | Recovery Time Objective (RTO) | <= 60 minutes | File restore measured at 16 ms (3.09 MB); Docker cold start ~90 s | ***REMOVED***FEASIBLE_LOCAL***REMOVED*** | Timed end-to-end DR drill from empty host to ***REMOVED***/api/ready == 200***REMOVED***. |
| **NFR-09** | Sustained Runtime | 72-hour continuous soak test with stable memory/FD/disk growth | Not yet executed | ***REMOVED***UNVERIFIED***REMOVED*** | 72h Docker soak with virtual simulator ***REMOVED*** memory/RSS/WAL/handle monitoring. |
| **NFR-10** | Security Hygiene | 0 unresolved critical vulnerabilities; 0 plaintext secrets in repo | Working-tree secret scan = 0; external host creds & Git history pending rotation | ***REMOVED***BLOCKED_GATE_D***REMOVED*** | ***REMOVED***scripts/secret-scan.js***REMOVED***, ***REMOVED***npm audit***REMOVED***, CI security gate. |
| **NFR-11** | Accessibility | WCAG 2.2 AA compliance across core dashboard views | ***REMOVED***axe-core***REMOVED*** scripts exist (***REMOVED***npm run a11y***REMOVED***), full AA audit not closed | ***REMOVED***UNVERIFIED***REMOVED*** | Automated ***REMOVED***axe-core***REMOVED*** CI ***REMOVED*** keyboard/contrast manual audit. |
| **NFR-12** | Backup Integrity | 100% of backups have SHA-256 manifest ***REMOVED*** ***REMOVED***integrity_check=ok***REMOVED*** | Verified in ***REMOVED***dbMaintenance.test.ts***REMOVED*** and restore drill | ***REMOVED***PASS_SQLITE***REMOVED*** | Automated restore-drill verification before pruning old backups. |

---

## 2. Feasibility Assessment
- **Achievable now on single-node Docker:** NFR-02, NFR-03 (up to ~100 devices), NFR-05, NFR-06, NFR-08, NFR-12.
- **Requires S02 (PostgreSQL ***REMOVED*** Outbox):** NFR-07 (***REMOVED***<= 15m***REMOVED*** RPO via WAL/PITR) and NFR-03 at ***REMOVED***1,000***REMOVED******REMOVED*** devices without SQLite write-lock contention.
- **Requires Stage I soak & Gate D ops:** NFR-01 (99.9% monitoring), NFR-09 (72h soak), NFR-10 (external credential rotation).
