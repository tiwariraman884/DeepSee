# DeepSea Guardian — Observability Architecture, Metrics Catalog & Alert Reference

## 1. Structured Logging & Trace Correlation (`S09-01`, `S09-05`)
- **Logger:** `backend/src/lib/logger.ts` emits single-line JSON logs (`timestamp`, `level`, `service`, `environment`, `event`, `requestId`, `correlationId`, `traceId`, `durationMs`) and redacts passwords, tokens, cookies, device signatures, and DB connection strings via `redactAuditMetadata()`.
- **Correlation:** `backend/src/app.ts` `/api` middleware extracts/generates `X-Request-Id`, `X-Correlation-Id`, and W3C `traceparent`, propagates them via `AsyncLocalStorage` (`runWithTraceContext`), and records bounded spans (`MAX_SPANS=200`) exposed via `GET /api/system/observability`.
- **Worker Protocol Safety:** Resident Python NDJSON workers continue writing protocol JSON on `stdout` and diagnostics on `stderr`.

## 2. Prometheus Metrics Catalog (`S09-02`–`S09-04`)
Endpoint: `GET /api/metrics` (requires `METRICS_TOKEN` Bearer or `admin` JWT). High-cardinality IDs are normalized via `normalizeRouteTemplate()`.
- `deepsea_process_uptime_seconds`, `deepsea_process_resident_memory_bytes`, `deepsea_http_active_requests`
- `deepsea_http_requests_total{method,route,status}`, `deepsea_http_request_duration_ms_bucket`
- `deepsea_pg_up`, `deepsea_pg_pool_connections{state="total|idle|waiting"}`
- `deepsea_outbox_events{status="pending|processing|done|dead"}`, `deepsea_outbox_oldest_pending_seconds`
- `deepsea_ml_inferences_total{outcome="success|failure|missing_features"}`
- `deepsea_missions_total{state="active|complete|cancelled|failed"}`, `deepsea_sse_clients_active`

## 3. Storage Scope (`FPC-006`)
`storageHealth.ts` reports `scope: "backend_container_fs"` for `statfsSync(dataDir)` and separates PostgreSQL database size (`pg_database_size(current_database())`) in `collectInfrastructureSnapshot()`. Unsupported/failing `statfs` returns `status: "unknown"`, `diskFreePct: null` (never `0`).

## 4. Operational Alert Rules (`monitoring/alert-rules.yml`)
1. `DeepSeaBackendDown` (`up == 0`, 1m, critical)
2. `DeepSeaPostgresDown` (`deepsea_pg_up == 0`, 30s, critical)
3. `DeepSeaApiHigh5xxRate` (`rate(5xx[5m]) > 0.1`, 2m, warning)
4. `DeepSeaOutboxBacklog` (`pending > 50`, 2m, warning)
5. `DeepSeaOutboxOldPending` (`oldest_pending_seconds > 120`, 1m, warning)
6. `DeepSeaOutboxDeadLetters` (`dead > 0`, 30s, warning)
7. `DeepSeaMlInferenceFailures` (`increase(failure[5m]) >= 3`, 1m, warning)
