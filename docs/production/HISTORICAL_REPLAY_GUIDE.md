# DeepSea Guardian — Historical Scientific Replay Guide (S03-06)

Implemented in ***REMOVED***backend/src/lib/simulation/replayEngine.ts***REMOVED*** and ***REMOVED***/api/datasets/replay/****REMOVED***:

- **Lifecycle:** ***REMOVED***POST /api/datasets/replay***REMOVED*** -> ***REMOVED***POST /api/datasets/replay/:id/start***REMOVED*** -> ***REMOVED***pause***REMOVED*** -> ***REMOVED***resume***REMOVED*** -> ***REMOVED***step***REMOVED*** -> ***REMOVED***stop***REMOVED***.
- **Timestamp Separation:** Preserves original ***REMOVED***observed_at***REMOVED*** from ***REMOVED***SCIENTIFIC_IMPORT***REMOVED*** rows and records ***REMOVED***replayed_at***REMOVED*** separately at replay time.
- **Provenance & Isolation:** Tags rows ***REMOVED***source_origin='OBSERVED'***REMOVED***, ***REMOVED***acquisition_mode='HISTORICAL_REPLAY'***REMOVED***, ***REMOVED***replay_session_id=<id>***REMOVED***. Strictly isolated from physical actuator workflows.
- **Idempotency:** Uses ***REMOVED***reading_id = replay:<sessionId>:<sourceKey>***REMOVED*** with ***REMOVED***ON CONFLICT DO NOTHING***REMOVED*** so re-stepping never duplicates logical observations within a replay session.
