# DeepSea Guardian — Final Model Selection Review (T08-D)

**Phase:** T08 — Final Integrated Regression and System Verification  
**Decision:** **Retain ***REMOVED***IsolationForest***REMOVED*** (***REMOVED***1.0.0-coastal***REMOVED*** / ***REMOVED***1.0.0***REMOVED***) as the active production anomaly model; do NOT swap to ***REMOVED***OneClassSVM***REMOVED***.**

## 1. Bounded Comparison Summary

- During T06 evaluation, a bounded ***REMOVED***OneClassSVM***REMOVED*** candidate achieved ***REMOVED***val F1 = 0.8791***REMOVED*** on the synthetic/coastal validation split compared to ***REMOVED***IsolationForest***REMOVED*** (***REMOVED***val F1 = 0.7467***REMOVED***).
- Production ***REMOVED***ml/anomaly_model.pkl***REMOVED*** (***REMOVED***IsolationForest***REMOVED***, ***REMOVED***n_estimators=150***REMOVED***, ***REMOVED***contamination=0.05***REMOVED***, SHA-256 ***REMOVED***3e92f06b1069564e40ba978d6555ecd2***REMOVED***) and coastal domain-adapted ***REMOVED***1.0.0-coastal***REMOVED*** remain verified across:
  - ***REMOVED***ml/verify_artifacts.py***REMOVED***: ***REMOVED***PASS***REMOVED*** (***REMOVED***smoke predict: labels=[1, -1] scores=[-0.4025, -0.7704]***REMOVED***).
  - ***REMOVED***ml/evaluate_anomaly.py***REMOVED***: synthetic validation ***REMOVED***Precision = 0.811***REMOVED***, ***REMOVED***Recall = 0.702***REMOVED***, ***REMOVED***F1 = 0.752***REMOVED***, ***REMOVED***FPR = 0.041***REMOVED***, ***REMOVED***FNR = 0.298***REMOVED*** (***REMOVED***1918***REMOVED*** TN, ***REMOVED***82***REMOVED*** FP, ***REMOVED***149***REMOVED*** FN, ***REMOVED***351***REMOVED*** TP).
  - Live ***REMOVED***deepsea-t08-backend:candidate***REMOVED*** runtime: coastal anomaly (***REMOVED***temperature=24.5, ph=5.9, salinity=18.0, oxygen=1.2, turbidity=45.0***REMOVED***) -> ***REMOVED***APPLICABLE***REMOVED*** (***REMOVED***isolation-forest-coastal***REMOVED***, ***REMOVED***score=-0.7507***REMOVED***, ***REMOVED***isAnomaly=true***REMOVED***); hypersaline out-of-domain (***REMOVED***salinity=42.5***REMOVED***) -> ***REMOVED***MODEL_NOT_APPLICABLE***REMOVED*** (***REMOVED***score=0.0***REMOVED***, ***REMOVED***isAnomaly=false***REMOVED***, non-dispatch).

## 2. Rationale for Retaining ***REMOVED***IsolationForest***REMOVED***

1. ***REMOVED***OneClassSVM***REMOVED*** (***REMOVED***0.8791***REMOVED***) was evaluated without an independent labelled real-world marine pollution holdout set.
2. ***REMOVED***IsolationForest***REMOVED*** provides bounded score calibration, deterministic ***REMOVED***MODEL_NOT_APPLICABLE***REMOVED*** domain gating, and verified runtime latency (~***REMOVED***1-35 ms***REMOVED*** in ***REMOVED***predict_server.py***REMOVED***).
3. **FPC Status Preserved:** ***REMOVED***FPC-016***REMOVED*** (available-data scientific ML validation) and ***REMOVED***FPC-029***REMOVED*** (species confidence and unknown-input OOD evaluation) remain ***REMOVED***OPEN***REMOVED*** (***REMOVED***SCIENTIFIC_EVIDENCE_DEPENDENT***REMOVED***) until independent labelled marine holdout datasets are available.
