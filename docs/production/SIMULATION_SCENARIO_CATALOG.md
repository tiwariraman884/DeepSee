# DeepSea Guardian — Deterministic Scenario Catalog (S03-05)

Implemented in `backend/src/lib/simulation/scenarioEngine.ts` and `ml/simulate_live_data.py` (`GET /api/datasets/scenarios`, `POST /api/datasets/scenarios/:id/preview`):

1. `normal_environmental` — Seeded baseline within normal marine ranges; `mlReady=true`, no anomaly. Not scientifically validated field truth.
2. `sudden_multivariate_anomaly` — Synthetic chemical-spill signature (`pH 5.6-6.2`, `oxygen 1.2-1.8`, `turbidity 15-22`); triggers simulated alert/dispatch. Model outlier only, not confirmed pollution.
3. `gradual_environmental_change` — Monotonic drift across steps until multivariate threshold triggers.
4. `low_dissolved_oxygen` — Hypoxia stress (`1.1-1.9 mg/L`) without invented universal thresholds.
5. `sensor_disconnection` — Drops transmissions on steps 1-2; resumes with fresh nonce on step 3.
6. `missing_measurements` — Omits `ph` and `turbidity`; persisted as `NULL` with `mlReady=false`, 0 ML calls.
7. `delayed_telemetry` — Sets `observedAt` 60s in the past while keeping `X-Device-Timestamp` current (within `±120s` replay window).
8. `duplicate_transmission` — Re-transmits step 0 `readingId` with a fresh nonce; backend returns `200 idempotent=true` with 1 logical row.
