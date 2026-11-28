# ADR-003: Durable Event Processing & Transactional Outbox Strategy

- **Status:** ***REMOVED***ACCEPTED_FOR_S02***REMOVED***
- **Context:** ***REMOVED***EventBus***REMOVED*** (***REMOVED***backend/src/lib/eventBus.ts***REMOVED***) is an in-memory ***REMOVED***EventEmitter***REMOVED*** with an in-memory queue. Gate C added ***REMOVED***ingestion_records***REMOVED*** (***REMOVED***queued***REMOVED*** -> ***REMOVED***persisted***REMOVED***) ***REMOVED*** ***REMOVED***recoverQueuedIngestions()***REMOVED*** on startup as a SQLite-compatible safety net.
- **Problem:** In-memory queues do not scale across multiple worker processes and cannot coordinate concurrent job claiming safely.
- **Options Considered:**
  1. **Keep in-memory EventEmitter** (insufficient beyond 1 process).
  2. **PostgreSQL Transactional Outbox (***REMOVED***outbox_events***REMOVED*** table ***REMOVED*** ***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED***).**
  3. **External broker (Kafka / RabbitMQ) immediately.**
- **Recommended Decision:** Implement a **PostgreSQL Transactional Outbox** (***REMOVED***outbox_events***REMOVED***) in S02 (Option 2).
- **Reasoning:** Writing ***REMOVED***device_nonces***REMOVED***, ***REMOVED***ingestion_records***REMOVED***, and ***REMOVED***outbox_events***REMOVED*** in **one ACID PostgreSQL transaction** guarantees zero lost events and zero dual-write drift without operating Kafka/RabbitMQ at 10–1,000 devices.
- **Trade-offs:** Polling or ***REMOVED***LISTEN/NOTIFY***REMOVED*** adds ~10–100 ms dispatch latency vs. pure in-memory emit (well within 500 ms NFR).
- **Security Implications:** Outbox payloads remain inside the trusted DB boundary; no unauthenticated broker ports.
- **Operational Implications:** Worker queries ***REMOVED***WHERE status = 'pending' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT N***REMOVED***; dead-letter state persisted in DB.
- **Migration Implications:** Replaces ***REMOVED***EventBus***REMOVED*** persistence gap cleanly while keeping ***REMOVED***SensorConsumer***REMOVED*** / ***REMOVED***DroneDispatcher***REMOVED*** interfaces intact.
- **Conditions for Reconsideration:** Sustained throughput > 1,000 events/s or multi-team event streaming consumers -> evaluate Kafka/NATS/Redis Streams.
