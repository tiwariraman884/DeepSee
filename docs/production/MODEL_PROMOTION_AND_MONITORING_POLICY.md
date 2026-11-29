# DeepSea Guardian — ML Monitoring & Model Promotion Policy

## 1. Runtime ML Monitoring (***REMOVED***S06-07***REMOVED***)
Implemented in ***REMOVED***backend/src/lib/runtimeMetrics.ts***REMOVED*** and exposed in ***REMOVED***GET /api/system/intelligence***REMOVED*** under ***REMOVED***performance.mlMonitoring***REMOVED***:
- ***REMOVED***recordMlOutcome(outcome, latencyMs?)***REMOVED***: tracks total inferences, anomaly vs normal counts, and error counts.
- ***REMOVED***recordMissingFeatureEvent(source, missingFeatures)***REMOVED***: tracks incomplete telemetry vectors (***REMOVED***waiting_for_features***REMOVED***) by source (e.g., ***REMOVED***hardware***REMOVED***, ***REMOVED***argo***REMOVED***) and missing feature names.
- ***REMOVED***recordUnsupportedInput(reason)***REMOVED***: tracks unsupported payloads or model-ineligible inputs.
- Wired into ***REMOVED***backend/src/lib/pipeline/sensorConsumer.ts***REMOVED*** for live outbox pipeline visibility.

## 2. Controlled Model Promotion Policy
A candidate model artifact must pass all 5 gates before promotion to ***REMOVED***ml/model_registry.json***REMOVED***:
1. **Reproducibility:** Training script, random seed, dataset SHA-256, and pinned ***REMOVED***scikit-learn***REMOVED*** / ***REMOVED***torch***REMOVED*** versions recorded in ***REMOVED***ml/model_registry.json***REMOVED***.
2. **Integrity:** Artifact SHA-256 verified by ***REMOVED***loadAndVerifyModelRegistry()***REMOVED*** (***REMOVED***GET /api/system/ml-registry***REMOVED*** -> ***REMOVED***allVerified: true***REMOVED***).
3. **Evaluation Thresholds:** Documented baseline comparison against ***REMOVED***ml/evaluate_anomaly.py***REMOVED*** (precision/recall/F1/FPR) or ***REMOVED***species_classifier_metrics.json***REMOVED*** without synthetic-only overfitting claims.
4. **Contract Compatibility:** Exact feature schema (***REMOVED***['temperature','ph','salinity','oxygen','turbidity']***REMOVED***) and ***REMOVED***species_label_map.json***REMOVED*** alignment verified in Linux Docker.
5. **Rollback Readiness:** Previous artifact digest retained in ***REMOVED***ml/model_registry.json***REMOVED*** metadata; outbox retries preserve telemetry if a worker fails to load.
