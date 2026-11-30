# Performance Baseline & Production Soak Report (FPC-043 & FPC-044)

## 1. 10-Minute 100-Device Staging Preflight (***REMOVED***FPC-044***REMOVED*** Resolved / ***REMOVED***FPC-043***REMOVED*** Preflight)
- **Target:** ***REMOVED***http://127.0.0.1:8080***REMOVED*** (Nginx ***REMOVED***1.27-alpine***REMOVED*** → ***REMOVED***deepsea-fpc-backend:v2***REMOVED*** [***REMOVED***sha256:59ebed23...***REMOVED***, ***REMOVED***1536m***REMOVED*** limit] → ***REMOVED***postgres:16-alpine***REMOVED*** [***REMOVED***sha256:f2f98726...***REMOVED***]); subsequent ***REMOVED***FPC-039***REMOVED*** candidate images: ***REMOVED***deepsea-fpc-backend:v3***REMOVED*** (***REMOVED***sha256:bcbf9dfc...***REMOVED***), ***REMOVED***deepsea-fpc-frontend:v3***REMOVED*** (***REMOVED***sha256:04ab1506...***REMOVED***), ***REMOVED***nginx:1.31.10-alpine***REMOVED*** (***REMOVED***sha256:7fc0fb4a...***REMOVED***).
- **Command:** ***REMOVED***node scripts/s11-benchmark.mjs --base-url http://127.0.0.1:8080 --devices 100 --multi-device --batch-size 1 --interval-ms 300 --duration-s 600***REMOVED***
- **Ingestion (***REMOVED***100***REMOVED*** signed Protocol v2 devices ***REMOVED***esp32_001***REMOVED***–***REMOVED***esp32_100***REMOVED***):**
  - ***REMOVED***submitted***REMOVED***: ***REMOVED***1910***REMOVED*** | ***REMOVED***achievedRps***REMOVED***: ***REMOVED***3.18 req/s***REMOVED***
  - ***REMOVED***statusCounts***REMOVED***: *****REMOVED***{"202": 1910}***REMOVED***** (***REMOVED***0***REMOVED*** ***REMOVED***429***REMOVED***s, ***REMOVED***0***REMOVED*** errors)
  - Latency: ***REMOVED***p50=28.61 ms***REMOVED***, ***REMOVED***p95=93.65 ms***REMOVED***, ***REMOVED***p99=372.02 ms***REMOVED***, ***REMOVED***max=1411.29 ms***REMOVED***
- **PostgreSQL Reconciliation:** ***REMOVED***ingestion_records=1911***REMOVED***, ***REMOVED***outbox_events(status='done')=1911***REMOVED***, ***REMOVED***pending/processing/dead=0***REMOVED*** (***REMOVED***1***REMOVED*** E2E reading ***REMOVED*** ***REMOVED***1910***REMOVED*** preflight readings = ***REMOVED***100%***REMOVED*** parity).
- **Container Memory (***REMOVED***docker stats***REMOVED*** at end of 10m run):**
  - ***REMOVED***deepsea-fpc-backend***REMOVED***: ***REMOVED***668.1 MiB / 1.5 GiB***REMOVED*** (***REMOVED***43.50%***REMOVED***)
  - ***REMOVED***deepsea-fpc-frontend***REMOVED***: ***REMOVED***131.1 MiB / 1 GiB***REMOVED*** (***REMOVED***12.80%***REMOVED***)
  - ***REMOVED***deepsea-fpc-pg***REMOVED***: ***REMOVED***47.12 MiB***REMOVED*** | ***REMOVED***deepsea-fpc-nginx***REMOVED***: ***REMOVED***10.58 MiB***REMOVED***
