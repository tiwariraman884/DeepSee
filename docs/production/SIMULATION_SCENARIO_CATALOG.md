# DeepSea Guardian — Deterministic Scenario Catalog (S03-05)

Implemented in ***REMOVED***backend/src/lib/simulation/scenarioEngine.ts***REMOVED*** and ***REMOVED***ml/simulate_live_data.py***REMOVED*** (***REMOVED***GET /api/datasets/scenarios***REMOVED***, ***REMOVED***POST /api/datasets/scenarios/:id/preview***REMOVED***):

1. ***REMOVED***normal_environmental***REMOVED*** — Seeded baseline within normal marine ranges; ***REMOVED***mlReady=true***REMOVED***, no anomaly. Not scientifically validated field truth.
2. ***REMOVED***sudden_multivariate_anomaly***REMOVED*** — Synthetic chemical-spill signature (***REMOVED***pH 5.6-6.2***REMOVED***, ***REMOVED***oxygen 1.2-1.8***REMOVED***, ***REMOVED***turbidity 15-22***REMOVED***); triggers simulated alert/dispatch. Model outlier only, not confirmed pollution.
3. ***REMOVED***gradual_environmental_change***REMOVED*** — Monotonic drift across steps until multivariate threshold triggers.
4. ***REMOVED***low_dissolved_oxygen***REMOVED*** — Hypoxia stress (***REMOVED***1.1-1.9 mg/L***REMOVED***) without invented universal thresholds.
5. ***REMOVED***sensor_disconnection***REMOVED*** — Drops transmissions on steps 1-2; resumes with fresh nonce on step 3.
6. ***REMOVED***missing_measurements***REMOVED*** — Omits ***REMOVED***ph***REMOVED*** and ***REMOVED***turbidity***REMOVED***; persisted as ***REMOVED***NULL***REMOVED*** with ***REMOVED***mlReady=false***REMOVED***, 0 ML calls.
7. ***REMOVED***delayed_telemetry***REMOVED*** — Sets ***REMOVED***observedAt***REMOVED*** 60s in the past while keeping ***REMOVED***X-Device-Timestamp***REMOVED*** current (within ***REMOVED***±120s***REMOVED*** replay window).
8. ***REMOVED***duplicate_transmission***REMOVED*** — Re-transmits step 0 ***REMOVED***readingId***REMOVED*** with a fresh nonce; backend returns ***REMOVED***200 idempotent=true***REMOVED*** with 1 logical row.
