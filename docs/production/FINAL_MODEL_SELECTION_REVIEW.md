# DeepSea Guardian — Final Model Selection Review (T08-D)

**Phase:** T08 — Final Integrated Regression and System Verification  
**Decision:** **Retain `IsolationForest` (`1.0.0-coastal` / `1.0.0`) as the active production anomaly model; do NOT swap to `OneClassSVM`.**

## 1. Bounded Comparison Summary

- During T06 evaluation, a bounded `OneClassSVM` candidate achieved `val F1 = 0.8791` on the synthetic/coastal validation split compared to `IsolationForest` (`val F1 = 0.7467`).
- Production `ml/anomaly_model.pkl` (`IsolationForest`, `n_estimators=150`, `contamination=0.05`, SHA-256 `3e92f06b1069564e40ba978d6555ecd2`) and coastal domain-adapted `1.0.0-coastal` remain verified across:
  - `ml/verify_artifacts.py`: `PASS` (`smoke predict: labels=[1, -1] scores=[-0.4025, -0.7704]`).
  - `ml/evaluate_anomaly.py`: synthetic validation `Precision = 0.811`, `Recall = 0.702`, `F1 = 0.752`, `FPR = 0.041`, `FNR = 0.298` (`1918` TN, `82` FP, `149` FN, `351` TP).
  - Live `deepsea-t08-backend:candidate` runtime: coastal anomaly (`temperature=24.5, ph=5.9, salinity=18.0, oxygen=1.2, turbidity=45.0`) -> `APPLICABLE` (`isolation-forest-coastal`, `score=-0.7507`, `isAnomaly=true`); hypersaline out-of-domain (`salinity=42.5`) -> `MODEL_NOT_APPLICABLE` (`score=0.0`, `isAnomaly=false`, non-dispatch).

## 2. Rationale for Retaining `IsolationForest`

1. `OneClassSVM` (`0.8791`) was evaluated without an independent labelled real-world marine pollution holdout set.
2. `IsolationForest` provides bounded score calibration, deterministic `MODEL_NOT_APPLICABLE` domain gating, and verified runtime latency (~`1-35 ms` in `predict_server.py`).
3. **FPC Status Preserved:** `FPC-016` (available-data scientific ML validation) and `FPC-029` (species confidence and unknown-input OOD evaluation) remain `OPEN` (`SCIENTIFIC_EVIDENCE_DEPENDENT`) until independent labelled marine holdout datasets are available.
