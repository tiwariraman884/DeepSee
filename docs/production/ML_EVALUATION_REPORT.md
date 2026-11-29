# DeepSea Guardian — ML Evaluation & Scientific Conversion Report

## 1. Anomaly Detection (***REMOVED***IsolationForest***REMOVED***)
Executed ***REMOVED***ml/evaluate_anomaly.py***REMOVED*** inside Linux Docker (***REMOVED***python3***REMOVED***, ***REMOVED***sklearn 1.9.1***REMOVED***, ***REMOVED***2000***REMOVED*** normal synthetic rows from ***REMOVED***ocean_sensor_data.csv***REMOVED*** ***REMOVED*** ***REMOVED***500***REMOVED*** synthetic anomalies, ***REMOVED***seed=42***REMOVED***):
- **Precision:** ***REMOVED***0.811***REMOVED*** | **Recall:** ***REMOVED***0.702***REMOVED*** | **F1:** ***REMOVED***0.752***REMOVED***
- **FPR:** ***REMOVED***0.041***REMOVED*** | **FNR:** ***REMOVED***0.298***REMOVED***
- **Confusion Counts:** ***REMOVED***TN=1918***REMOVED***, ***REMOVED***FP=82***REMOVED***, ***REMOVED***FN=149***REMOVED***, ***REMOVED***TP=351***REMOVED***
- **Inference Latency (***REMOVED***batch=1***REMOVED***, 100 iterations):** ***REMOVED***p50=18.829 ms***REMOVED***, ***REMOVED***p95=25.342 ms***REMOVED***, ***REMOVED***mean=19.891 ms***REMOVED*** (via ***REMOVED***POST /predict***REMOVED*** HTTP: ***REMOVED***32.302 ms***REMOVED*** including transport).
- **Config Discrepancy Recorded (***REMOVED***S06-01***REMOVED***):** ***REMOVED***train_anomaly_detector.py***REMOVED*** specifies ***REMOVED***n_estimators=100***REMOVED***, whereas the checked-in ***REMOVED***anomaly_model.pkl***REMOVED*** contains ***REMOVED***n_estimators=150***REMOVED*** pickled under ***REMOVED***sklearn 1.9.0***REMOVED*** (***REMOVED***InconsistentVersionWarning***REMOVED*** on ***REMOVED***1.9.1***REMOVED***). No scaler is attached (***REMOVED***scaler: absent***REMOVED***).

## 2. Argo Scientific Dataset Suitability (***REMOVED***S06-03***REMOVED***)
Inspection of ***REMOVED***data/scientific/argo_sample_2025_01_01.csv***REMOVED*** (***REMOVED***40***REMOVED*** data rows):
- ***REMOVED***pres***REMOVED***: ***REMOVED***40/40***REMOVED*** non-null (***REMOVED***1.04***REMOVED*** to ***REMOVED***68.04***REMOVED*** dbar)
- ***REMOVED***temp***REMOVED***: ***REMOVED***40/40***REMOVED*** non-null (***REMOVED***8.62***REMOVED*** to ***REMOVED***9.141***REMOVED*** °C)
- ***REMOVED***psal***REMOVED***: ***REMOVED***0/40***REMOVED*** non-null (all ***REMOVED***null***REMOVED***)
- ***REMOVED***doxy***REMOVED***: ***REMOVED***0/40***REMOVED*** non-null (all ***REMOVED***null***REMOVED***)
- ***REMOVED***ph***REMOVED***, ***REMOVED***turbidity***REMOVED***: absent from schema

**Conclusion:** Argo sample observations provide only ***REMOVED***temperature***REMOVED*** (and ***REMOVED***pres***REMOVED***, which is not an IsolationForest input) and lack ***REMOVED***ph***REMOVED***, ***REMOVED***salinity***REMOVED***, ***REMOVED***oxygen***REMOVED***, and ***REMOVED***turbidity***REMOVED***. They are **ineligible** for 5-feature ***REMOVED***IsolationForest***REMOVED*** inference without fabricating 4 of 5 features. Real-world anomaly validation remains deferred (***REMOVED***FPC-016***REMOVED***).

