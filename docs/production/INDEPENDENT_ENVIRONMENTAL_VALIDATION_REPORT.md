# DeepSea Guardian — Independent Environmental Anomaly Validation Report (`FPC-016`)

**Phase:** RFPC-C — Independent Scientific ML Validation  
**Date:** `2026-11-30`  
**Status:** **`FPC-016` REMAINS `OPEN` (`SCIENTIFIC_EVIDENCE_DEPENDENT`)**

## 1. Sources Investigated

| Source | Endpoint / Method | Accessibility | Licensing | Label Suitability |
|---|---|---|---|---|
| **USGS NWIS Instantaneous Values** | `waterservices.usgs.gov/nwis/site/` & `/nwis/iv/` (`00010`, `00400`, `00480`/`90860`, `00300`, `63680`) | **HTTP 200** (`43` active estuarine candidates; `1` station with complete 7-day 5-feature timestamps) | US Federal Public Domain (USGS) | No general pollution labels; supports **threshold-event agreement** only (`DO < 2.0 mg/L`, `Turbidity > 50 FNU`, `pH < 6.5` or `> 9.0`) |
| **EPA/USGS Water Quality Portal (WQP)** | `waterqualitydata.us/data/Station/search` | HTTP 406 (content negotiation / non-aligned multi-probe grab samples) | US Federal Public Domain | Sparse simultaneous 5-feature alignment |

## 2. Independent Dataset Acquired (`usgs_env_eval.json`)

- **Station:** USGS `381142122015801` — *FIRST MALLARD BRANCH NR FAIRFIELD CA* (`lat=38.19489444`, `lng=-122.0328139`, Suisun Marsh / San Francisco Estuary — **independent from T05/T06 NOAA NERRS stations `apaebwq`, `elksmwq`, `pdbbywq`**).
- **Source URL:** `https://waterservices.usgs.gov/nwis/iv/?format=json&sites=381142122015801&parameterCd=00010,00400,00480,90860,00300,63680&period=P7D`
- **SHA-256 (raw JSON):** `949113a5f807c46d35c0e6fec4d55aae9c2fe5101bbf8cf2d1de27950dc285c9`
- **Sample:** `652` complete QC-filtered 5-feature timestamps over 7 days; `100` evenly spaced rows evaluated (`0` missing features, `100/100` `APPLICABLE`).

## 3. Unchanged Model Evaluation (`coastal_anomaly_model.pkl` `1.0.0-coastal`)

- **Descriptive Predictions:** `100 / 100` (`100%`) flagged as `isAnomaly = true` (`0` normal).
- **Threshold-Event Agreement (`DO < 2.0 mg/L` or `Turbidity > 50 FNU` or `pH < 6.5` or `> 9.0`):**
  - Positive threshold events: `10` (`0` hypoxia `< 2.0 mg/L`, `10` turbidity/pH threshold exceedances).
  - Negative (within-threshold) observations: `90`.
  - Confusion matrix (`TP / FP / FN / TN`): **`10 / 90 / 0 / 0`** (`Recall = 1.000`, `Precision = 0.100`, `F1 = 0.1818`, `FPR = 1.000` vs threshold events).
- **Scientific Finding:** Even after T06 coastal domain adaptation on 3 NOAA NERRS stations, an unseen California estuarine marsh (`381142122015801`) experiences severe cross-station covariate shift (`100%` anomaly rate).

## 4. Bounded `OneClassSVM` Review

- T06 validation F1 (`OneClassSVM` `0.8791` vs `IsolationForest` `0.7467`) was measured on synthetic anomalies over the 3 NOAA NERRS stations.
- No independent labelled general pollution dataset is available; `IsolationForest` (`1.0.0-coastal` / `1.0.0`) is retained and `OneClassSVM` remains a research challenger without retraining or hyperparameter search.

## 5. Closure Determination

**`FPC-016` remains `OPEN` (`SCIENTIFIC_EVIDENCE_DEPENDENT`)**: neither independent general pollution ground-truth labels nor multi-estuary cross-station calibration exist.
