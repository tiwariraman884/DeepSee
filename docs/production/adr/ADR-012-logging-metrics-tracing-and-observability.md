# ADR-012: Logging, Metrics, Tracing & Operational Observability

- **Status:** `PROPOSED_POST_S02` (Partial runtime metrics exist in `runtimeMetrics.ts` and `/api/ready`)
- **Context:** Currently logs are unstructured `console.log`/`console.error` lines; `runtimeMetrics.ts` tracks bounded in-memory ML/pipeline latencies; `/api/health` and `/api/ready` expose DB, ML, and storage checks.
- **Problem:** Unstructured logs and in-memory-only metrics do not survive restarts or support 72h soak / production alerting.
- **Options Considered:**
  1. **Structured JSON logging (stdout) + `/metrics` (Prometheus format) + OpenTelemetry tracing (post-S02).**
  2. **Full ELK + Jaeger stack immediately.**
- **Recommended Decision:** Adopt **structured JSON logging + Prometheus `/metrics` endpoint** incrementally (Option 1), adding OpenTelemetry exporters when multi-service tracing is needed.
- **Reasoning:** Minimal runtime overhead, works with Docker log drivers and lightweight Prometheus/Grafana scraping, and enables automated alerting on ingestion errors, replay rejections, outbox lag, and ML latency.
- **Trade-offs:** Requires log-redaction discipline so device keys, cookies, or `AUTH_SECRET` are never logged.
- **Security Implications:** Scrub `Authorization`, `Cookie`, `X-Device-Key`, `X-Device-Signature` headers from all request logs.
- **Operational Implications:** Enables measuring NFR-01, NFR-02, NFR-03, NFR-04, and NFR-09 (72h soak).
- **Migration Implications:** No blocker for S02; add `GET /metrics` and structured logger in post-S02 observability pass.
- **Conditions for Reconsideration:** Multi-service distributed tracing across separate frontend/backend/ML containers -> enable OTel OTLP export.
