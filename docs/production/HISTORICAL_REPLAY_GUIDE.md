# DeepSea Guardian — Historical Scientific Replay Guide (S03-06)

Implemented in `backend/src/lib/simulation/replayEngine.ts` and `/api/datasets/replay/*`:

- **Lifecycle:** `POST /api/datasets/replay` -> `POST /api/datasets/replay/:id/start` -> `pause` -> `resume` -> `step` -> `stop`.
- **Timestamp Separation:** Preserves original `observed_at` from `SCIENTIFIC_IMPORT` rows and records `replayed_at` separately at replay time.
- **Provenance & Isolation:** Tags rows `source_origin='OBSERVED'`, `acquisition_mode='HISTORICAL_REPLAY'`, `replay_session_id=<id>`. Strictly isolated from physical actuator workflows.
- **Idempotency:** Uses `reading_id = replay:<sessionId>:<sourceKey>` with `ON CONFLICT DO NOTHING` so re-stepping never duplicates logical observations within a replay session.
