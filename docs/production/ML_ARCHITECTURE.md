# DeepSea Guardian — ML Architecture & Registry Reference

## 1. Runtime Topology
- **Primary Backend Runtime (***REMOVED***backend/***REMOVED***):** Node.js 22 / Express 5 invokes resident Python NDJSON workers (***REMOVED***mlWorker.ts***REMOVED***, ***REMOVED***speciesWorker.ts***REMOVED***) or optional HTTP microservice (***REMOVED***ML_SERVICE_URL***REMOVED***, FastAPI ***REMOVED***ml/main.py***REMOVED***).
- **Docker Container Runtime:** ***REMOVED***node:22-bookworm***REMOVED*** ***REMOVED*** Python ***REMOVED***3.11.2***REMOVED***, ***REMOVED***scikit-learn 1.9.1***REMOVED***, ***REMOVED***numpy 2.4.6***REMOVED***, ***REMOVED***pandas 3.1.1***REMOVED***, ***REMOVED***joblib 1.5.3***REMOVED***. Note ***REMOVED***torch***REMOVED*** is not installed in ***REMOVED***ml/requirements.txt***REMOVED***, so Docker species classification falls back to ***REMOVED***species_classifier.pkl***REMOVED*** (***REMOVED***RandomForestClassifier***REMOVED***).
- **Host Windows Note (***REMOVED***FPC-014***REMOVED***):** Windows Application Control blocks ***REMOVED***_datasets_pair***REMOVED*** / ***REMOVED***anomaly_model.pkl***REMOVED*** on host Python 3.14; host tests target ***REMOVED***ML_SERVICE_URL***REMOVED*** backed by Linux Docker.

## 2. Versioned Model Registry (***REMOVED***ml/model_registry.json***REMOVED***)
Verified at runtime by ***REMOVED***backend/src/lib/mlRegistry.ts***REMOVED*** (***REMOVED***loadAndVerifyModelRegistry***REMOVED***) and exposed via ***REMOVED***GET /api/system/ml-registry***REMOVED*** (authenticated):

| Model ID | Artifact | Size (bytes) | SHA-256 | Notes |
|---|---|---|---|---|
| ***REMOVED***isolation-forest-anomaly***REMOVED*** | ***REMOVED***ml/anomaly_model.pkl***REMOVED*** | ***REMOVED***1,612,361***REMOVED*** | ***REMOVED***3e92f06b1069564e40ba978d6555ecd25e9f619e77eee33d97fb02d6b5b03941***REMOVED*** | ***REMOVED***IsolationForest(n_estimators=150, contamination=0.05)***REMOVED***, 5 features (***REMOVED***temperature, ph, salinity, oxygen, turbidity***REMOVED***), pickled ***REMOVED***sklearn 1.9.0***REMOVED*** |
| ***REMOVED***species-classifier-mobilenet***REMOVED*** | ***REMOVED***ml/species_classifier.pt***REMOVED*** | ***REMOVED***6,299,541***REMOVED*** | ***REMOVED***abe6d59ce2fd68947a60f9c030a0ac28bb9bae776dce0976da6a4d103617aa9f***REMOVED*** | MobileNetV3-Small, 23 classes (***REMOVED***species_label_map.json***REMOVED*** -> 18 app species); requires ***REMOVED***torch***REMOVED*** |
| ***REMOVED***species-classifier-rf-fallback***REMOVED*** | ***REMOVED***ml/species_classifier.pkl***REMOVED*** | ***REMOVED***29,151,025***REMOVED*** | ***REMOVED***656ead2c14bf35004b364c01091fb510c6c4c566ff44ba1fcc6f7e81ade1aa81***REMOVED*** | ***REMOVED***RandomForestClassifier***REMOVED***, 23 classes; active in Docker when ***REMOVED***torch***REMOVED*** is absent |
| ***REMOVED***severity-projection-ridge***REMOVED*** | ***REMOVED***ml/forecast_spread.py***REMOVED*** | — | — | In-memory Ridge (degree=2, ***REMOVED***seed=42***REMOVED***, ***REMOVED***500***REMOVED*** synthetic samples); **Illustrative Severity Projection** only |

## 3. Dataset Provenance
- **Synthetic Training Set:** ***REMOVED***ml/ocean_sensor_data.csv***REMOVED*** (***REMOVED***305,097***REMOVED*** bytes, ***REMOVED***sha256=af7d42bb4cfe46f9df1169d7c88a5c6c9221790d830a29a9f107abc63f4d055e***REMOVED***, ***REMOVED***5,000***REMOVED*** synthetic rows).
- **Observed Argo Sample:** ***REMOVED***data/scientific/argo_sample_2025_01_01.csv***REMOVED*** (***REMOVED***40***REMOVED*** data rows ***REMOVED*** ***REMOVED***1***REMOVED*** units row at ***REMOVED***-51.35217, 151.56237***REMOVED***).
