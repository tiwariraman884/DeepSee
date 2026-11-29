# DeepSea Guardian — Observability Architecture, Metrics Catalog & Alert Reference

## 1. Structured Logging & Trace Correlation (***REMOVED***S09-01***REMOVED***, ***REMOVED***S09-05***REMOVED***)
- **Logger:** ***REMOVED***backend/src/lib/logger.ts***REMOVED*** emits single-line JSON logs (***REMOVED***timestamp***REMOVED***, ***REMOVED***level***REMOVED***, ***REMOVED***service***REMOVED***, ***REMOVED***environment***REMOVED***, ***REMOVED***event***REMOVED***, ***REMOVED***requestId***REMOVED***, ***REMOVED***correlationId***REMOVED***, ***REMOVED***traceId***REMOVED***, ***REMOVED***durationMs***REMOVED***) and redacts passwords, tokens, cookies, device signatures, and DB connection strings via ***REMOVED***redactAuditMetadata()***REMOVED***.
- **Correlation:** ***REMOVED***backend/src/app.ts***REMOVED*** ***REMOVED***/api***REMOVED*** middleware extracts/generates ***REMOVED***X-Request-Id***REMOVED***, ***REMOVED***X-Correlation-Id***REMOVED***, and W3C ***REMOVED***traceparent***REMOVED***, propagates them via ***REMOVED***AsyncLocalStorage***REMOVED*** (***REMOVED***runWithTraceContext***REMOVED***), and records bounded spans (***REMOVED***MAX_SPANS=200***REMOVED***) exposed via ***REMOVED***GET /api/system/observability***REMOVED***.
- **Worker Protocol Safety:** Resident Python NDJSON workers continue writing protocol JSON on ***REMOVED***stdout***REMOVED*** and diagnostics on ***REMOVED***stderr***REMOVED***.

## 2. Prometheus Metrics Catalog (***REMOVED***S09-02***REMOVED***–***REMOVED***S09-04***REMOVED***)
Endpoint: ***REMOVED***GET /api/metrics***REMOVED*** (requires ***REMOVED***METRICS_TOKEN***REMOVED*** Bearer or ***REMOVED***admin***REMOVED*** JWT). High-cardinality IDs are normalized via ***REMOVED***normalizeRouteTemplate()***REMOVED***.
- ***REMOVED***deepsea_process_uptime_seconds***REMOVED***, ***REMOVED***deepsea_process_resident_memory_bytes***REMOVED***, ***REMOVED***deepsea_http_active_requests***REMOVED***
- ***REMOVED***deepsea_http_requests_total{method,route,status}***REMOVED***, ***REMOVED***deepsea_http_request_duration_ms_bucket***REMOVED***
- ***REMOVED***deepsea_pg_up***REMOVED***, ***REMOVED***deepsea_pg_pool_connections{state="total|idle|waiting"}***REMOVED***
- ***REMOVED***deepsea_outbox_events{status="pending|processing|done|dead"}***REMOVED***, ***REMOVED***deepsea_outbox_oldest_pending_seconds***REMOVED***
- ***REMOVED***deepsea_ml_inferences_total{outcome="success|failure|missing_features"}***REMOVED***
- ***REMOVED***deepsea_missions_total{state="active|complete|cancelled|failed"}***REMOVED***, ***REMOVED***deepsea_sse_clients_active***REMOVED***

## 3. Storage Scope (***REMOVED***FPC-006***REMOVED***)
***REMOVED***storageHealth.ts***REMOVED*** reports ***REMOVED***scope: "backend_container_fs"***REMOVED*** for ***REMOVED***statfsSync(dataDir)***REMOVED*** and separates PostgreSQL database size (***REMOVED***pg_database_size(current_database())***REMOVED***) in ***REMOVED***collectInfrastructureSnapshot()***REMOVED***. Unsupported/failing ***REMOVED***statfs***REMOVED*** returns ***REMOVED***status: "unknown"***REMOVED***, ***REMOVED***diskFreePct: null***REMOVED*** (never ***REMOVED***0***REMOVED***).

## 4. Operational Alert Rules (***REMOVED***monitoring/alert-rules.yml***REMOVED***)
1. ***REMOVED***DeepSeaBackendDown***REMOVED*** (***REMOVED***up == 0***REMOVED***, 1m, critical)
2. ***REMOVED***DeepSeaPostgresDown***REMOVED*** (***REMOVED***deepsea_pg_up == 0***REMOVED***, 30s, critical)
3. ***REMOVED***DeepSeaApiHigh5xxRate***REMOVED*** (***REMOVED***rate(5xx[5m]) > 0.1***REMOVED***, 2m, warning)
4. ***REMOVED***DeepSeaOutboxBacklog***REMOVED*** (***REMOVED***pending > 50***REMOVED***, 2m, warning)
5. ***REMOVED***DeepSeaOutboxOldPending***REMOVED*** (***REMOVED***oldest_pending_seconds > 120***REMOVED***, 1m, warning)
6. ***REMOVED***DeepSeaOutboxDeadLetters***REMOVED*** (***REMOVED***dead > 0***REMOVED***, 30s, warning)
7. ***REMOVED***DeepSeaMlInferenceFailures***REMOVED*** (***REMOVED***increase(failure[5m]) >= 3***REMOVED***, 1m, warning)
