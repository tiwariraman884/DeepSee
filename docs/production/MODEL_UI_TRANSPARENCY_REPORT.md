# DeepSea Guardian — Model UI Transparency Report (`T07-E`)

- **Anomaly Detector Tri-State Fix ([AnomalyDetector.tsx](file:///c:/Users/Lenovo/Desktop/DeepSea/frontend/src/components/ai/AnomalyDetector.tsx)):**
  - Previously, any response with `isAnomaly: false` rendered green `"Normal Water Quality Verified"`.
  - Now `status === "not_applicable" || applicability === "MODEL_NOT_APPLICABLE"` renders an amber warning (`"MODEL_NOT_APPLICABLE — Outside Supported Environmental Domain"`), displays the explicit `reason`, and never claims safe/normal water.
  - Applicable predictions display `modelId`, `modelVersion`, and `domain` (`deep_ocean` vs `coastal`).
- **Species Uncertainty:** `classify_species_server.py` returns `IDENTIFIED`, `UNCERTAIN`, `UNSUPPORTED_INPUT`, or `INVALID_INPUT` while preserving `actualModel` (`mobilenet_v3_small` vs `random_forest_classifier`) and `fallback` status.
- **Model-Selection Limitation Preserved for T08:** `OneClassSVM` (`val F1=0.8791`) vs `IsolationForest` (`val F1=0.7467`) remains recorded for bounded T08 review; `IsolationForest` (`1.0.0-coastal`) remains the active coastal candidate.
