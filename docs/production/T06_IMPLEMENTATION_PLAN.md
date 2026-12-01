# DeepSea Guardian — T06 Implementation Plan

- **Branch:** `fix/critical-stabilization` | **Starting Commit:** `bbb51eb`
- **Scope:** `FPC-016` (available-data scientific ML validation), `FPC-029` (species confidence & OOD evaluation), coastal domain-shift remediation, model applicability safeguards, and candidate integration.
- **Execution Sequence:**
  1. Verify T05 dataset hashes, split boundaries, and zero train/val/test leakage.
  2. Reproduce original synthetic baseline (`ml/anomaly_model.pkl`) and quantify coastal domain shift (`KS`, `Wasserstein`, `PSI`).
  3. Evaluate MobileNetV3-Small and Random Forest fallback uncertainty (`maxProb`, normalized entropy, top-2 margin, pixel std) on known samples & synthetic OOD/degraded inputs.
  4. Implement `MODEL_NOT_APPLICABLE` domain guard in `ml/predict_server.py` + `backend/src/routes/sensors.ts` and species uncertainty states (`IDENTIFIED`, `UNCERTAIN`, `UNSUPPORTED_INPUT`, `INVALID_INPUT`) in `ml/classify_species_server.py`.
  5. Train bounded coastal `IsolationForest` candidates on `t06_train_candidates.csv` (`3,835` rows), calibrate threshold on `t06_val_candidates.csv` (`2,400` rows), compare against `RobustZScore`, `LocalOutlierFactor`, and `OneClassSVM`, and evaluate once on untouched `t06_test_candidates.csv` (`1,248` rows).
  6. Register `isolation-forest-coastal` (`v1.0.0-coastal`) in `ml/model_registry.json`, verify backend PG16 + frontend + Playwright checks, and update FPC closure docs.