- **API Latency (***REMOVED***errors=0***REMOVED***, ***REMOVED***rateLimited=0***REMOVED***):** ***REMOVED***/api/ready***REMOVED*** ***REMOVED***p95=15.66ms***REMOVED***, ***REMOVED***/api/dashboard/overview***REMOVED*** ***REMOVED***p95=22.43ms***REMOVED***, ***REMOVED***/api/sensors***REMOVED*** ***REMOVED***p95=17.83ms***REMOVED***, ***REMOVED***/api/alerts***REMOVED*** ***REMOVED***p95=15.42ms***REMOVED***, ***REMOVED***/api/drones***REMOVED*** ***REMOVED***p95=16.38ms***REMOVED***, ***REMOVED***/api/missions***REMOVED*** ***REMOVED***p95=17.08ms***REMOVED***, ***REMOVED***/api/reports***REMOVED*** ***REMOVED***p95=23.97ms***REMOVED***, ***REMOVED***/api/datasets/adapters***REMOVED*** ***REMOVED***p95=18.56ms***REMOVED***, ***REMOVED***/api/system/intelligence***REMOVED*** ***REMOVED***p95=43.40ms***REMOVED***, ***REMOVED***/api/system/ml-registry***REMOVED*** ***REMOVED***p50=57.43ms***REMOVED*** (***REMOVED***max=644.99ms***REMOVED*** cold probe).

## 2. 72-Hour Continuous Soak Test (***REMOVED***FPC-043***REMOVED*** — ***REMOVED***REQUIRED_LONG_DURATION_VERIFICATION***REMOVED***)
- Not executed locally in this bounded session; ***REMOVED***FPC-043***REMOVED*** remains *****REMOVED***OPEN***REMOVED*****.
- **Validated Operator Command:**
  ***REMOVED******REMOVED******REMOVED***bash
  DEVICE_SECRET=<secret> node scripts/s11-benchmark.mjs --base-url https://<staging-host> --devices 100 --multi-device --batch-size 1 --interval-ms 300 --duration-s 259200
  ***REMOVED******REMOVED******REMOVED***
- **Pass Criteria:** ***REMOVED***0***REMOVED*** unexpected ***REMOVED***429***REMOVED***/***REMOVED***5xx***REMOVED***, ingest ***REMOVED***p95 <= 500ms***REMOVED***, API ***REMOVED***p95 <= 300ms***REMOVED***, ***REMOVED***100%***REMOVED*** outbox ***REMOVED***done***REMOVED*** parity (***REMOVED***dead = 0***REMOVED***), backend RSS ***REMOVED***< 80%***REMOVED*** of ***REMOVED***1536m***REMOVED***, and zero ***REMOVED***DeepSea****REMOVED*** Prometheus alerts firing.

## T08 Integrated Workload Preflight (***REMOVED***s11-1796053605457***REMOVED***)

- **Date:** ***REMOVED***2026-11-30T15:46:45.457Z***REMOVED*** – ***REMOVED***2026-11-30T15:56:46.930Z***REMOVED*** (***REMOVED***600 s***REMOVED***)
- **Stack:** 6-service ***REMOVED***deepsea-t08***REMOVED*** (***REMOVED***deepsea-t08-backend:candidate***REMOVED*** ***REMOVED*** ***REMOVED***deepsea-t08-frontend:candidate***REMOVED*** behind Nginx ***REMOVED***:8080***REMOVED***)
- **Result:** ***REMOVED***1,928 / 1,928***REMOVED*** HTTP ***REMOVED***202***REMOVED*** (***REMOVED***0***REMOVED*** errors, ***REMOVED***0***REMOVED*** 429s), ***REMOVED***3.21 req/s***REMOVED***, ingest ***REMOVED***p95 = 46.94 ms***REMOVED***, max API ***REMOVED***p95 = 73.52 ms***REMOVED***, ***REMOVED***1,928 / 1,928***REMOVED*** outbox ***REMOVED***done***REMOVED*** (***REMOVED***pending=0***REMOVED***, ***REMOVED***dead=0***REMOVED***). ***REMOVED***FPC-043***REMOVED*** 72-hour soak remains ***REMOVED***OPEN***REMOVED*** (***REMOVED***T09_READY***REMOVED***).
