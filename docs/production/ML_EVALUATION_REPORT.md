# DeepSea Guardian — ML Evaluation & Scientific Conversion Report

## 1. Anomaly Detection (`IsolationForest`)
Executed `ml/evaluate_anomaly.py` inside Linux Docker (`python3`, `sklearn 1.9.1`, `2000` normal synthetic rows from `ocean_sensor_data.csv` + `500` synthetic anomalies, `seed=42`):
- **Precision:** `0.811` | **Recall:** `0.702` | **F1:** `0.752`
- **FPR:** `0.041` | **FNR:** `0.298`
- **Confusion Counts:** `TN=1918`, `FP=82`, `FN=149`, `TP=351`
- **Inference Latency (`batch=1`, 100 iterations):** `p50=18.829 ms`, `p95=25.342 ms`, `mean=19.891 ms` (via `POST /predict` HTTP: `32.302 ms` including transport).
- **Config Discrepancy Recorded (`S06-01`):** `train_anomaly_detector.py` specifies `n_estimators=100`, whereas the checked-in `anomaly_model.pkl` contains `n_estimators=150` pickled under `sklearn 1.9.0` (`InconsistentVersionWarning` on `1.9.1`). No scaler is attached (`scaler: absent`).

## 2. Argo Scientific Dataset Suitability (`S06-03`)
Inspection of `data/scientific/argo_sample_2025_01_01.csv` (`40` data rows):
- `pres`: `40/40` non-null (`1.04` to `68.04` dbar)
- `temp`: `40/40` non-null (`8.62` to `9.141` °C)
- `psal`: `0/40` non-null (all `null`)
- `doxy`: `0/40` non-null (all `null`)
- `ph`, `turbidity`: absent from schema

**Conclusion:** Argo sample observations provide only `temperature` (and `pres`, which is not an IsolationForest input) and lack `ph`, `salinity`, `oxygen`, and `turbidity`. They are **ineligible** for 5-feature `IsolationForest` inference without fabricating 4 of 5 features. Real-world anomaly validation remains deferred (`FPC-016`).

## 3. Species Classification (`S06-04`)
- `ml/species_classifier_metrics.json`: MobileNetV3-Small on `vencerlanz09/sea-animals-image-dataste` (`7,360` train / `1,840` val, 23 classes) reports `validationAccuracy=0.7255`, `macroF1=0.7235`, `weightedF1=0.7235`.
- Live Docker HTTP checks (`http://127.0.0.1:8001`):
  - `GET /health` -> `{"status":"ok","anomalyModel":true,"speciesModel":true,"loaded":{"anomaly":true,"species":false}}` (`torch` absent; uses `species_classifier.pkl` RF fallback).
  - `POST /classify` with a 16x16 synthetic BMP -> `{"status":"success","species":"Shrimp","confidence":0.34519075821922124}` (no out-of-distribution/unknown-class rejection).
  - `POST /classify` with invalid base64 -> `500 Internal Server Error` (known serving limitation; should return `400`/`422`).

## 4. Scientific Conversions & Forecast Limitations (`S06-05`)
- `convertDepth(value, unit, latDeg?)` in `backend/src/lib/dataQuality/validator.ts` applies UNESCO latitude-dependent gravity (`~99.36 m` at `100 dbar, 60°`) and attaches an explicit limitation string when `latitude` is unavailable.
- `convertOxygen(value, unit, { temperatureC, salinityPsu })` computes `estimateSeawaterDensityKgPerL(T, S)` (`~1.027 kg/L` at `10°C, 35 PSU`) and attaches an explicit limitation string when `T/S` are missing (`1.025 kg/L` fallback).
- `ml/forecast_spread.py` trains an in-memory degree-2 Ridge model on `500` synthetic samples (`seed=42`) and is strictly an **Illustrative Severity Projection**, not a validated hydrodynamic oil/chemical dispersion forecast.

## 5. FPC Primary MobileNetV3-Small & Unknown-Input Evaluation (`FPC-028` & `FPC-029`)
- **Primary Docker Runtime (`deepsea-fpc-backend:v2`, `torch-2.15.0+cpu`, `torchvision-0.29.2+cpu`):**
  - `classify_species_server` loads `species_classifier.pt` (`mobilenet_v3_small`, `23` marine classes) at `325.0 MB` RSS (within `1536m` container limit).
  - Malformed-input handling in `ml/app.py`: invalid base64 → `400`, corrupt image bytes → `400`.
  - End-to-end simulated mission in hardened Nginx staging (`insp-1795972417274-q4hqa`) recorded `MobileNetV3-Small` in the persisted incident report (`REPORT_HAS_MOBILENET: true`).
- **Known Marine Samples (`33` exported Kaggle images in `frontend/public/species/samples/*.webp` — NOT an independent held-out test set):**
  - `MobileNetV3-Small`: `26/33` (`78.8%`) top-1 match, `conf_min=0.2101`, `conf_mean=0.7339`, `conf_max=1.0000`, `p50=23.66 ms`, `p95=31.41 ms`.
  - `RandomForestClassifier` fallback (`species_classifier.pkl`, tested separately): `17/33` (`51.5%`) match, `conf_min=0.0889`, `conf_mean=0.1872`, `conf_max=0.4790`, `p50=69.67 ms`.
