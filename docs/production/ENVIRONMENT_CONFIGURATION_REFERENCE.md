# Environment Configuration & Measured Infrastructure Reference (***REMOVED***FPC-015***REMOVED***)

## 1. Mandatory Production Variables (Fail-Closed)
- ***REMOVED***NODE_ENV=production***REMOVED***
- ***REMOVED***DATABASE_URL***REMOVED*** (PostgreSQL 16 required; ***REMOVED***adapter.ts***REMOVED*** fails closed if absent)
- ***REMOVED***AUTH_SECRET***REMOVED*** (minimum 32 chars; verified ***REMOVED***NO_AUTH_SECRET_EXIT=1***REMOVED***)
- ***REMOVED***ADMIN_EMAIL***REMOVED***, ***REMOVED***ADMIN_PASSWORD***REMOVED*** (unique rotated credentials)
- ***REMOVED***ESP32_DEVICE_KEYS***REMOVED*** (***REMOVED***<id>:<hmac-secret>,...***REMOVED***; Protocol v2 enforced in production)
- ***REMOVED***METRICS_TOKEN***REMOVED*** (protects ***REMOVED***/api/metrics***REMOVED***)
- ***REMOVED***BACKUP_ENCRYPTION_KEY***REMOVED***, ***REMOVED***BACKUP_OFFSITE_TARGET***REMOVED*** (AES-256-GCM ***REMOVED*** TLS/S3 off-site)
- ***REMOVED***GRAFANA_ADMIN_PASSWORD***REMOVED*** (for ***REMOVED***--profile monitoring***REMOVED***)

## 2. Measured Baseline Capacity & Infrastructure Requirements
Measured on the 6-service ***REMOVED***v3***REMOVED***/***REMOVED***v2***REMOVED*** Docker staging stack (***REMOVED***100***REMOVED*** simulated devices at ***REMOVED***3.18 req/s***REMOVED***, 10-minute preflight):
- **Compute & RAM (measured steady-state ***REMOVED*** container limits):**
  - ***REMOVED***backend***REMOVED*** (***REMOVED***deepsea-fpc-backend:v3***REMOVED***, ***REMOVED***MobileNetV3-Small***REMOVED*** ***REMOVED*** Node 22): ***REMOVED***668.1 MiB***REMOVED*** observed / *****REMOVED***1536m***REMOVED***** limit (***REMOVED***1–2 vCPU***REMOVED***).
  - ***REMOVED***frontend***REMOVED*** (***REMOVED***deepsea-fpc-frontend:v3***REMOVED***, Next 16): ***REMOVED***131.1 MiB***REMOVED*** observed / *****REMOVED***1024m***REMOVED***** limit (***REMOVED***1 vCPU***REMOVED***).
  - ***REMOVED***postgres:16-alpine***REMOVED***: ***REMOVED***47.12 MiB***REMOVED*** observed (***REMOVED***512m–1024m***REMOVED*** recommended for prod ***REMOVED*** WAL).
  - ***REMOVED***nginx:1.31.10-alpine***REMOVED***: ***REMOVED***10.58 MiB***REMOVED*** observed (***REMOVED***128m–256m***REMOVED***).
  - ***REMOVED***prom/prometheus:v3.16.0***REMOVED*** ***REMOVED*** ***REMOVED***grafana/grafana:13.3.2***REMOVED***: ~***REMOVED***512m–1024m***REMOVED*** combined (***REMOVED***127.0.0.1***REMOVED*** only).
- **Storage & Network:** ~***REMOVED***10 GB***REMOVED*** container images ***REMOVED*** ***REMOVED***20–50 GB***REMOVED*** persistent PG/WAL volume ***REMOVED*** encrypted off-site bucket (***REMOVED***30d***REMOVED*** retention); ***REMOVED***~3.2 req/s***REMOVED*** baseline (~***REMOVED***1–2 Mbps***REMOVED*** telemetry ***REMOVED*** SSE); public domain ***REMOVED*** CA-signed TLS (***REMOVED***443***REMOVED*** → Nginx).
- **Local TLS Verification:** Verified over ***REMOVED***https://127.0.0.1:8443***REMOVED*** (self-signed local cert: ***REMOVED***/login***REMOVED*** ***REMOVED***200***REMOVED***, HSTS ***REMOVED*** ***REMOVED***X-Frame-Options: SAMEORIGIN***REMOVED***, ***REMOVED***/api/ready***REMOVED*** ***REMOVED***200***REMOVED***, ***REMOVED***/api/auth/login***REMOVED*** ***REMOVED***200***REMOVED***, SSE ***REMOVED***200 text/event-stream***REMOVED***). Public TLS/DNS remains ***REMOVED***OPERATOR_DEPENDENT***REMOVED***.
