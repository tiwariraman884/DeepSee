# DeepSea Guardian — Anomaly Model Comparison (`T06`)

All candidates trained strictly on `t06_train_candidates.csv` (`3,835` NOAA NERRS rows) and tuned/compared on `t06_val_candidates.csv` (`2,400` observed + `600` val-derived synthetic coastal anomalies, `seed=101`).

## 1. Validation Comparison (`train` -> `val`, `3,000` rows)
| Model Family | Key Config / Threshold | Train (ms) | Precision | Recall | F1 | F2 | FPR | FNR |
|---|---|---|---|---|---|---|---|---|
| **IsolationForest (`StandardScaler`)** | `n_est=100, max_samp=512, max_feat=0.8, th=-0.666513` | `125.23` | `0.7814` | `0.7150` | `0.7467` | `0.7274` | `0.0500` | `0.2850` |
| **RobustZScore (`RobustScaler`)** | `max(|z|) > 6.25` | `12.97` | `0.8151` | `0.5217` | `0.6362` | `0.5621` | `0.0296` | `0.4783` |
| **LocalOutlierFactor (`novelty=True`)** | `n_neighbors=20, th=-6.9541` | `117.55` | `0.8105` | `0.5133` | `0.6286` | `0.5540` | `0.0300` | `0.4867` |
| **OneClassSVM (`rbf`)** | `nu=0.03, th=2.0879` | `164.10` | `0.8798` | `0.8783` | `0.8791` | `0.8786` | `0.0300` | `0.1217` |

*Selection Rationale:* `IsolationForest` (`1.0.0-coastal`) was selected as the promoted primary coastal candidate per architecture policy (consistent tree-based anomaly family, `125 ms` fit, `2.17 MB` artifact, `p50=27.4 ms` / `p95=56.8 ms` inference), while `OneClassSVM` is recorded as a strong comparative baseline for future evaluation.

## 2. Frozen Test Set Before-and-After (`1,248` unlabelled NOAA + `400` test-derived synthetic anomalies, `seed=202`)
| Model | Precision | Recall | F1 | F2 | FPR | FNR | Confusion (`TP / TN / FP / FN`) |
|---|---|---|---|---|---|---|---|
| **Original `ml/anomaly_model.pkl` (`deep_ocean`)** | `0.2427` | `1.0000` | `0.3906` | `0.6158` | `1.0000` | `0.0000` | `400 / 0 / 1248 / 0` |
| **Promoted `ml/coastal_anomaly_model.pkl` (`1.0.0-coastal`)** | **`0.9767`** | `0.6300` | **`0.7660`** | **`0.6781`** | **`0.0048`** | `0.3700` | `252 / 1242 / 6 / 148` |

## 3. T05 Coastal Synthetic Benchmark (`800` rows, `seed=42`)
- **Original `anomaly_model.pkl`:** `Precision=0.2500`, `Recall=1.0000`, `F1=0.4000`, `FPR=1.0000` (`TP=200, TN=0, FP=600, FN=0`).
- **Coastal Candidate `coastal_anomaly_model.pkl`:** `Precision=0.9221`, `Recall=0.7100`, **`F1=0.8023`**, **`FPR=0.0200`** (`TP=142, TN=588, FP=12, FN=58`).
