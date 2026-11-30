# DeepSea Guardian — Model Domain Applicability Policy (***REMOVED***T06***REMOVED***)

Implemented in [predict_server.py](file:///c:/Users/Lenovo/Desktop/DeepSea/ml/predict_server.py), [mlWorker.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/mlWorker.ts), and [sensors.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/routes/sensors.ts).

## Supported Environmental Domains
| Domain Key | Model Artifact | Temperature (***REMOVED***°C***REMOVED***) | Salinity (***REMOVED***PSU***REMOVED***) | Oxygen (***REMOVED***mg/L***REMOVED***) | Turbidity (***REMOVED***NTU***REMOVED***) | pH |
|---|---|---|---|---|---|---|
| ***REMOVED***deep_ocean***REMOVED*** | ***REMOVED***ml/anomaly_model.pkl***REMOVED*** (***REMOVED***1.0.0***REMOVED***) | ***REMOVED***[0.0, 16.0]***REMOVED*** | ***REMOVED***[33.0, 36.0]***REMOVED*** | ***REMOVED***[0.5, 7.0]***REMOVED*** | ***REMOVED***[0.0, 30.0]***REMOVED*** | ***REMOVED***[4.0, 9.5]***REMOVED*** |
| ***REMOVED***coastal***REMOVED*** | ***REMOVED***ml/coastal_anomaly_model.pkl***REMOVED*** (***REMOVED***1.0.0-coastal***REMOVED***) | ***REMOVED***[-2.5, 35.0]***REMOVED*** | ***REMOVED***[0.0, 40.0]***REMOVED*** | ***REMOVED***[0.0, 20.0]***REMOVED*** | ***REMOVED***[0.0, 500.0]***REMOVED*** | ***REMOVED***[4.0, 10.0]***REMOVED*** |

## Unsupported-Domain Behavior (***REMOVED***MODEL_NOT_APPLICABLE***REMOVED***)
- When ***REMOVED***domain="auto"***REMOVED*** (default) and an input falls outside **both** supported domains (or when an explicit ***REMOVED***domain***REMOVED*** is requested outside its bounds), ***REMOVED***predict_server.py***REMOVED*** returns ***REMOVED***status: "not_applicable"***REMOVED***, ***REMOVED***applicability: "MODEL_NOT_APPLICABLE"***REMOVED***, ***REMOVED***isAnomaly: false***REMOVED***, ***REMOVED***score: 0.0***REMOVED***, and an explicit ***REMOVED***reason***REMOVED***.
- ***REMOVED***POST /api/sensors/predict***REMOVED*** surfaces ***REMOVED***MODEL_NOT_APPLICABLE***REMOVED*** directly and **does not** publish ***REMOVED***TOPICS.ML_ANOMALY***REMOVED*** or trigger a drone dispatch.
- Missing-feature vectors (***REMOVED***mlReady=false***REMOVED***) continue to be skipped upstream without imputation.
- Historical replay and synthetic inputs never trigger physical actuators.
