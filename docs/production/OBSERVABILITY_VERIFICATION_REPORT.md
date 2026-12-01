# DeepSea Guardian — Observability Verification Report (`T07-D`)

- **Metrics ([metrics.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/metrics.ts), [runtimeMetrics.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/runtimeMetrics.ts)):**
  - Bounded route templates (`normalizeRouteTemplate`) prevent high-cardinality label explosions (no reading/request/device IDs in Prometheus labels).
  - Added `deepsea_ml_inferences_total{outcome="not_applicable"}` alongside `success`, `failure`, and `missing_features` (verified in `t07QueueAndSse.test.ts`).
  - Exports `deepsea_pg_up`, `deepsea_pg_pool_connections`, `deepsea_outbox_events`, `deepsea_outbox_oldest_pending_seconds`, `deepsea_missions_total`, `deepsea_sse_clients_active`, `deepsea_process_resident_memory_bytes`, and `deepsea_http_request_duration_ms`.
- **Trace Correlation:** `logger.ts` propagates `requestId`, `correlationId`, and `traceId` across HTTP ingestion, outbox processing, `mlWorker` inference, `mission.dispatch`, and `report.generate` (`getRecentSpans()`).
- **Alert Rules & Grafana:** `monitoring/alert-rules.yml` retains `DeepSeaPostgresDown` (live-verified in FPC), `DeepSeaOutboxBacklog`, `DeepSeaOutboxOldPending`, `DeepSeaOutboxDeadLetters`, and `DeepSeaMlInferenceFailures`.
