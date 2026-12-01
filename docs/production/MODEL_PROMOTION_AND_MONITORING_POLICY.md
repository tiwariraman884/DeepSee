# DeepSea Guardian — ML Monitoring & Model Promotion Policy

## 1. Runtime ML Monitoring (`S06-07`)
Implemented in `backend/src/lib/runtimeMetrics.ts` and exposed in `GET /api/system/intelligence` under `performance.mlMonitoring`:
- `recordMlOutcome(outcome, latencyMs?)`: tracks total inferences, anomaly vs normal counts, and error counts.
- `recordMissingFeatureEvent(source, missingFeatures)`: tracks incomplete telemetry vectors (`waiting_for_features`) by source (e.g., `hardware`, `argo`) and missing feature names.
- `recordUnsupportedInput(reason)`: tracks unsupported payloads or model-ineligible inputs.
- Wired into `backend/src/lib/pipeline/sensorConsumer.ts` for live outbox pipeline visibility.

## 2. Controlled Model Promotion Policy
A candidate model artifact must pass all 5 gates before promotion to `ml/model_registry.json`:
1. **Reproducibility:** Training script, random seed, dataset SHA-256, and pinned `scikit-learn` / `torch` versions recorded in `ml/model_registry.json`.
2. **Integrity:** Artifact SHA-256 verified by `loadAndVerifyModelRegistry()` (`GET /api/system/ml-registry` -> `allVerified: true`).
3. **Evaluation Thresholds:** Documented baseline comparison against `ml/evaluate_anomaly.py` (precision/recall/F1/FPR) or `species_classifier_metrics.json` without synthetic-only overfitting claims.
4. **Contract Compatibility:** Exact feature schema (`['temperature','ph','salinity','oxygen','turbidity']`) and `species_label_map.json` alignment verified in Linux Docker.
5. **Rollback Readiness:** Previous artifact digest retained in `ml/model_registry.json` metadata; outbox retries preserve telemetry if a worker fails to load.
