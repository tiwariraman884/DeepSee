# DeepSea Guardian — Model Domain Applicability Policy (`T06`)

Implemented in [predict_server.py](file:///c:/Users/Lenovo/Desktop/DeepSea/ml/predict_server.py), [mlWorker.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/mlWorker.ts), and [sensors.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/routes/sensors.ts).

## Supported Environmental Domains
| Domain Key | Model Artifact | Temperature (`°C`) | Salinity (`PSU`) | Oxygen (`mg/L`) | Turbidity (`NTU`) | pH |
|---|---|---|---|---|---|---|
| `deep_ocean` | `ml/anomaly_model.pkl` (`1.0.0`) | `[0.0, 16.0]` | `[33.0, 36.0]` | `[0.5, 7.0]` | `[0.0, 30.0]` | `[4.0, 9.5]` |
| `coastal` | `ml/coastal_anomaly_model.pkl` (`1.0.0-coastal`) | `[-2.5, 35.0]` | `[0.0, 40.0]` | `[0.0, 20.0]` | `[0.0, 500.0]` | `[4.0, 10.0]` |

## Unsupported-Domain Behavior (`MODEL_NOT_APPLICABLE`)
- When `domain="auto"` (default) and an input falls outside **both** supported domains (or when an explicit `domain` is requested outside its bounds), `predict_server.py` returns `status: "not_applicable"`, `applicability: "MODEL_NOT_APPLICABLE"`, `isAnomaly: false`, `score: 0.0`, and an explicit `reason`.
- `POST /api/sensors/predict` surfaces `MODEL_NOT_APPLICABLE` directly and **does not** publish `TOPICS.ML_ANOMALY` or trigger a drone dispatch.
- Missing-feature vectors (`mlReady=false`) continue to be skipped upstream without imputation.
- Historical replay and synthetic inputs never trigger physical actuators.
