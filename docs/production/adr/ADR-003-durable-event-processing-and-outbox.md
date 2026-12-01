# ADR-003: Durable Event Processing & Transactional Outbox Strategy

- **Status:** `ACCEPTED_FOR_S02`
- **Context:** `EventBus` (`backend/src/lib/eventBus.ts`) is an in-memory `EventEmitter` with an in-memory queue. Gate C added `ingestion_records` (`queued` -> `persisted`) + `recoverQueuedIngestions()` on startup as a SQLite-compatible safety net.
- **Problem:** In-memory queues do not scale across multiple worker processes and cannot coordinate concurrent job claiming safely.
- **Options Considered:**
  1. **Keep in-memory EventEmitter** (insufficient beyond 1 process).
  2. **PostgreSQL Transactional Outbox (`outbox_events` table + `FOR UPDATE SKIP LOCKED`).**
  3. **External broker (Kafka / RabbitMQ) immediately.**
- **Recommended Decision:** Implement a **PostgreSQL Transactional Outbox** (`outbox_events`) in S02 (Option 2).
- **Reasoning:** Writing `device_nonces`, `ingestion_records`, and `outbox_events` in **one ACID PostgreSQL transaction** guarantees zero lost events and zero dual-write drift without operating Kafka/RabbitMQ at 10–1,000 devices.
- **Trade-offs:** Polling or `LISTEN/NOTIFY` adds ~10–100 ms dispatch latency vs. pure in-memory emit (well within 500 ms NFR).
- **Security Implications:** Outbox payloads remain inside the trusted DB boundary; no unauthenticated broker ports.
- **Operational Implications:** Worker queries `WHERE status = 'pending' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT N`; dead-letter state persisted in DB.
- **Migration Implications:** Replaces `EventBus` persistence gap cleanly while keeping `SensorConsumer` / `DroneDispatcher` interfaces intact.
- **Conditions for Reconsideration:** Sustained throughput > 1,000 events/s or multi-team event streaming consumers -> evaluate Kafka/NATS/Redis Streams.