## 3. Species Classification (***REMOVED***S06-04***REMOVED***)
- ***REMOVED***ml/species_classifier_metrics.json***REMOVED***: MobileNetV3-Small on ***REMOVED***vencerlanz09/sea-animals-image-dataste***REMOVED*** (***REMOVED***7,360***REMOVED*** train / ***REMOVED***1,840***REMOVED*** val, 23 classes) reports ***REMOVED***validationAccuracy=0.7255***REMOVED***, ***REMOVED***macroF1=0.7235***REMOVED***, ***REMOVED***weightedF1=0.7235***REMOVED***.
- Live Docker HTTP checks (***REMOVED***http://127.0.0.1:8001***REMOVED***):
  - ***REMOVED***GET /health***REMOVED*** -> ***REMOVED***{"status":"ok","anomalyModel":true,"speciesModel":true,"loaded":{"anomaly":true,"species":false}}***REMOVED*** (***REMOVED***torch***REMOVED*** absent; uses ***REMOVED***species_classifier.pkl***REMOVED*** RF fallback).
  - ***REMOVED***POST /classify***REMOVED*** with a 16x16 synthetic BMP -> ***REMOVED***{"status":"success","species":"Shrimp","confidence":0.34519075821922124}***REMOVED*** (no out-of-distribution/unknown-class rejection).
  - ***REMOVED***POST /classify***REMOVED*** with invalid base64 -> ***REMOVED***500 Internal Server Error***REMOVED*** (known serving limitation; should return ***REMOVED***400***REMOVED***/***REMOVED***422***REMOVED***).

## 4. Scientific Conversions & Forecast Limitations (***REMOVED***S06-05***REMOVED***)
- ***REMOVED***convertDepth(value, unit, latDeg?)***REMOVED*** in ***REMOVED***backend/src/lib/dataQuality/validator.ts***REMOVED*** applies UNESCO latitude-dependent gravity (***REMOVED***~99.36 m***REMOVED*** at ***REMOVED***100 dbar, 60°***REMOVED***) and attaches an explicit limitation string when ***REMOVED***latitude***REMOVED*** is unavailable.
- ***REMOVED***convertOxygen(value, unit, { temperatureC, salinityPsu })***REMOVED*** computes ***REMOVED***estimateSeawaterDensityKgPerL(T, S)***REMOVED*** (***REMOVED***~1.027 kg/L***REMOVED*** at ***REMOVED***10°C, 35 PSU***REMOVED***) and attaches an explicit limitation string when ***REMOVED***T/S***REMOVED*** are missing (***REMOVED***1.025 kg/L***REMOVED*** fallback).
- ***REMOVED***ml/forecast_spread.py***REMOVED*** trains an in-memory degree-2 Ridge model on ***REMOVED***500***REMOVED*** synthetic samples (***REMOVED***seed=42***REMOVED***) and is strictly an **Illustrative Severity Projection**, not a validated hydrodynamic oil/chemical dispersion forecast.

## 5. FPC Primary MobileNetV3-Small & Unknown-Input Evaluation (***REMOVED***FPC-028***REMOVED*** & ***REMOVED***FPC-029***REMOVED***)
- **Primary Docker Runtime (***REMOVED***deepsea-fpc-backend:v2***REMOVED***, ***REMOVED***torch-2.15.0***REMOVED***cpu***REMOVED***, ***REMOVED***torchvision-0.29.2***REMOVED***cpu***REMOVED***):**
  - ***REMOVED***classify_species_server***REMOVED*** loads ***REMOVED***species_classifier.pt***REMOVED*** (***REMOVED***mobilenet_v3_small***REMOVED***, ***REMOVED***23***REMOVED*** marine classes) at ***REMOVED***325.0 MB***REMOVED*** RSS (within ***REMOVED***1536m***REMOVED*** container limit).
  - Malformed-input handling in ***REMOVED***ml/app.py***REMOVED***: invalid base64 → ***REMOVED***400***REMOVED***, corrupt image bytes → ***REMOVED***400***REMOVED***.
  - End-to-end simulated mission in hardened Nginx staging (***REMOVED***insp-1795972417274-q4hqa***REMOVED***) recorded ***REMOVED***MobileNetV3-Small***REMOVED*** in the persisted incident report (***REMOVED***REPORT_HAS_MOBILENET: true***REMOVED***).
- **Known Marine Samples (***REMOVED***33***REMOVED*** exported Kaggle images in ***REMOVED***frontend/public/species/samples/*.webp***REMOVED*** — NOT an independent held-out test set):**
  - ***REMOVED***MobileNetV3-Small***REMOVED***: ***REMOVED***26/33***REMOVED*** (***REMOVED***78.8%***REMOVED***) top-1 match, ***REMOVED***conf_min=0.2101***REMOVED***, ***REMOVED***conf_mean=0.7339***REMOVED***, ***REMOVED***conf_max=1.0000***REMOVED***, ***REMOVED***p50=23.66 ms***REMOVED***, ***REMOVED***p95=31.41 ms***REMOVED***.
  - ***REMOVED***RandomForestClassifier***REMOVED*** fallback (***REMOVED***species_classifier.pkl***REMOVED***, tested separately): ***REMOVED***17/33***REMOVED*** (***REMOVED***51.5%***REMOVED***) match, ***REMOVED***conf_min=0.0889***REMOVED***, ***REMOVED***conf_mean=0.1872***REMOVED***, ***REMOVED***conf_max=0.4790***REMOVED***, ***REMOVED***p50=69.67 ms***REMOVED***.
- **Synthetic OOD / Non-Marine / Low-Quality Inputs (***REMOVED***FPC-029***REMOVED***):**
  - ***REMOVED***solid_black***REMOVED*** → ***REMOVED***Sea Urchins***REMOVED*** (***REMOVED***0.3464***REMOVED***), ***REMOVED***solid_blue***REMOVED*** → ***REMOVED***Sea Urchins***REMOVED*** (***REMOVED***0.1783***REMOVED***), ***REMOVED***random_noise***REMOVED*** → ***REMOVED***Jelly Fish***REMOVED*** (***REMOVED***0.2946***REMOVED***), ***REMOVED***checkerboard***REMOVED*** → ***REMOVED***Seahorse***REMOVED*** (***REMOVED***0.1735***REMOVED***), ***REMOVED***low_res_blur_coral***REMOVED*** → ***REMOVED***Whale***REMOVED*** (***REMOVED***0.1881***REMOVED***).
  - **Scientific Limitation Retained:** Closed-set softmax forces every OOD/non-marine/low-quality input into one of the 23 marine classes (***REMOVED***0.17–0.35***REMOVED*** confidence, overlapping low-end in-distribution ***REMOVED***0.2101***REMOVED***). Adequate independent held-out OOD datasets are not present in the repository; ***REMOVED***FPC-029***REMOVED*** remains ***REMOVED***OPEN***REMOVED*** (***REMOVED***SCIENTIFIC_EVIDENCE_DEPENDENT***REMOVED***).
