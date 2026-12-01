# DeepSea Guardian — Non-Functional Requirements (NFRs)

**Date:** 2026-11-28  
**Important:** Proposed targets below are **engineering objectives for production readiness**, NOT achieved SLAs. Measured baselines are explicitly separated from unverified targets.

---

## 1. NFR Targets, Baselines, and Measurement Methods

| ID | Category | Proposed Target (SLO / Acceptance) | Measured Baseline (Current) | Status / Gap | Measurement Method |
|---|---|---|---|---|---|
| **NFR-01** | Availability | 99.9% monthly (~43.8m downtime/mo) | Not measured over 30d; single-node Docker verified on-demand | `UNVERIFIED` | Synthetic `/api/ready` probe every 30s + uptime calculation in staging/prod. |
| **NFR-02** | Standard API Latency | p95 <= 300 ms under initial prod workload (100 devices) | Not benchmarked under load; unit supertest calls < 50 ms | `UNVERIFIED` | k6 / autocannon load test against `/api/sensors`, `/api/alerts`, `/api/dashboard`. |
| **NFR-03** | Telemetry Acceptance Latency | p95 <= 500 ms for `POST /api/sensors/ingest` (signed v2 + DB reserve) | Single-request local Docker < 100 ms; ML round-trip ~1-5 ms in RAM | `UNVERIFIED_AT_LOAD` | Concurrent signed ingest load test (100–1,000 devices) measuring HTTP p50/p95/p99. |
| **NFR-04** | ML Inference Latency | Anomaly p95 <= 25 ms; Species image classify p95 <= 1,500 ms | Anomaly ~1-5 ms (in-process NDJSON); Species PyTorch ~3-6 s cold load, <1s warm | `PARTIALLY_MEASURED` | `runtimeMetrics.ts` histograms (`mlInferenceLatencyMs`). |
| **NFR-05** | Data Durability | Zero silent loss of acknowledged (`202`) telemetry on crash/restart | Verified for simulated crash via `GC-09` (`ingestion_records` recovery) | `PASS_IN_TESTS` | Kill-9 / restart chaos test mid-ingestion; assert 100% persisted count. |
| **NFR-06** | Duplicate Prevention | Zero duplicate readings/alerts/missions within retry & recovery model | Verified in `GC-01`, `GC-08`, `GC-09` (SQLite unique constraints) | `PASS_IN_TESTS` | 5-way concurrent duplicate anomaly test + restart replay test. |
| **NFR-07** | Recovery Point Objective (RPO) | <= 15 minutes | Current nightly/manual backup RPO = up to 24h (`UNVERIFIED` for 15m) | `GAP_FOR_PROD` | Requires PostgreSQL WAL archiving / PITR or 15-min incremental snapshots. |
| **NFR-08** | Recovery Time Objective (RTO) | <= 60 minutes | File restore measured at 16 ms (3.09 MB); Docker cold start ~90 s | `FEASIBLE_LOCAL` | Timed end-to-end DR drill from empty host to `/api/ready == 200`. |
| **NFR-09** | Sustained Runtime | 72-hour continuous soak test with stable memory/FD/disk growth | Not yet executed | `UNVERIFIED` | 72h Docker soak with virtual simulator + memory/RSS/WAL/handle monitoring. |
| **NFR-10** | Security Hygiene | 0 unresolved critical vulnerabilities; 0 plaintext secrets in repo | Working-tree secret scan = 0; external host creds & Git history pending rotation | `BLOCKED_GATE_D` | `scripts/secret-scan.js`, `npm audit`, CI security gate. |
| **NFR-11** | Accessibility | WCAG 2.2 AA compliance across core dashboard views | `axe-core` scripts exist (`npm run a11y`), full AA audit not closed | `UNVERIFIED` | Automated `axe-core` CI + keyboard/contrast manual audit. |
| **NFR-12** | Backup Integrity | 100% of backups have SHA-256 manifest + `integrity_check=ok` | Verified in `dbMaintenance.test.ts` and restore drill | `PASS_SQLITE` | Automated restore-drill verification before pruning old backups. |

---

## 2. Feasibility Assessment
- **Achievable now on single-node Docker:** NFR-02, NFR-03 (up to ~100 devices), NFR-05, NFR-06, NFR-08, NFR-12.
- **Requires S02 (PostgreSQL + Outbox):** NFR-07 (`<= 15m` RPO via WAL/PITR) and NFR-03 at `1,000+` devices without SQLite write-lock contention.
- **Requires Stage I soak & Gate D ops:** NFR-01 (99.9% monitoring), NFR-09 (72h soak), NFR-10 (external credential rotation).
