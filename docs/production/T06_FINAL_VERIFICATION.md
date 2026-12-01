# T06 Final Verification — Scientific ML Improvement

- **Branch:** `fix/critical-stabilization`
- **T06 Status:** **`T06_COMPLETE`**
- **Public Deployment Status:** **`PUBLIC_DEPLOYMENT_BLOCKED`**

## Acceptance Matrix (`ML-01` – `ML-08`)
| Criterion | Status | Evidence |
|---|---|---|
| **ML-01** | **PASS** | `scripts/t06_verify_and_analyze.py` verified SHA-256 hashes, row counts (`3,835`/`2,400`/`1,248`), and `0` overlap across `train`/`val`/`test`. |
| **ML-02** | **PASS** | Original `anomaly_model.pkl` (`3e92f06b...`) reproduced (`F1=0.752` synthetic); domain shift quantified (`KS` `0.4053..0.9747`, `PSI` `3.0245..12.4296`). |
| **ML-03** | **PASS** | `MODEL_NOT_APPLICABLE` implemented in `ml/predict_server.py` and `backend/src/routes/sensors.ts`; verified in `t06MlImprovement.test.ts`. |
| **ML-04** | **PASS** | Bounded `IsolationForest` search (`24` configs) + `RobustZScore`, `LocalOutlierFactor`, `OneClassSVM` baselines trained on `train` and calibrated on `val` (`ANOMALY_MODEL_COMPARISON.md`). |
| **ML-05** | **PASS** | Selected `isolation-forest-coastal` (`1.0.0-coastal`, `ml/coastal_anomaly_model.pkl`) evaluated once on frozen `test` (`F1=0.7660`, `FPR=0.0048` vs `0.3906`, `1.0000`) and promoted alongside preserved `anomaly_model.pkl`. |
| **ML-06** | **PASS** | MobileNetV3-Small & RF fallback uncertainty evaluated (`SPECIES_UNCERTAINTY_REPORT.md`); `IDENTIFIED`, `UNCERTAIN`, `UNSUPPORTED_INPUT`, `INVALID_INPUT` integrated. |
| **ML-07** | **PASS** | `ml/model_registry.json` (`1.1.0`) SHA-256 verified (`5/5` models); `scientific-data/page.tsx` updated with applicability & uncertainty summary. |
| **ML-08** | **PASS** | Backend PG16 Jest **`31/31` suites (`237/237` tests, `JEST_EXIT=0`)**; frontend `tsc`/`lint`/`36/36` tests/`next build` (`96` routes) clean; `FPC-016` & `FPC-029` honestly retained `OPEN` (`SCIENTIFIC_EVIDENCE_DEPENDENT`). |
