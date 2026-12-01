# DeepSea Guardian — S11 Performance, Resilience & Soak Report

## 1. Test Environment
- **Host:** Windows (`win32`), `12` CPUs, `16.82 GB` RAM (`16,824,262,656` bytes).
- **Stack:** `deepsea-s11` (`postgres:16-alpine`, non-root `backend` `1.5 GiB` limit, non-root `frontend` `1 GiB` limit, `nginx:1.27-alpine`, `prom/prometheus:v2.55.1`, `grafana:11.3.1`).

## 2. Measured API & Ingestion Benchmarks (`scripts/s11-benchmark.mjs`)
- **L1 (`10` devices, `5s`, `10 req/s`):**
  - API `p95` (`0` errors, `0` rate-limited): `/api/ready` `16.49 ms`, `/api/dashboard/overview` `19.92 ms`, `/api/sensors` `33.01 ms`, `/api/alerts` `17.35 ms`, `/api/drones` `21.92 ms`, `/api/missions` `53.24 ms`, `/api/reports` `72.58 ms`, `/api/datasets/adapters` `17.05 ms`, `/api/system/ml-registry` `95.24 ms`, `/api/system/intelligence` `32.7 ms` (all within S01 `<= 300 ms` target).
  - Signed v2 Ingestion: `50` submitted -> `48` `202` + `2` `429` (rate-limiter), `p50=49.79 ms`, `p95=325.78 ms` (within S01 `<= 500 ms` target), `p99=370.68 ms`, `max=370.68 ms`.
- **L2 (`100` devices, `20s`, `25 req/s`):**
  - Confirmed per-IP `apiLimiter` (`RATE_LIMIT_MAX=100/min`) bottleneck when all 100 virtual devices share a single proxy IP (`500` `429` responses after L1 consumed the 1-minute window).
- **Data Integrity Reconciliation:** `ingested=48`, `readings=48`, `outbox_done=48`, `outbox_pending=0`, `outbox_dead=0`, `alerts=49`, `missions=1`.

## 3. Resource Consumption & Soak Limitations
- **Container Memory (`docker stats` before -> after L1+L2):**
  - `deepsea-s11-backend-1`: `469.4 MiB` -> `491.8 MiB` (`1.64%` CPU)
  - `deepsea-s11-postgres-1`: `52.43 MiB` -> `66.64 MiB` (`2.20%` CPU)
  - `deepsea-s11-frontend-1`: `107.4 MiB` -> `107 MiB`
- **72-Hour Soak Limitation (`FPC-043`):** Local verification ran bounded 5s/20s workloads only; 72-hour continuous soak (`node scripts/s11-benchmark.mjs --duration-s 259200 --devices 100 --interval-ms 30000`) remains `OPEN`.
