# DeepSea Guardian — S11 Performance, Resilience & Soak Report

## 1. Test Environment
- **Host:** Windows (***REMOVED***win32***REMOVED***), ***REMOVED***12***REMOVED*** CPUs, ***REMOVED***16.82 GB***REMOVED*** RAM (***REMOVED***16,824,262,656***REMOVED*** bytes).
- **Stack:** ***REMOVED***deepsea-s11***REMOVED*** (***REMOVED***postgres:16-alpine***REMOVED***, non-root ***REMOVED***backend***REMOVED*** ***REMOVED***1.5 GiB***REMOVED*** limit, non-root ***REMOVED***frontend***REMOVED*** ***REMOVED***1 GiB***REMOVED*** limit, ***REMOVED***nginx:1.27-alpine***REMOVED***, ***REMOVED***prom/prometheus:v2.55.1***REMOVED***, ***REMOVED***grafana:11.3.1***REMOVED***).

## 2. Measured API & Ingestion Benchmarks (***REMOVED***scripts/s11-benchmark.mjs***REMOVED***)
- **L1 (***REMOVED***10***REMOVED*** devices, ***REMOVED***5s***REMOVED***, ***REMOVED***10 req/s***REMOVED***):**
  - API ***REMOVED***p95***REMOVED*** (***REMOVED***0***REMOVED*** errors, ***REMOVED***0***REMOVED*** rate-limited): ***REMOVED***/api/ready***REMOVED*** ***REMOVED***16.49 ms***REMOVED***, ***REMOVED***/api/dashboard/overview***REMOVED*** ***REMOVED***19.92 ms***REMOVED***, ***REMOVED***/api/sensors***REMOVED*** ***REMOVED***33.01 ms***REMOVED***, ***REMOVED***/api/alerts***REMOVED*** ***REMOVED***17.35 ms***REMOVED***, ***REMOVED***/api/drones***REMOVED*** ***REMOVED***21.92 ms***REMOVED***, ***REMOVED***/api/missions***REMOVED*** ***REMOVED***53.24 ms***REMOVED***, ***REMOVED***/api/reports***REMOVED*** ***REMOVED***72.58 ms***REMOVED***, ***REMOVED***/api/datasets/adapters***REMOVED*** ***REMOVED***17.05 ms***REMOVED***, ***REMOVED***/api/system/ml-registry***REMOVED*** ***REMOVED***95.24 ms***REMOVED***, ***REMOVED***/api/system/intelligence***REMOVED*** ***REMOVED***32.7 ms***REMOVED*** (all within S01 ***REMOVED***<= 300 ms***REMOVED*** target).
  - Signed v2 Ingestion: ***REMOVED***50***REMOVED*** submitted -> ***REMOVED***48***REMOVED*** ***REMOVED***202***REMOVED*** ***REMOVED*** ***REMOVED***2***REMOVED*** ***REMOVED***429***REMOVED*** (rate-limiter), ***REMOVED***p50=49.79 ms***REMOVED***, ***REMOVED***p95=325.78 ms***REMOVED*** (within S01 ***REMOVED***<= 500 ms***REMOVED*** target), ***REMOVED***p99=370.68 ms***REMOVED***, ***REMOVED***max=370.68 ms***REMOVED***.
- **L2 (***REMOVED***100***REMOVED*** devices, ***REMOVED***20s***REMOVED***, ***REMOVED***25 req/s***REMOVED***):**
  - Confirmed per-IP ***REMOVED***apiLimiter***REMOVED*** (***REMOVED***RATE_LIMIT_MAX=100/min***REMOVED***) bottleneck when all 100 virtual devices share a single proxy IP (***REMOVED***500***REMOVED*** ***REMOVED***429***REMOVED*** responses after L1 consumed the 1-minute window).
- **Data Integrity Reconciliation:** ***REMOVED***ingested=48***REMOVED***, ***REMOVED***readings=48***REMOVED***, ***REMOVED***outbox_done=48***REMOVED***, ***REMOVED***outbox_pending=0***REMOVED***, ***REMOVED***outbox_dead=0***REMOVED***, ***REMOVED***alerts=49***REMOVED***, ***REMOVED***missions=1***REMOVED***.

## 3. Resource Consumption & Soak Limitations
- **Container Memory (***REMOVED***docker stats***REMOVED*** before -> after L1***REMOVED***L2):**
  - ***REMOVED***deepsea-s11-backend-1***REMOVED***: ***REMOVED***469.4 MiB***REMOVED*** -> ***REMOVED***491.8 MiB***REMOVED*** (***REMOVED***1.64%***REMOVED*** CPU)
  - ***REMOVED***deepsea-s11-postgres-1***REMOVED***: ***REMOVED***52.43 MiB***REMOVED*** -> ***REMOVED***66.64 MiB***REMOVED*** (***REMOVED***2.20%***REMOVED*** CPU)
  - ***REMOVED***deepsea-s11-frontend-1***REMOVED***: ***REMOVED***107.4 MiB***REMOVED*** -> ***REMOVED***107 MiB***REMOVED***
- **72-Hour Soak Limitation (***REMOVED***FPC-043***REMOVED***):** Local verification ran bounded 5s/20s workloads only; 72-hour continuous soak (***REMOVED***node scripts/s11-benchmark.mjs --duration-s 259200 --devices 100 --interval-ms 30000***REMOVED***) remains ***REMOVED***OPEN***REMOVED***.
