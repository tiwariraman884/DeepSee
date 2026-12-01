# DeepSea Guardian — ML Architecture & Registry Reference

## 1. Runtime Topology
- **Primary Backend Runtime (`backend/`):** Node.js 22 / Express 5 invokes resident Python NDJSON workers (`mlWorker.ts`, `speciesWorker.ts`) or optional HTTP microservice (`ML_SERVICE_URL`, FastAPI `ml/main.py`).
- **Docker Container Runtime:** `node:22-bookworm` + Python `3.11.2`, `scikit-learn 1.9.1`, `numpy 2.4.6`, `pandas 3.1.1`, `joblib 1.5.3`. Note `torch` is not installed in `ml/requirements.txt`, so Docker species classification falls back to `species_classifier.pkl` (`RandomForestClassifier`).
- **Host Windows Note (`FPC-014`):** Windows Application Control blocks `_datasets_pair` / `anomaly_model.pkl` on host Python 3.14; host tests target `ML_SERVICE_URL` backed by Linux Docker.

## 2. Versioned Model Registry (`ml/model_registry.json`)
Verified at runtime by `backend/src/lib/mlRegistry.ts` (`loadAndVerifyModelRegistry`) and exposed via `GET /api/system/ml-registry` (authenticated):

| Model ID | Artifact | Size (bytes) | SHA-256 | Notes |
|---|---|---|---|---|
| `isolation-forest-anomaly` | `ml/anomaly_model.pkl` | `1,612,361` | `3e92f06b1069564e40ba978d6555ecd25e9f619e77eee33d97fb02d6b5b03941` | `IsolationForest(n_estimators=150, contamination=0.05)`, 5 features (`temperature, ph, salinity, oxygen, turbidity`), pickled `sklearn 1.9.0` |
| `species-classifier-mobilenet` | `ml/species_classifier.pt` | `6,299,541` | `abe6d59ce2fd68947a60f9c030a0ac28bb9bae776dce0976da6a4d103617aa9f` | MobileNetV3-Small, 23 classes (`species_label_map.json` -> 18 app species); requires `torch` |
| `species-classifier-rf-fallback` | `ml/species_classifier.pkl` | `29,151,025` | `656ead2c14bf35004b364c01091fb510c6c4c566ff44ba1fcc6f7e81ade1aa81` | `RandomForestClassifier`, 23 classes; active in Docker when `torch` is absent |
| `severity-projection-ridge` | `ml/forecast_spread.py` | — | — | In-memory Ridge (degree=2, `seed=42`, `500` synthetic samples); **Illustrative Severity Projection** only |

## 3. Dataset Provenance
- **Synthetic Training Set:** `ml/ocean_sensor_data.csv` (`305,097` bytes, `sha256=af7d42bb4cfe46f9df1169d7c88a5c6c9221790d830a29a9f107abc63f4d055e`, `5,000` synthetic rows).
- **Observed Argo Sample:** `data/scientific/argo_sample_2025_01_01.csv` (`40` data rows + `1` units row at `-51.35217, 151.56237`).
