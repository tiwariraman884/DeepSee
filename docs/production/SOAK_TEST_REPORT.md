# Performance Baseline & Production Soak Report (FPC-043 & FPC-044)

## 1. 10-Minute 100-Device Staging Preflight (`FPC-044` Resolved / `FPC-043` Preflight)
- **Target:** `http://127.0.0.1:8080` (Nginx `1.27-alpine` → `deepsea-fpc-backend:v2` [`sha256:59ebed23...`, `1536m` limit] → `postgres:16-alpine` [`sha256:f2f98726...`]); subsequent `FPC-039` candidate images: `deepsea-fpc-backend:v3` (`sha256:bcbf9dfc...`), `deepsea-fpc-frontend:v3` (`sha256:04ab1506...`), `nginx:1.31.10-alpine` (`sha256:7fc0fb4a...`).
- **Command:** `node scripts/s11-benchmark.mjs --base-url http://127.0.0.1:8080 --devices 100 --multi-device --batch-size 1 --interval-ms 300 --duration-s 600`
- **Ingestion (`100` signed Protocol v2 devices `esp32_001`–`esp32_100`):**
  - `submitted`: `1910` | `achievedRps`: `3.18 req/s`
  - `statusCounts`: **`{"202": 1910}`** (`0` `429`s, `0` errors)
  - Latency: `p50=28.61 ms`, `p95=93.65 ms`, `p99=372.02 ms`, `max=1411.29 ms`
- **PostgreSQL Reconciliation:** `ingestion_records=1911`, `outbox_events(status='done')=1911`, `pending/processing/dead=0` (`1` E2E reading + `1910` preflight readings = `100%` parity).
- **Container Memory (`docker stats` at end of 10m run):**
  - `deepsea-fpc-backend`: `668.1 MiB / 1.5 GiB` (`43.50%`)
  - `deepsea-fpc-frontend`: `131.1 MiB / 1 GiB` (`12.80%`)
  - `deepsea-fpc-pg`: `47.12 MiB` | `deepsea-fpc-nginx`: `10.58 MiB`
- **API Latency (`errors=0`, `rateLimited=0`):** `/api/ready` `p95=15.66ms`, `/api/dashboard/overview` `p95=22.43ms`, `/api/sensors` `p95=17.83ms`, `/api/alerts` `p95=15.42ms`, `/api/drones` `p95=16.38ms`, `/api/missions` `p95=17.08ms`, `/api/reports` `p95=23.97ms`, `/api/datasets/adapters` `p95=18.56ms`, `/api/system/intelligence` `p95=43.40ms`, `/api/system/ml-registry` `p50=57.43ms` (`max=644.99ms` cold probe).

## 2. 72-Hour Continuous Soak Test (`FPC-043` — `REQUIRED_LONG_DURATION_VERIFICATION`)
- Not executed locally in this bounded session; `FPC-043` remains **`OPEN`**.
- **Validated Operator Command:**
  ```bash
  DEVICE_SECRET=<secret> node scripts/s11-benchmark.mjs --base-url https://<staging-host> --devices 100 --multi-device --batch-size 1 --interval-ms 300 --duration-s 259200
  ```
- **Pass Criteria:** `0` unexpected `429`/`5xx`, ingest `p95 <= 500ms`, API `p95 <= 300ms`, `100%` outbox `done` parity (`dead = 0`), backend RSS `< 80%` of `1536m`, and zero `DeepSea*` Prometheus alerts firing.

## T08 Integrated Workload Preflight (`s11-1796053605457`)

- **Date:** `2026-11-30T15:46:45.457Z` – `2026-11-30T15:56:46.930Z` (`600 s`)
- **Stack:** 6-service `deepsea-t08` (`deepsea-t08-backend:candidate` + `deepsea-t08-frontend:candidate` behind Nginx `:8080`)
- **Result:** `1,928 / 1,928` HTTP `202` (`0` errors, `0` 429s), `3.21 req/s`, ingest `p95 = 46.94 ms`, max API `p95 = 73.52 ms`, `1,928 / 1,928` outbox `done` (`pending=0`, `dead=0`). `FPC-043` 72-hour soak remains `OPEN` (`T09_READY`).
