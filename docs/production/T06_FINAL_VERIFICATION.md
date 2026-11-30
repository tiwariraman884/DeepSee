# T06 Final Verification — Scientific ML Improvement

- **Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***
- **T06 Status:** *****REMOVED***T06_COMPLETE***REMOVED*****
- **Public Deployment Status:** *****REMOVED***PUBLIC_DEPLOYMENT_BLOCKED***REMOVED*****

## Acceptance Matrix (***REMOVED***ML-01***REMOVED*** – ***REMOVED***ML-08***REMOVED***)
| Criterion | Status | Evidence |
|---|---|---|
| **ML-01** | **PASS** | ***REMOVED***scripts/t06_verify_and_analyze.py***REMOVED*** verified SHA-256 hashes, row counts (***REMOVED***3,835***REMOVED***/***REMOVED***2,400***REMOVED***/***REMOVED***1,248***REMOVED***), and ***REMOVED***0***REMOVED*** overlap across ***REMOVED***train***REMOVED***/***REMOVED***val***REMOVED***/***REMOVED***test***REMOVED***. |
| **ML-02** | **PASS** | Original ***REMOVED***anomaly_model.pkl***REMOVED*** (***REMOVED***3e92f06b...***REMOVED***) reproduced (***REMOVED***F1=0.752***REMOVED*** synthetic); domain shift quantified (***REMOVED***KS***REMOVED*** ***REMOVED***0.4053..0.9747***REMOVED***, ***REMOVED***PSI***REMOVED*** ***REMOVED***3.0245..12.4296***REMOVED***). |
| **ML-03** | **PASS** | ***REMOVED***MODEL_NOT_APPLICABLE***REMOVED*** implemented in ***REMOVED***ml/predict_server.py***REMOVED*** and ***REMOVED***backend/src/routes/sensors.ts***REMOVED***; verified in ***REMOVED***t06MlImprovement.test.ts***REMOVED***. |
| **ML-04** | **PASS** | Bounded ***REMOVED***IsolationForest***REMOVED*** search (***REMOVED***24***REMOVED*** configs) ***REMOVED*** ***REMOVED***RobustZScore***REMOVED***, ***REMOVED***LocalOutlierFactor***REMOVED***, ***REMOVED***OneClassSVM***REMOVED*** baselines trained on ***REMOVED***train***REMOVED*** and calibrated on ***REMOVED***val***REMOVED*** (***REMOVED***ANOMALY_MODEL_COMPARISON.md***REMOVED***). |
| **ML-05** | **PASS** | Selected ***REMOVED***isolation-forest-coastal***REMOVED*** (***REMOVED***1.0.0-coastal***REMOVED***, ***REMOVED***ml/coastal_anomaly_model.pkl***REMOVED***) evaluated once on frozen ***REMOVED***test***REMOVED*** (***REMOVED***F1=0.7660***REMOVED***, ***REMOVED***FPR=0.0048***REMOVED*** vs ***REMOVED***0.3906***REMOVED***, ***REMOVED***1.0000***REMOVED***) and promoted alongside preserved ***REMOVED***anomaly_model.pkl***REMOVED***. |
| **ML-06** | **PASS** | MobileNetV3-Small & RF fallback uncertainty evaluated (***REMOVED***SPECIES_UNCERTAINTY_REPORT.md***REMOVED***); ***REMOVED***IDENTIFIED***REMOVED***, ***REMOVED***UNCERTAIN***REMOVED***, ***REMOVED***UNSUPPORTED_INPUT***REMOVED***, ***REMOVED***INVALID_INPUT***REMOVED*** integrated. |
| **ML-07** | **PASS** | ***REMOVED***ml/model_registry.json***REMOVED*** (***REMOVED***1.1.0***REMOVED***) SHA-256 verified (***REMOVED***5/5***REMOVED*** models); ***REMOVED***scientific-data/page.tsx***REMOVED*** updated with applicability & uncertainty summary. |
| **ML-08** | **PASS** | Backend PG16 Jest *****REMOVED***31/31***REMOVED*** suites (***REMOVED***237/237***REMOVED*** tests, ***REMOVED***JEST_EXIT=0***REMOVED***)**; frontend ***REMOVED***tsc***REMOVED***/***REMOVED***lint***REMOVED***/***REMOVED***36/36***REMOVED*** tests/***REMOVED***next build***REMOVED*** (***REMOVED***96***REMOVED*** routes) clean; ***REMOVED***FPC-016***REMOVED*** & ***REMOVED***FPC-029***REMOVED*** honestly retained ***REMOVED***OPEN***REMOVED*** (***REMOVED***SCIENTIFIC_EVIDENCE_DEPENDENT***REMOVED***). |
