# DeepSea Guardian — Scientific Feature Schema (`IsolationForest`)

Verified directly from [predict_server.py](file:///c:/Users/Lenovo/Desktop/DeepSea/ml/predict_server.py), [anomaly_model.pkl](file:///c:/Users/Lenovo/Desktop/DeepSea/ml/anomaly_model.pkl), [ocean_sensor_data.csv](file:///c:/Users/Lenovo/Desktop/DeepSea/ml/ocean_sensor_data.csv), and [validator.ts](file:///c:/Users/Lenovo/Desktop/DeepSea/backend/src/lib/dataQuality/validator.ts).

## 1. Production Model Contract (Unchanged)
- **Artifact:** `ml/anomaly_model.pkl` (`sklearn.ensemble.IsolationForest`, `n_estimators=150`, `contamination=0.05`, `offset_=-0.578283`)
- **Scaler:** None (`anomaly_scaler.pkl` absent; raw feature DataFrame passed directly)
- **Exact Feature Order:** `["temperature", "ph", "salinity", "oxygen", "turbidity"]`
- **Missing-Feature Behavior:** Strict no-imputation; any `null` feature sets `mlReady=false` and skips ML inference.

| Feature | Required Unit | Plausibility Bounds (`validator.ts`) | Training CSV (`ocean_sensor_data.csv`, `5000` rows) `[min .. median .. max]` |
|---|---|---|---|
| `temperature` | `degree_Celsius` (`°C`) | `[-2.5, 45]` | `2.00 .. 3.03 .. 14.99` |
| `ph` | `pH` (standard units) | `[0, 14]` | `6.00 .. 7.95 .. 8.10` |
| `salinity` | `PSU` | `[0, 45]` | `34.00 .. 34.50 .. 35.00` |
| `oxygen` | `mg/L` | `[0, 25]` | `1.01 .. 4.99 .. 6.00` |
| `turbidity` | `NTU` (`FNU/NTU` SWMP-equivalent) | `[0, 1000]` | `0.10 .. 0.55 .. 14.81` |

```json
{
  "schemaVersion": "1.0.0",
  "modelId": "isolation-forest-anomaly",
  "featureOrder": ["temperature", "ph", "salinity", "oxygen", "turbidity"],
  "units": { "temperature": "degC", "ph": "pH", "salinity": "PSU", "oxygen": "mg/L", "turbidity": "NTU" },
  "scalerAttached": false,
  "requiresCompleteVector": true
}
```
