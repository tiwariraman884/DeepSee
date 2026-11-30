# DeepSea Guardian — Independent Environmental Anomaly Validation Report (***REMOVED***FPC-016***REMOVED***)

**Phase:** RFPC-C — Independent Scientific ML Validation  
**Date:** ***REMOVED***2026-11-30***REMOVED***  
**Status:** *****REMOVED***FPC-016***REMOVED*** REMAINS ***REMOVED***OPEN***REMOVED*** (***REMOVED***SCIENTIFIC_EVIDENCE_DEPENDENT***REMOVED***)**

## 1. Sources Investigated

| Source | Endpoint / Method | Accessibility | Licensing | Label Suitability |
|---|---|---|---|---|
| **USGS NWIS Instantaneous Values** | ***REMOVED***waterservices.usgs.gov/nwis/site/***REMOVED*** & ***REMOVED***/nwis/iv/***REMOVED*** (***REMOVED***00010***REMOVED***, ***REMOVED***00400***REMOVED***, ***REMOVED***00480***REMOVED***/***REMOVED***90860***REMOVED***, ***REMOVED***00300***REMOVED***, ***REMOVED***63680***REMOVED***) | **HTTP 200** (***REMOVED***43***REMOVED*** active estuarine candidates; ***REMOVED***1***REMOVED*** station with complete 7-day 5-feature timestamps) | US Federal Public Domain (USGS) | No general pollution labels; supports **threshold-event agreement** only (***REMOVED***DO < 2.0 mg/L***REMOVED***, ***REMOVED***Turbidity > 50 FNU***REMOVED***, ***REMOVED***pH < 6.5***REMOVED*** or ***REMOVED***> 9.0***REMOVED***) |
| **EPA/USGS Water Quality Portal (WQP)** | ***REMOVED***waterqualitydata.us/data/Station/search***REMOVED*** | HTTP 406 (content negotiation / non-aligned multi-probe grab samples) | US Federal Public Domain | Sparse simultaneous 5-feature alignment |

## 2. Independent Dataset Acquired (***REMOVED***usgs_env_eval.json***REMOVED***)

- **Station:** USGS ***REMOVED***381142122015801***REMOVED*** — *FIRST MALLARD BRANCH NR FAIRFIELD CA* (***REMOVED***lat=38.19489444***REMOVED***, ***REMOVED***lng=-122.0328139***REMOVED***, Suisun Marsh / San Francisco Estuary — **independent from T05/T06 NOAA NERRS stations ***REMOVED***apaebwq***REMOVED***, ***REMOVED***elksmwq***REMOVED***, ***REMOVED***pdbbywq***REMOVED*****).
- **Source URL:** ***REMOVED***https://waterservices.usgs.gov/nwis/iv/?format=json&sites=381142122015801&parameterCd=00010,00400,00480,90860,00300,63680&period=P7D***REMOVED***
- **SHA-256 (raw JSON):** ***REMOVED***949113a5f807c46d35c0e6fec4d55aae9c2fe5101bbf8cf2d1de27950dc285c9***REMOVED***
- **Sample:** ***REMOVED***652***REMOVED*** complete QC-filtered 5-feature timestamps over 7 days; ***REMOVED***100***REMOVED*** evenly spaced rows evaluated (***REMOVED***0***REMOVED*** missing features, ***REMOVED***100/100***REMOVED*** ***REMOVED***APPLICABLE***REMOVED***).

## 3. Unchanged Model Evaluation (***REMOVED***coastal_anomaly_model.pkl***REMOVED*** ***REMOVED***1.0.0-coastal***REMOVED***)

- **Descriptive Predictions:** ***REMOVED***100 / 100***REMOVED*** (***REMOVED***100%***REMOVED***) flagged as ***REMOVED***isAnomaly = true***REMOVED*** (***REMOVED***0***REMOVED*** normal).
- **Threshold-Event Agreement (***REMOVED***DO < 2.0 mg/L***REMOVED*** or ***REMOVED***Turbidity > 50 FNU***REMOVED*** or ***REMOVED***pH < 6.5***REMOVED*** or ***REMOVED***> 9.0***REMOVED***):**
  - Positive threshold events: ***REMOVED***10***REMOVED*** (***REMOVED***0***REMOVED*** hypoxia ***REMOVED***< 2.0 mg/L***REMOVED***, ***REMOVED***10***REMOVED*** turbidity/pH threshold exceedances).
  - Negative (within-threshold) observations: ***REMOVED***90***REMOVED***.
  - Confusion matrix (***REMOVED***TP / FP / FN / TN***REMOVED***): *****REMOVED***10 / 90 / 0 / 0***REMOVED***** (***REMOVED***Recall = 1.000***REMOVED***, ***REMOVED***Precision = 0.100***REMOVED***, ***REMOVED***F1 = 0.1818***REMOVED***, ***REMOVED***FPR = 1.000***REMOVED*** vs threshold events).
- **Scientific Finding:** Even after T06 coastal domain adaptation on 3 NOAA NERRS stations, an unseen California estuarine marsh (***REMOVED***381142122015801***REMOVED***) experiences severe cross-station covariate shift (***REMOVED***100%***REMOVED*** anomaly rate).

## 4. Bounded ***REMOVED***OneClassSVM***REMOVED*** Review

- T06 validation F1 (***REMOVED***OneClassSVM***REMOVED*** ***REMOVED***0.8791***REMOVED*** vs ***REMOVED***IsolationForest***REMOVED*** ***REMOVED***0.7467***REMOVED***) was measured on synthetic anomalies over the 3 NOAA NERRS stations.
- No independent labelled general pollution dataset is available; ***REMOVED***IsolationForest***REMOVED*** (***REMOVED***1.0.0-coastal***REMOVED*** / ***REMOVED***1.0.0***REMOVED***) is retained and ***REMOVED***OneClassSVM***REMOVED*** remains a research challenger without retraining or hyperparameter search.

## 5. Closure Determination

*****REMOVED***FPC-016***REMOVED*** remains ***REMOVED***OPEN***REMOVED*** (***REMOVED***SCIENTIFIC_EVIDENCE_DEPENDENT***REMOVED***)**: neither independent general pollution ground-truth labels nor multi-estuary cross-station calibration exist.
