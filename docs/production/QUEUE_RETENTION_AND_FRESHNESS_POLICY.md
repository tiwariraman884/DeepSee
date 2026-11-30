# DeepSea Guardian — Queue Retention & Freshness Policy (***REMOVED***T07-C***REMOVED***)

## 1. Exact Runtime Queue & Auth Durations
| Parameter | Value / Env Var | Source |
|---|---|---|
| **Outbox Polling Interval** | ***REMOVED***250 ms***REMOVED*** (***REMOVED***OUTBOX_POLL_MS***REMOVED***) | ***REMOVED***backend/src/lib/sensorPipeline.ts***REMOVED*** |
| **Outbox Batch Size** | ***REMOVED***10***REMOVED*** (***REMOVED***OUTBOX_BATCH_SIZE***REMOVED***, max ***REMOVED***100***REMOVED***) | ***REMOVED***backend/src/lib/sensorPipeline.ts***REMOVED*** |
| **Worker Concurrency** | ***REMOVED***2***REMOVED*** (***REMOVED***OUTBOX_CONCURRENCY***REMOVED***, max ***REMOVED***16***REMOVED***) | ***REMOVED***backend/src/lib/sensorPipeline.ts***REMOVED*** |
| **Claim Lease Duration** | ***REMOVED***60 s***REMOVED*** (***REMOVED***OUTBOX_LEASE_SECONDS***REMOVED***) | ***REMOVED***backend/src/lib/sensorPipeline.ts***REMOVED***, ***REMOVED***outbox.ts***REMOVED*** |
| **Processing Timeout** | ***REMOVED***15,000 ms***REMOVED*** (***REMOVED***OUTBOX_PROCESSING_TIMEOUT_MS***REMOVED***) | ***REMOVED***backend/src/lib/sensorPipeline.ts***REMOVED*** |
| **Maximum Attempts** | ***REMOVED***5***REMOVED*** (***REMOVED***max_attempts***REMOVED***) | ***REMOVED***backend/src/db/outbox.ts***REMOVED*** |
| **Retry Backoff** | ***REMOVED***min(300, 2^attempts * 5) * (1 ± 0.2)***REMOVED*** seconds | ***REMOVED***backend/src/db/outbox.ts***REMOVED*** |
| **Completed (***REMOVED***done***REMOVED***) Outbox Retention** | ***REMOVED***14***REMOVED*** days (***REMOVED***OUTBOX_DONE_RETENTION_DAYS***REMOVED***) | ***REMOVED***backend/src/db/outbox.ts***REMOVED*** (***REMOVED***pruneCompletedOutboxEvents***REMOVED***) |
| **Dead-Letter (***REMOVED***dead***REMOVED***) Retention** | Indefinite until admin review/redrive | ***REMOVED***backend/src/db/outbox.ts***REMOVED*** |
| **Device Auth Timestamp Window** | ***REMOVED***±120 s***REMOVED*** (***REMOVED***X-Device-Timestamp***REMOVED***) | ***REMOVED***backend/src/lib/deviceAuth.ts***REMOVED*** |
| **Nonce Replay Retention** | ***REMOVED***24***REMOVED*** hours (***REMOVED***NONCE_RETENTION_HOURS***REMOVED***) | ***REMOVED***backend/src/db/outbox.ts***REMOVED*** (***REMOVED***getOutboxRetentionConfig***REMOVED***) |

## 2. Retention & Stale-Event Guarantees
- ***REMOVED***pruneCompletedOutboxEvents(retentionDays)***REMOVED*** deletes **only** ***REMOVED***status = 'done'***REMOVED*** rows with ***REMOVED***completed_at < now() - interval***REMOVED***, never touching ***REMOVED***pending***REMOVED***, ***REMOVED***processing***REMOVED***, ***REMOVED***dead***REMOVED***, ***REMOVED***sensor_readings***REMOVED***, ***REMOVED***inspections***REMOVED***, or ***REMOVED***evidence***REMOVED*** (verified in ***REMOVED***t07QueueAndSse.test.ts***REMOVED***).
- Historical (***REMOVED***HISTORICAL_REPLAY***REMOVED***) and delayed telemetry (***REMOVED***observedAt***REMOVED*** < ***REMOVED***ingestedAt***REMOVED***) preserve original ***REMOVED***observed_at***REMOVED*** timestamps and never trigger physical actuators.
