# DeepSea Guardian — S09 Implementation Plan (Production Observability & Monitoring)

**Phase:** S09  
**Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***  
**Baselines:** S06 ***REMOVED***148dbef***REMOVED***, S07 ***REMOVED***be0e949***REMOVED***, S08 ***REMOVED***f2978dd***REMOVED***

## Scope (***REMOVED***S09-01***REMOVED***–***REMOVED***S09-08***REMOVED***)
1. **Structured Logging & Correlation (***REMOVED***S09-01***REMOVED***):** ***REMOVED***backend/src/lib/logger.ts***REMOVED*** with ***REMOVED***AsyncLocalStorage***REMOVED*** context, single-line JSON logs, and automatic redaction via ***REMOVED***redactAuditMetadata***REMOVED***.
2. **API & Infrastructure Metrics (***REMOVED***S09-02***REMOVED***):** ***REMOVED***backend/src/lib/metrics.ts***REMOVED*** ***REMOVED*** protected ***REMOVED***GET /api/metrics***REMOVED*** (Prometheus exposition, normalized route templates, CPU/memory/event-loop lag/uptime/active requests).
3. **PostgreSQL, Storage & Outbox Monitoring (***REMOVED***S09-03***REMOVED***):** ***REMOVED***collectInfrastructureSnapshot()***REMOVED*** exposes ***REMOVED***pg.Pool***REMOVED*** counts, ***REMOVED***pg_database_size***REMOVED***, ***REMOVED***storageHealth.scope = "backend_container_fs"***REMOVED*** (***REMOVED***FPC-006***REMOVED***), and outbox counts ***REMOVED*** oldest pending age.
4. **ML, Mission & SSE Monitoring (***REMOVED***S09-04***REMOVED***):** Prometheus gauges/counters for ML inferences, mission lifecycle counts, reserved drones, and SSE active clients.
5. **End-to-End Tracing (***REMOVED***S09-05***REMOVED***):** W3C ***REMOVED***traceparent***REMOVED*** / ***REMOVED***X-Trace-Id***REMOVED*** / ***REMOVED***X-Correlation-Id***REMOVED*** propagation and bounded local span ring buffer (***REMOVED***GET /api/system/observability***REMOVED***).
6. **Dashboards & Alert Rules (***REMOVED***S09-06***REMOVED***):** Optional Docker Compose ***REMOVED***monitoring***REMOVED*** profile (***REMOVED***prometheus:v2.55.1***REMOVED*** ***REMOVED*** ***REMOVED***grafana:11.3.1***REMOVED*** bound to ***REMOVED***127.0.0.1***REMOVED***), ***REMOVED***monitoring/prometheus.yml***REMOVED***, ***REMOVED***monitoring/alert-rules.yml***REMOVED*** (7 operational alert rules).
7. **Failure Runbooks & Regression (***REMOVED***S09-07***REMOVED***, ***REMOVED***S09-08***REMOVED***):** ***REMOVED***OPERATIONAL_RUNBOOKS.md***REMOVED***, ***REMOVED***s09Observability.test.ts***REMOVED***, full 28-suite PG Jest regression without ***REMOVED***--forceExit***REMOVED***, and Docker monitoring verification.
