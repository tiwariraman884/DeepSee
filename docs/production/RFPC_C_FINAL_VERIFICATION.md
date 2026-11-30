# DeepSea Guardian — RFPC-C Final Verification Report

**Phase:** RFPC-C — Independent Scientific ML Validation (***REMOVED***FPC-016***REMOVED***, ***REMOVED***FPC-029***REMOVED***)  
**Branch:** ***REMOVED***fix/critical-stabilization***REMOVED*** (base ***REMOVED***e319d7d***REMOVED*** ***REMOVED*** RFPC-C local commit)  
**Outcome:** *****REMOVED***RFPC_C_LOCAL_COMPLETE_SCIENTIFIC_EVIDENCE_REQUIRED***REMOVED***** | *****REMOVED***PUBLIC_DEPLOYMENT_BLOCKED***REMOVED*****

## 1. Acceptance Criteria (***REMOVED***SCI-R01***REMOVED*** – ***REMOVED***SCI-R07***REMOVED***)

| Criterion | Status | Evidence |
|---|---|---|
| **SCI-R01** | **PASS** | ***REMOVED***ml/verify_artifacts.py***REMOVED*** (***REMOVED***VERIFY_EXIT=0***REMOVED***, ***REMOVED***anomaly_model.pkl***REMOVED*** sha256 ***REMOVED***3e92f06b...***REMOVED***), ***REMOVED***ml/test_http.py***REMOVED*** (***REMOVED***ML_HTTP_EXIT=0***REMOVED***, ***REMOVED***6/6***REMOVED***), and prior T05/T06 reports verified intact |
| **SCI-R02** | **PASS** | Investigated USGS NWIS (***REMOVED***43***REMOVED*** active estuarine candidates, ***REMOVED***1***REMOVED*** complete 5-feature station ***REMOVED***381142122015801***REMOVED***) and WQP (***REMOVED***HTTP 406***REMOVED***); recorded licensing, QC, and label limitations (***REMOVED***INDEPENDENT_ENVIRONMENTAL_VALIDATION_REPORT.md***REMOVED***) |
| **SCI-R03** | **PASS (Blocker Documented)** | Evaluated ***REMOVED***100***REMOVED*** QC-filtered USGS observations (***REMOVED***381142122015801***REMOVED***): ***REMOVED***100/100***REMOVED*** ***REMOVED***APPLICABLE***REMOVED***, ***REMOVED***100/100***REMOVED*** predicted anomaly (***REMOVED***TP=10, FP=90, FN=0, TN=0***REMOVED*** vs threshold events); cross-station covariate shift & absence of general pollution labels documented |
| **SCI-R04** | **PASS (Bounded Coverage)** | Acquired ***REMOVED***74***REMOVED*** CC0/CC-BY iNaturalist Research Grade images (***REMOVED***26***REMOVED*** known across ***REMOVED***6/23***REMOVED*** classes, ***REMOVED***24***REMOVED*** unsupported marine, ***REMOVED***24***REMOVED*** non-marine) ***REMOVED*** ***REMOVED***4***REMOVED*** degraded synthetic cases; leakage caveat documented (***REMOVED***INDEPENDENT_SPECIES_OOD_EVALUATION_REPORT.md***REMOVED***) |
| **SCI-R05** | **PASS** | Evaluated MobileNetV3-Small (***REMOVED***23.08%***REMOVED*** known top-1, ***REMOVED***41.67%***REMOVED*** accepted acc, ***REMOVED***62.50%***REMOVED*** OOD false acceptance, ***REMOVED***20.87 ms***REMOVED***) & RF fallback (***REMOVED***19.23%***REMOVED*** known top-1, ***REMOVED***96.86 ms***REMOVED***) without tuning thresholds on final eval data |
| **SCI-R06** | **PASS** | Reviewed T06 ***REMOVED***OneClassSVM***REMOVED*** (***REMOVED***0.8791***REMOVED***) vs ***REMOVED***IsolationForest***REMOVED*** (***REMOVED***0.7467***REMOVED***); retained ***REMOVED***IsolationForest***REMOVED*** without retraining or leakage |
| **SCI-R07** | **PASS** | Both ***REMOVED***FPC-016***REMOVED*** and ***REMOVED***FPC-029***REMOVED*** accurately retained as ***REMOVED***OPEN***REMOVED*** (***REMOVED***SCIENTIFIC_EVIDENCE_DEPENDENT***REMOVED***); ***REMOVED***32***REMOVED*** resolved / ***REMOVED***13***REMOVED*** open |
