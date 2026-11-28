# ADR-012: Logging, Metrics, Tracing & Operational Observability

- **Status:** ***REMOVED***PROPOSED_POST_S02***REMOVED*** (Partial runtime metrics exist in ***REMOVED***runtimeMetrics.ts***REMOVED*** and ***REMOVED***/api/ready***REMOVED***)
- **Context:** Currently logs are unstructured ***REMOVED***console.log***REMOVED***/***REMOVED***console.error***REMOVED*** lines; ***REMOVED***runtimeMetrics.ts***REMOVED*** tracks bounded in-memory ML/pipeline latencies; ***REMOVED***/api/health***REMOVED*** and ***REMOVED***/api/ready***REMOVED*** expose DB, ML, and storage checks.
- **Problem:** Unstructured logs and in-memory-only metrics do not survive restarts or support 72h soak / production alerting.
- **Options Considered:**
  1. **Structured JSON logging (stdout) ***REMOVED*** ***REMOVED***/metrics***REMOVED*** (Prometheus format) ***REMOVED*** OpenTelemetry tracing (post-S02).**
  2. **Full ELK ***REMOVED*** Jaeger stack immediately.**
- **Recommended Decision:** Adopt **structured JSON logging ***REMOVED*** Prometheus ***REMOVED***/metrics***REMOVED*** endpoint** incrementally (Option 1), adding OpenTelemetry exporters when multi-service tracing is needed.
- **Reasoning:** Minimal runtime overhead, works with Docker log drivers and lightweight Prometheus/Grafana scraping, and enables automated alerting on ingestion errors, replay rejections, outbox lag, and ML latency.
- **Trade-offs:** Requires log-redaction discipline so device keys, cookies, or ***REMOVED***AUTH_SECRET***REMOVED*** are never logged.
- **Security Implications:** Scrub ***REMOVED***Authorization***REMOVED***, ***REMOVED***Cookie***REMOVED***, ***REMOVED***X-Device-Key***REMOVED***, ***REMOVED***X-Device-Signature***REMOVED*** headers from all request logs.
- **Operational Implications:** Enables measuring NFR-01, NFR-02, NFR-03, NFR-04, and NFR-09 (72h soak).
- **Migration Implications:** No blocker for S02; add ***REMOVED***GET /metrics***REMOVED*** and structured logger in post-S02 observability pass.
- **Conditions for Reconsideration:** Multi-service distributed tracing across separate frontend/backend/ML containers -> enable OTel OTLP export.
