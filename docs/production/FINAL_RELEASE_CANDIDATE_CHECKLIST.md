# DeepSea Guardian — Final Release Candidate Checklist (T08)

**Candidate Tags:** `deepsea-t08-backend:candidate`, `deepsea-t08-frontend:candidate`  
**Status:** `T08_COMPLETE` | `T09_READY` | `PUBLIC_DEPLOYMENT_BLOCKED`

| Gate | Requirement | Status | Evidence |
|---|---|---|---|
| **REG-01** | Backend TypeScript + PG16 Jest suite (`32/32`, `240/240`) | **PASS** | `BE_TSC_EXIT=0`, `32/32` suites / `240/240` tests on PG16 |
| **REG-02** | Frontend `tsc`, `eslint`, unit tests (`36/36`), `next build` (`96/96`), `axe-core` (`17/17`) | **PASS** | `TSC_EXIT=0`, `LINT_EXIT=0`, `FE_TEST_EXIT=0`, `A11Y_EXIT=0` |
| **REG-03** | Python ML artifact & synthetic eval (`verify_artifacts.py`, `evaluate_anomaly.py`) | **PASS** | `VERIFY_EXIT=0`, `EVAL_EXIT=0` (`F1=0.752`) |
| **REG-04** | Prod `npm audit --omit=dev` (`0` vulns) & `secret-scan` (`0` findings) | **PASS** | `backend` & `frontend` prod audit `0`; `SCAN_EXIT=0` |
| **REG-05** | Reproducible candidate Docker images + Trivy `HIGH,CRITICAL` scan | **PASS (Partial FPC-039)** | `frontend:0H/0C`, `backend:84H/0C`, `6-svc total:139H/1C`, `0` secrets |
| **REG-06** | 6-service stack + HTTPS (`8443`) E2E signed v2 -> mission -> PDF + `MODEL_NOT_APPLICABLE` | **PASS** | `VERIFY_STACK_EXIT=0`; `pdf=200 (%PDF-1.3)`; `not_applicable=1` |
| **REG-07** | Scientific data import/replay + `/api/datasets/stations/geo` + SSE | **PASS** | `noaaImport=201`, `stationsGeo=200 (4)`, `replay=201/200`, `46` SSE events |
| **REG-08** | Prometheus + Grafana + `DeepSeaPostgresDown` outage/recovery + `pg-backup-restore.js` | **PASS** | `DeepSeaPostgresDown=pending`, `READY_RECOVERED=200`, restore `669 ms` (`0` wrong-key/corrupt bypass) |
| **REG-09** | 10-minute 100-device Nginx workload preflight (`~3.3 req/s`) + outbox reconciliation | **PASS** | `1928/1928` HTTP `202`, ingest `p95=46.94ms`, max API `p95=73.52ms`, `1928/1928` outbox `done` |
| **REG-10** | Operator/scientific blockers accurately preserved (`32` resolved / `13` open) | **PASS** | `PUBLIC_DEPLOYMENT_BLOCKED`; T09 72h soak not started |
