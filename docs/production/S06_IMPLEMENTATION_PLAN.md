# DeepSea Guardian — S06 Implementation Plan (Production ML Engineering)

**Phase:** S06  
**Branch:** `fix/critical-stabilization`  
**Strategy:** Software-first production ML lifecycle hardening without fabricated scientific claims or unnecessary retraining.

## Scope (`S06-01`–`S06-08`)
1. **Reconcile Artifacts & Configs (`S06-01`):** Audit `anomaly_model.pkl`, `species_classifier.pt`, `species_classifier.pkl`, and `forecast_spread.py`; document exact `sklearn` versions, sizes, SHA-256 digests, and script vs artifact discrepancies (`n_estimators=150` vs `100`).
2. **Dataset & Registry Provenance (`S06-02`):** Add `ml/model_registry.json` and `backend/src/lib/mlRegistry.ts` (`loadAndVerifyModelRegistry`) with SHA-256 verification; separate synthetic datasets (`ocean_sensor_data.csv`) from observed Argo samples (`argo_sample_2025_01_01.csv`).
3. **Anomaly Baseline & Argo Suitability (`S06-03`):** Re-verify `ml/evaluate_anomaly.py` in Linux Docker (`sklearn 1.9.1`) and evaluate `data/scientific/argo_sample_2025_01_01.csv` feature eligibility.
4. **Species Classifier Evaluation (`S06-04`):** Document `species_classifier_metrics.json`, Docker `RandomForestClassifier` fallback (`torch` absent in `ml/requirements.txt`), and invalid-input / unknown-class behavior.
5. **Scientific Conversions & Forecast Limitations (`S06-05`):** Upgrade `convertDepth` (UNESCO latitude-dependent gravity) and `convertOxygen` (`T,S`-aware seawater density via `estimateSeawaterDensityKgPerL`) in `backend/src/lib/dataQuality/validator.ts` with explicit limitation strings when `lat` or `T/S` are absent.
6. **Versioned Serving & Failure Handling (`S06-06`):** Expose `GET /api/system/ml-registry` and preserve outbox retry on ML worker failures.
7. **ML Monitoring & Promotion Policy (`S06-07`):** Add `recordMlOutcome`, `recordMissingFeatureEvent`, `recordUnsupportedInput`, and `getMlMonitoringStats` in `backend/src/lib/runtimeMetrics.ts`, wired into `sensorConsumer.ts` and `/api/system/intelligence`.
8. **Regression & Verification (`S06-08`):** Full PostgreSQL Jest regression without `--forceExit`, frontend build/tests, secret scan, Docker Compose verification, and register updates.
