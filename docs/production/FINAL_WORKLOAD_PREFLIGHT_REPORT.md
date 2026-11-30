# DeepSea Guardian — Final 10-Minute Workload Preflight Report (T08-I)

**Run ID:** ***REMOVED***s11-1796053605457***REMOVED***  
**Window:** ***REMOVED***2026-11-30T15:46:45.457Z***REMOVED*** to ***REMOVED***2026-11-30T15:56:46.930Z***REMOVED*** (***REMOVED***600 s***REMOVED***)  
**Target:** ***REMOVED***http://127.0.0.1:8080***REMOVED*** (Nginx reverse proxy → ***REMOVED***deepsea-t08-backend:candidate***REMOVED*** ***REMOVED*** ***REMOVED***postgres:16-alpine***REMOVED***)  
**Config:** ***REMOVED***--devices 100 --multi-device --batch-size 1 --interval-ms 300 --duration-s 600***REMOVED*** (***REMOVED***BENCH_EXIT=0***REMOVED***)

## 1. Ingestion Throughput & Latency

| Metric | Observed | Threshold | Status |
|---|---|---|---|
| Total requests submitted | ***REMOVED***1,928***REMOVED*** | — | **PASS** |
| HTTP ***REMOVED***202***REMOVED*** accepted | ***REMOVED***1,928***REMOVED*** (***REMOVED***100%***REMOVED***) | ***REMOVED***100%***REMOVED*** | **PASS** |
| Errors / ***REMOVED***429***REMOVED*** rate-limited | ***REMOVED***0***REMOVED*** / ***REMOVED***0***REMOVED*** | ***REMOVED***0***REMOVED*** | **PASS** |
| Achieved rate | ***REMOVED***3.21 req/s***REMOVED*** | ~***REMOVED***3.33 req/s***REMOVED*** | **PASS** |
| Ingest ***REMOVED***p50***REMOVED*** | ***REMOVED***32.99 ms***REMOVED*** | — | **PASS** |
| Ingest ***REMOVED***p95***REMOVED*** | ***REMOVED***46.94 ms***REMOVED*** | ***REMOVED***<= 500 ms***REMOVED*** | **PASS** |
| Ingest ***REMOVED***p99***REMOVED*** | ***REMOVED***53.01 ms***REMOVED*** | — | **PASS** |
| Ingest ***REMOVED***max***REMOVED*** | ***REMOVED***227.06 ms***REMOVED*** | — | **PASS** |

## 2. API Endpoint Latency (***REMOVED***0***REMOVED*** errors, ***REMOVED***0***REMOVED*** rate-limited across all 10 endpoints)

| Endpoint | ***REMOVED***p50 (ms)***REMOVED*** | ***REMOVED***p95 (ms)***REMOVED*** | ***REMOVED***max (ms)***REMOVED*** |
|---|---|---|---|
| ***REMOVED***/api/ready***REMOVED*** | ***REMOVED***16.74***REMOVED*** | ***REMOVED***17.45***REMOVED*** | ***REMOVED***17.45***REMOVED*** |
| ***REMOVED***/api/dashboard/overview***REMOVED*** | ***REMOVED***32.61***REMOVED*** | ***REMOVED***43.61***REMOVED*** | ***REMOVED***43.61***REMOVED*** |
| ***REMOVED***/api/sensors***REMOVED*** | ***REMOVED***8.49***REMOVED*** | ***REMOVED***14.98***REMOVED*** | ***REMOVED***14.98***REMOVED*** |
| ***REMOVED***/api/alerts***REMOVED*** | ***REMOVED***11.17***REMOVED*** | ***REMOVED***21.99***REMOVED*** | ***REMOVED***21.99***REMOVED*** |
| ***REMOVED***/api/drones***REMOVED*** | ***REMOVED***14.74***REMOVED*** | ***REMOVED***16.36***REMOVED*** | ***REMOVED***16.36***REMOVED*** |
| ***REMOVED***/api/missions***REMOVED*** | ***REMOVED***15.91***REMOVED*** | ***REMOVED***18.55***REMOVED*** | ***REMOVED***18.55***REMOVED*** |
| ***REMOVED***/api/reports***REMOVED*** | ***REMOVED***16.52***REMOVED*** | ***REMOVED***26.63***REMOVED*** | ***REMOVED***26.63***REMOVED*** |
| ***REMOVED***/api/datasets/adapters***REMOVED*** | ***REMOVED***16.88***REMOVED*** | ***REMOVED***22.12***REMOVED*** | ***REMOVED***22.12***REMOVED*** |
| ***REMOVED***/api/system/ml-registry***REMOVED*** | ***REMOVED***47.16***REMOVED*** | ***REMOVED***73.52***REMOVED*** | ***REMOVED***73.52***REMOVED*** |
| ***REMOVED***/api/system/intelligence***REMOVED*** | ***REMOVED***26.55***REMOVED*** | ***REMOVED***35.28***REMOVED*** | ***REMOVED***35.28***REMOVED*** |

> Max API ***REMOVED***p95***REMOVED*** across all endpoints: ***REMOVED***73.52 ms***REMOVED*** (well within ***REMOVED***<= 300 ms***REMOVED***).

## 3. Outbox Reconciliation & Container Resource Snapshot

- **Outbox (***REMOVED***reading_id LIKE 's11-1796053605457-%'***REMOVED***):** ***REMOVED***1,928***REMOVED*** ***REMOVED***done***REMOVED***, ***REMOVED***0***REMOVED*** ***REMOVED***pending***REMOVED***, ***REMOVED***0***REMOVED*** ***REMOVED***dead***REMOVED*** (***REMOVED***100%***REMOVED*** completion).
- **Sensor readings (***REMOVED***reading_id LIKE 's11-1796053605457-%'***REMOVED***):** ***REMOVED***20***REMOVED*** persisted rows (per rolling/retention query).
- **Container ***REMOVED***docker stats --no-stream***REMOVED*** post-run:**
  - ***REMOVED***deepsea-t08-backend-1***REMOVED***: ***REMOVED***1.00%***REMOVED*** CPU, ***REMOVED***490.5 MiB / 1.5 GiB***REMOVED*** (***REMOVED***31.93%***REMOVED***)
  - ***REMOVED***deepsea-t08-frontend-1***REMOVED***: ***REMOVED***0.00%***REMOVED*** CPU, ***REMOVED***96.79 MiB / 1 GiB***REMOVED*** (***REMOVED***9.45%***REMOVED***)
  - ***REMOVED***deepsea-t08-postgres-1***REMOVED***: ***REMOVED***0.82%***REMOVED*** CPU, ***REMOVED***38.56 MiB***REMOVED***
  - ***REMOVED***deepsea-t08-proxy-1***REMOVED***: ***REMOVED***0.00%***REMOVED*** CPU, ***REMOVED***17.36 MiB***REMOVED***
  - ***REMOVED***deepsea-t08-prometheus-1***REMOVED***: ***REMOVED***0.46%***REMOVED*** CPU, ***REMOVED***94.88 MiB***REMOVED***
  - ***REMOVED***deepsea-t08-grafana-1***REMOVED***: ***REMOVED***1.69%***REMOVED*** CPU, ***REMOVED***874.3 MiB***REMOVED***

> **T09 Readiness:** Preflight passes; **72-hour soak test (***REMOVED***FPC-043***REMOVED***) remains ***REMOVED***OPEN***REMOVED*** and NOT started in T08.**
