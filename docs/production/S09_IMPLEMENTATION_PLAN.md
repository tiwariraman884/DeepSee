# DeepSea Guardian — S09 Implementation Plan (Production Observability & Monitoring)

**Phase:** S09  
**Branch:** `fix/critical-stabilization`  
**Baselines:** S06 `148dbef`, S07 `be0e949`, S08 `f2978dd`

## Scope (`S09-01`–`S09-08`)
1. **Structured Logging & Correlation (`S09-01`):** `backend/src/lib/logger.ts` with `AsyncLocalStorage` context, single-line JSON logs, and automatic redaction via `redactAuditMetadata`.
2. **API & Infrastructure Metrics (`S09-02`):** `backend/src/lib/metrics.ts` + protected `GET /api/metrics` (Prometheus exposition, normalized route templates, CPU/memory/event-loop lag/uptime/active requests).
3. **PostgreSQL, Storage & Outbox Monitoring (`S09-03`):** `collectInfrastructureSnapshot()` exposes `pg.Pool` counts, `pg_database_size`, `storageHealth.scope = "backend_container_fs"` (`FPC-006`), and outbox counts + oldest pending age.
4. **ML, Mission & SSE Monitoring (`S09-04`):** Prometheus gauges/counters for ML inferences, mission lifecycle counts, reserved drones, and SSE active clients.
5. **End-to-End Tracing (`S09-05`):** W3C `traceparent` / `X-Trace-Id` / `X-Correlation-Id` propagation and bounded local span ring buffer (`GET /api/system/observability`).
6. **Dashboards & Alert Rules (`S09-06`):** Optional Docker Compose `monitoring` profile (`prometheus:v2.55.1` + `grafana:11.3.1` bound to `127.0.0.1`), `monitoring/prometheus.yml`, `monitoring/alert-rules.yml` (7 operational alert rules).
7. **Failure Runbooks & Regression (`S09-07`, `S09-08`):** `OPERATIONAL_RUNBOOKS.md`, `s09Observability.test.ts`, full 28-suite PG Jest regression without `--forceExit`, and Docker monitoring verification.
