# DeepSea Guardian — Queue Retention & Freshness Policy (`T07-C`)

## 1. Exact Runtime Queue & Auth Durations
| Parameter | Value / Env Var | Source |
|---|---|---|
| **Outbox Polling Interval** | `250 ms` (`OUTBOX_POLL_MS`) | `backend/src/lib/sensorPipeline.ts` |
| **Outbox Batch Size** | `10` (`OUTBOX_BATCH_SIZE`, max `100`) | `backend/src/lib/sensorPipeline.ts` |
| **Worker Concurrency** | `2` (`OUTBOX_CONCURRENCY`, max `16`) | `backend/src/lib/sensorPipeline.ts` |
| **Claim Lease Duration** | `60 s` (`OUTBOX_LEASE_SECONDS`) | `backend/src/lib/sensorPipeline.ts`, `outbox.ts` |
| **Processing Timeout** | `15,000 ms` (`OUTBOX_PROCESSING_TIMEOUT_MS`) | `backend/src/lib/sensorPipeline.ts` |
| **Maximum Attempts** | `5` (`max_attempts`) | `backend/src/db/outbox.ts` |
| **Retry Backoff** | `min(300, 2^attempts * 5) * (1 ± 0.2)` seconds | `backend/src/db/outbox.ts` |
| **Completed (`done`) Outbox Retention** | `14` days (`OUTBOX_DONE_RETENTION_DAYS`) | `backend/src/db/outbox.ts` (`pruneCompletedOutboxEvents`) |
| **Dead-Letter (`dead`) Retention** | Indefinite until admin review/redrive | `backend/src/db/outbox.ts` |
| **Device Auth Timestamp Window** | `±120 s` (`X-Device-Timestamp`) | `backend/src/lib/deviceAuth.ts` |
| **Nonce Replay Retention** | `24` hours (`NONCE_RETENTION_HOURS`) | `backend/src/db/outbox.ts` (`getOutboxRetentionConfig`) |

## 2. Retention & Stale-Event Guarantees
- `pruneCompletedOutboxEvents(retentionDays)` deletes **only** `status = 'done'` rows with `completed_at < now() - interval`, never touching `pending`, `processing`, `dead`, `sensor_readings`, `inspections`, or `evidence` (verified in `t07QueueAndSse.test.ts`).
- Historical (`HISTORICAL_REPLAY`) and delayed telemetry (`observedAt` < `ingestedAt`) preserve original `observed_at` timestamps and never trigger physical actuators.
