# DeepSea Guardian — Final 10-Minute Workload Preflight Report (T08-I)

**Run ID:** `s11-1796053605457`  
**Window:** `2026-11-30T15:46:45.457Z` to `2026-11-30T15:56:46.930Z` (`600 s`)  
**Target:** `http://127.0.0.1:8080` (Nginx reverse proxy → `deepsea-t08-backend:candidate` + `postgres:16-alpine`)  
**Config:** `--devices 100 --multi-device --batch-size 1 --interval-ms 300 --duration-s 600` (`BENCH_EXIT=0`)

## 1. Ingestion Throughput & Latency

| Metric | Observed | Threshold | Status |
|---|---|---|---|
| Total requests submitted | `1,928` | — | **PASS** |
| HTTP `202` accepted | `1,928` (`100%`) | `100%` | **PASS** |
| Errors / `429` rate-limited | `0` / `0` | `0` | **PASS** |
| Achieved rate | `3.21 req/s` | ~`3.33 req/s` | **PASS** |
| Ingest `p50` | `32.99 ms` | — | **PASS** |
| Ingest `p95` | `46.94 ms` | `<= 500 ms` | **PASS** |
| Ingest `p99` | `53.01 ms` | — | **PASS** |
| Ingest `max` | `227.06 ms` | — | **PASS** |

## 2. API Endpoint Latency (`0` errors, `0` rate-limited across all 10 endpoints)

| Endpoint | `p50 (ms)` | `p95 (ms)` | `max (ms)` |
|---|---|---|---|
| `/api/ready` | `16.74` | `17.45` | `17.45` |
| `/api/dashboard/overview` | `32.61` | `43.61` | `43.61` |
| `/api/sensors` | `8.49` | `14.98` | `14.98` |
| `/api/alerts` | `11.17` | `21.99` | `21.99` |
| `/api/drones` | `14.74` | `16.36` | `16.36` |
| `/api/missions` | `15.91` | `18.55` | `18.55` |
| `/api/reports` | `16.52` | `26.63` | `26.63` |
| `/api/datasets/adapters` | `16.88` | `22.12` | `22.12` |
| `/api/system/ml-registry` | `47.16` | `73.52` | `73.52` |
| `/api/system/intelligence` | `26.55` | `35.28` | `35.28` |

> Max API `p95` across all endpoints: `73.52 ms` (well within `<= 300 ms`).

## 3. Outbox Reconciliation & Container Resource Snapshot

- **Outbox (`reading_id LIKE 's11-1796053605457-%'`):** `1,928` `done`, `0` `pending`, `0` `dead` (`100%` completion).
- **Sensor readings (`reading_id LIKE 's11-1796053605457-%'`):** `20` persisted rows (per rolling/retention query).
- **Container `docker stats --no-stream` post-run:**
  - `deepsea-t08-backend-1`: `1.00%` CPU, `490.5 MiB / 1.5 GiB` (`31.93%`)
  - `deepsea-t08-frontend-1`: `0.00%` CPU, `96.79 MiB / 1 GiB` (`9.45%`)
  - `deepsea-t08-postgres-1`: `0.82%` CPU, `38.56 MiB`
  - `deepsea-t08-proxy-1`: `0.00%` CPU, `17.36 MiB`
  - `deepsea-t08-prometheus-1`: `0.46%` CPU, `94.88 MiB`
  - `deepsea-t08-grafana-1`: `1.69%` CPU, `874.3 MiB`

> **T09 Readiness:** Preflight passes; **72-hour soak test (`FPC-043`) remains `OPEN` and NOT started in T08.**