- **Synthetic OOD / Non-Marine / Low-Quality Inputs (`FPC-029`):**
  - `solid_black` → `Sea Urchins` (`0.3464`), `solid_blue` → `Sea Urchins` (`0.1783`), `random_noise` → `Jelly Fish` (`0.2946`), `checkerboard` → `Seahorse` (`0.1735`), `low_res_blur_coral` → `Whale` (`0.1881`).
  - **Scientific Limitation Retained:** Closed-set softmax forces every OOD/non-marine/low-quality input into one of the 23 marine classes (`0.17–0.35` confidence, overlapping low-end in-distribution `0.2101`). Adequate independent held-out OOD datasets are not present in the repository; `FPC-029` remains `OPEN` (`SCIENTIFIC_EVIDENCE_DEPENDENT`).

## 6. T05 Unchanged Isolation Forest Evaluation on NOAA NERRS Observed Data (`FPC-016`)
Evaluated unchanged `ml/anomaly_model.pkl` (`IsolationForest`, `n_estimators=150`, `offset_=-0.578283`, no retraining) on all `7,483` simultaneous 5-feature ML-eligible NOAA NERRS SWMP observations (`2025-10-01`..`2025-10-30`, unlabelled):
- **Overall Result:** `7,483 / 7,483` (`100.0%`) flagged anomalous (`pred == -1`), batch inference `154.963 ms`, single-row latency `p50=19.814 ms`, `p95=29.880 ms`, `mean=21.444 ms`.
- **Station Breakdown:**
  - `apaebwq` (`2,878` rows): `100%` flagged, score `[min=-0.7883, med=-0.7176, max=-0.6851]`, out-of-training-range: `temp=2878`, `sal=2878`, `oxygen=1948`, `turbidity=101`, `ph=7`.
  - `elksmwq` (`1,728` rows): `100%` flagged, score `[min=-0.7591, med=-0.7145, max=-0.6698]`, out-of-training-range: `temp=1728`, `sal=422`, `oxygen=1300`, `ph=533`, `turbidity=318`.
  - `pdbbywq` (`2,877` rows): `100%` flagged, score `[min=-0.7588, med=-0.6991, max=-0.6525]`, out-of-training-range: `temp=0`, `sal=2877`, `oxygen=2834`, `turbidity=37`, `ph=0`.
- **Scientific Interpretation:** Precision/recall/F1 are intentionally NOT computed on unlabelled observed rows. The `100%` anomaly flag rate reflects **domain shift** from the synthetic deep-ocean training bounds (`temp 2.0–14.99°C`, `sal 34.0–35.0 PSU`, `oxygen 1.01–6.0 mg/L`) to coastal estuaries (`FPC-016` remains `OPEN` / `SCIENTIFIC_EVIDENCE_DEPENDENT`; T06 dataset splits prepared in `t06_manifest.json`).

## 7. T06 Coastal Candidate, Domain Applicability & Species Uncertainty
- **Quantified Domain Shift (`ocean_sensor_data.csv` vs NOAA NERRS `7,483` rows):** `temperature` `KS=0.9747, PSI=12.4296`; `turbidity` `KS=0.9690, PSI=12.3306`; `oxygen` `KS=0.8205, PSI=3.0245`; `salinity` `KS=0.8044, PSI=3.7195`; `ph` `KS=0.4053, PSI=7.4950`.
- **Promoted Coastal Candidate (`ml/coastal_anomaly_model.pkl`, `1.0.0-coastal`):** `StandardScaler + IsolationForest(n_estimators=100, max_samples=512, max_features=0.8, contamination=0.01, threshold=-0.666513)` trained strictly on `t06_train_candidates.csv` (`3,835` rows) and calibrated on `t06_val_candidates.csv` (`2,400` + `600` synthetic, `F1=0.7467, F2=0.7274, FPR=0.0500`).
- **Frozen Test Set Before/After (`1,248` unlabelled NOAA + `400` synthetic, `seed=202`):** Original `anomaly_model.pkl` `F1=0.3906, FPR=1.0000` -> Coastal candidate **`Precision=0.9767, Recall=0.6300, F1=0.7660, FPR=0.0048`** (`6/1,248` unlabelled test rows flagged, all on `elksmwq`).
- **T05 Coastal Synthetic Benchmark (`800` rows):** Original `F1=0.4000, FPR=1.0000` -> Coastal candidate **`F1=0.8023, FPR=0.0200`**.
- **Domain & Species Safeguards:** `predict_server.py` enforces `MODEL_NOT_APPLICABLE` outside supported domains; `classify_species_server.py` surfaces `IDENTIFIED`, `UNCERTAIN`, `UNSUPPORTED_INPUT`, and `INVALID_INPUT` (`SPECIES_UNCERTAINTY_REPORT.md`).
