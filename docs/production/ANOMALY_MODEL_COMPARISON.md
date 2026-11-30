# DeepSea Guardian — Anomaly Model Comparison (***REMOVED***T06***REMOVED***)

All candidates trained strictly on ***REMOVED***t06_train_candidates.csv***REMOVED*** (***REMOVED***3,835***REMOVED*** NOAA NERRS rows) and tuned/compared on ***REMOVED***t06_val_candidates.csv***REMOVED*** (***REMOVED***2,400***REMOVED*** observed ***REMOVED*** ***REMOVED***600***REMOVED*** val-derived synthetic coastal anomalies, ***REMOVED***seed=101***REMOVED***).

## 1. Validation Comparison (***REMOVED***train***REMOVED*** -> ***REMOVED***val***REMOVED***, ***REMOVED***3,000***REMOVED*** rows)
| Model Family | Key Config / Threshold | Train (ms) | Precision | Recall | F1 | F2 | FPR | FNR |
|---|---|---|---|---|---|---|---|---|
| **IsolationForest (***REMOVED***StandardScaler***REMOVED***)** | ***REMOVED***n_est=100, max_samp=512, max_feat=0.8, th=-0.666513***REMOVED*** | ***REMOVED***125.23***REMOVED*** | ***REMOVED***0.7814***REMOVED*** | ***REMOVED***0.7150***REMOVED*** | ***REMOVED***0.7467***REMOVED*** | ***REMOVED***0.7274***REMOVED*** | ***REMOVED***0.0500***REMOVED*** | ***REMOVED***0.2850***REMOVED*** |
| **RobustZScore (***REMOVED***RobustScaler***REMOVED***)** | ***REMOVED***max(|z|) > 6.25***REMOVED*** | ***REMOVED***12.97***REMOVED*** | ***REMOVED***0.8151***REMOVED*** | ***REMOVED***0.5217***REMOVED*** | ***REMOVED***0.6362***REMOVED*** | ***REMOVED***0.5621***REMOVED*** | ***REMOVED***0.0296***REMOVED*** | ***REMOVED***0.4783***REMOVED*** |
| **LocalOutlierFactor (***REMOVED***novelty=True***REMOVED***)** | ***REMOVED***n_neighbors=20, th=-6.9541***REMOVED*** | ***REMOVED***117.55***REMOVED*** | ***REMOVED***0.8105***REMOVED*** | ***REMOVED***0.5133***REMOVED*** | ***REMOVED***0.6286***REMOVED*** | ***REMOVED***0.5540***REMOVED*** | ***REMOVED***0.0300***REMOVED*** | ***REMOVED***0.4867***REMOVED*** |
| **OneClassSVM (***REMOVED***rbf***REMOVED***)** | ***REMOVED***nu=0.03, th=2.0879***REMOVED*** | ***REMOVED***164.10***REMOVED*** | ***REMOVED***0.8798***REMOVED*** | ***REMOVED***0.8783***REMOVED*** | ***REMOVED***0.8791***REMOVED*** | ***REMOVED***0.8786***REMOVED*** | ***REMOVED***0.0300***REMOVED*** | ***REMOVED***0.1217***REMOVED*** |

*Selection Rationale:* ***REMOVED***IsolationForest***REMOVED*** (***REMOVED***1.0.0-coastal***REMOVED***) was selected as the promoted primary coastal candidate per architecture policy (consistent tree-based anomaly family, ***REMOVED***125 ms***REMOVED*** fit, ***REMOVED***2.17 MB***REMOVED*** artifact, ***REMOVED***p50=27.4 ms***REMOVED*** / ***REMOVED***p95=56.8 ms***REMOVED*** inference), while ***REMOVED***OneClassSVM***REMOVED*** is recorded as a strong comparative baseline for future evaluation.

## 2. Frozen Test Set Before-and-After (***REMOVED***1,248***REMOVED*** unlabelled NOAA ***REMOVED*** ***REMOVED***400***REMOVED*** test-derived synthetic anomalies, ***REMOVED***seed=202***REMOVED***)
| Model | Precision | Recall | F1 | F2 | FPR | FNR | Confusion (***REMOVED***TP / TN / FP / FN***REMOVED***) |
|---|---|---|---|---|---|---|---|
| **Original ***REMOVED***ml/anomaly_model.pkl***REMOVED*** (***REMOVED***deep_ocean***REMOVED***)** | ***REMOVED***0.2427***REMOVED*** | ***REMOVED***1.0000***REMOVED*** | ***REMOVED***0.3906***REMOVED*** | ***REMOVED***0.6158***REMOVED*** | ***REMOVED***1.0000***REMOVED*** | ***REMOVED***0.0000***REMOVED*** | ***REMOVED***400 / 0 / 1248 / 0***REMOVED*** |
| **Promoted ***REMOVED***ml/coastal_anomaly_model.pkl***REMOVED*** (***REMOVED***1.0.0-coastal***REMOVED***)** | *****REMOVED***0.9767***REMOVED***** | ***REMOVED***0.6300***REMOVED*** | *****REMOVED***0.7660***REMOVED***** | *****REMOVED***0.6781***REMOVED***** | *****REMOVED***0.0048***REMOVED***** | ***REMOVED***0.3700***REMOVED*** | ***REMOVED***252 / 1242 / 6 / 148***REMOVED*** |

## 3. T05 Coastal Synthetic Benchmark (***REMOVED***800***REMOVED*** rows, ***REMOVED***seed=42***REMOVED***)
- **Original ***REMOVED***anomaly_model.pkl***REMOVED***:** ***REMOVED***Precision=0.2500***REMOVED***, ***REMOVED***Recall=1.0000***REMOVED***, ***REMOVED***F1=0.4000***REMOVED***, ***REMOVED***FPR=1.0000***REMOVED*** (***REMOVED***TP=200, TN=0, FP=600, FN=0***REMOVED***).
- **Coastal Candidate ***REMOVED***coastal_anomaly_model.pkl***REMOVED***:** ***REMOVED***Precision=0.9221***REMOVED***, ***REMOVED***Recall=0.7100***REMOVED***, *****REMOVED***F1=0.8023***REMOVED*****, *****REMOVED***FPR=0.0200***REMOVED***** (***REMOVED***TP=142, TN=588, FP=12, FN=58***REMOVED***).
