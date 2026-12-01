# Model Card — `isolation-forest-coastal` (`v1.0.0-coastal`)

- **Model ID:** `isolation-forest-coastal` | **Version:** `1.0.0-coastal`
- **Artifact:** `ml/coastal_anomaly_model.pkl` (`2,173,042` bytes, SHA-256 `54b7742541556b32e7fc7ac49d5637f2ffc64e4f3f657e8d0cae9b6d9d930c8b`)
- **Algorithm:** `StandardScaler` + `sklearn.ensemble.IsolationForest` (`n_estimators=100`, `max_samples=512`, `max_features=0.8`, `contamination=0.01`, `random_state=42`, calibrated decision threshold `-0.666513` on `score_samples`)
- **Feature Contract (exact order):** `["temperature" (°C), "ph", "salinity" (PSU), "oxygen" (mg/L), "turbidity" (NTU/FNU)]`
- **Training Data:** `data/scientific/t06_datasets/t06_train_candidates.csv` (`3,835` unlabelled QAQC-approved NOAA NERRS observations from `apaebwq` + `pdbbywq`, `2025-10-01`..`2025-10-20`)
- **Applicable Domain:** Coastal & estuarine waters (`temp -2.5..35 °C`, `salinity 0..40 PSU`, `oxygen 0..20 mg/L`, `turbidity 0..500 NTU`, `pH 4..10`).
- **Evaluation:** Frozen test set (`1,248` unlabelled NOAA + `400` synthetic coastal anomalies, `seed=202`): `Precision=0.9767`, `Recall=0.6300`, `F1=0.7660`, `F2=0.6781`, `FPR=0.0048`; unlabelled NOAA test fraction flagged: `6/1248` (`0.48%`, all on `elksmwq`).
- **Limitations:** Trained on unlabelled coastal observations assuming low ambient contamination; synthetic anomaly benchmarks do not establish real-world pollution detection accuracy (`FPC-016` remains `OPEN`).
