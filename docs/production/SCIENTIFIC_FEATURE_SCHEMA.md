# DeepSea Guardian — Scientific Feature Schema (***REMOVED***IsolationForest***REMOVED***)

Verified directly from [predict_server.py](file:///c:/Users/Lenovo/Desktop/DeepSea/ml/predict_server.py), [anomaly_model.pkl](file:///c:/Users/Lenovo/Desktop/DeepSea/ml/anomaly_model.pkl), [ocean_sensor_data.csv](file:///c:/Users/Lenovo/Desktop/DeepSea/ml/ocean_sensor_data.csv), and [validator.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/dataQuality/validator.ts).

## 1. Production Model Contract (Unchanged)
- **Artifact:** ***REMOVED***ml/anomaly_model.pkl***REMOVED*** (***REMOVED***sklearn.ensemble.IsolationForest***REMOVED***, ***REMOVED***n_estimators=150***REMOVED***, ***REMOVED***contamination=0.05***REMOVED***, ***REMOVED***offset_=-0.578283***REMOVED***)
- **Scaler:** None (***REMOVED***anomaly_scaler.pkl***REMOVED*** absent; raw feature DataFrame passed directly)
- **Exact Feature Order:** ***REMOVED***["temperature", "ph", "salinity", "oxygen", "turbidity"]***REMOVED***
- **Missing-Feature Behavior:** Strict no-imputation; any ***REMOVED***null***REMOVED*** feature sets ***REMOVED***mlReady=false***REMOVED*** and skips ML inference.

| Feature | Required Unit | Plausibility Bounds (***REMOVED***validator.ts***REMOVED***) | Training CSV (***REMOVED***ocean_sensor_data.csv***REMOVED***, ***REMOVED***5000***REMOVED*** rows) ***REMOVED***[min .. median .. max]***REMOVED*** |
|---|---|---|---|
| ***REMOVED***temperature***REMOVED*** | ***REMOVED***degree_Celsius***REMOVED*** (***REMOVED***°C***REMOVED***) | ***REMOVED***[-2.5, 45]***REMOVED*** | ***REMOVED***2.00 .. 3.03 .. 14.99***REMOVED*** |
| ***REMOVED***ph***REMOVED*** | ***REMOVED***pH***REMOVED*** (standard units) | ***REMOVED***[0, 14]***REMOVED*** | ***REMOVED***6.00 .. 7.95 .. 8.10***REMOVED*** |
| ***REMOVED***salinity***REMOVED*** | ***REMOVED***PSU***REMOVED*** | ***REMOVED***[0, 45]***REMOVED*** | ***REMOVED***34.00 .. 34.50 .. 35.00***REMOVED*** |
| ***REMOVED***oxygen***REMOVED*** | ***REMOVED***mg/L***REMOVED*** | ***REMOVED***[0, 25]***REMOVED*** | ***REMOVED***1.01 .. 4.99 .. 6.00***REMOVED*** |
| ***REMOVED***turbidity***REMOVED*** | ***REMOVED***NTU***REMOVED*** (***REMOVED***FNU/NTU***REMOVED*** SWMP-equivalent) | ***REMOVED***[0, 1000]***REMOVED*** | ***REMOVED***0.10 .. 0.55 .. 14.81***REMOVED*** |

***REMOVED******REMOVED******REMOVED***json
{
  "schemaVersion": "1.0.0",
  "modelId": "isolation-forest-anomaly",
  "featureOrder": ["temperature", "ph", "salinity", "oxygen", "turbidity"],
  "units": { "temperature": "degC", "ph": "pH", "salinity": "PSU", "oxygen": "mg/L", "turbidity": "NTU" },
  "scalerAttached": false,
  "requiresCompleteVector": true
}
***REMOVED******REMOVED******REMOVED***
