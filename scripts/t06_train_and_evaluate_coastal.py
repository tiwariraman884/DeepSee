#!/usr/bin/env python3
"""
T06 — Bounded Coastal Anomaly Detection Experiments, Threshold Calibration,
      Comparative Baselines, and Frozen Test Evaluation.

- Preserves ml/anomaly_model.pkl untouched.
- Trains ONLY on t06_train_candidates.csv (3,835 rows).
- Tunes hyperparameters & threshold ONLY on t06_val_candidates.csv (2,400 rows ***REMOVED*** val-derived synthetic anomalies).
- Evaluates frozen winner ONCE on untouched t06_test_candidates.csv (1,248 rows ***REMOVED*** test-derived synthetic anomalies)
  and on t06_synthetic_benchmark.csv (800 rows).
"""
import hashlib
import json
import os
import time
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.neighbors import LocalOutlierFactor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, RobustScaler
from sklearn.svm import OneClassSVM

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
T06_DIR = os.path.join(ROOT, "data", "scientific", "t06_datasets")
FEATURES = ["temperature", "ph", "salinity", "oxygen", "turbidity"]


def make_coastal_anomalies(df_base: pd.DataFrame, n: int, seed: int) -> pd.DataFrame:
    """Scientifically informed synthetic coastal anomalies derived strictly from df_base's partition."""
    rng = np.random.default_rng(seed)
    sample = df_base.sample(n=n, replace=len(df_base) < n, random_state=seed)[FEATURES].copy().reset_index(drop=True)
    for i in range(n):
        kind = i % 4
        if kind == 0:  # hypoxia
            sample.loc[i, "oxygen"] = round(float(rng.uniform(0.2, 1.4)), 2)
        elif kind == 1:  # acidification ***REMOVED*** turbidity spike
            sample.loc[i, "ph"] = round(float(rng.uniform(5.0, 6.4)), 2)
            sample.loc[i, "turbidity"] = round(float(rng.uniform(45.0, 140.0)), 2)
        elif kind == 2:  # multivariate chemical spill
            sample.loc[i, "ph"] = round(float(rng.uniform(5.2, 6.5)), 2)
            sample.loc[i, "oxygen"] = round(float(rng.uniform(0.5, 1.8)), 2)
            sample.loc[i, "turbidity"] = round(float(rng.uniform(50.0, 180.0)), 2)
        else:  # extreme freshwater/brine intrusion ***REMOVED*** low DO
            sample.loc[i, "salinity"] = round(float(rng.uniform(1.0, 8.0)), 2)
            sample.loc[i, "oxygen"] = round(float(rng.uniform(0.8, 2.2)), 2)
    return sample


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    tp = int(((y_pred == 1) & (y_true == 1)).sum())
    tn = int(((y_pred == 0) & (y_true == 0)).sum())
    fp = int(((y_pred == 1) & (y_true == 0)).sum())
    fn = int(((y_pred == 0) & (y_true == 1)).sum())
    prec = tp / (tp ***REMOVED*** fp) if (tp ***REMOVED*** fp) else 0.0
    rec = tp / (tp ***REMOVED*** fn) if (tp ***REMOVED*** fn) else 0.0
    f1 = (2 * prec * rec / (prec ***REMOVED*** rec)) if (prec ***REMOVED*** rec) else 0.0
    f2 = (5 * prec * rec / (4 * prec ***REMOVED*** rec)) if (4 * prec ***REMOVED*** rec) else 0.0
    fpr = fp / (fp ***REMOVED*** tn) if (fp ***REMOVED*** tn) else 0.0
    fnr = fn / (fn ***REMOVED*** tp) if (fn ***REMOVED*** tp) else 0.0
    return {
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "f1": round(f1, 4),
        "f2": round(f2, 4),
        "fpr": round(fpr, 4),
        "fnr": round(fnr, 4),
        "tp": tp, "tn": tn, "fp": fp, "fn": fn,
    }


def main():
    train_df = pd.read_csv(os.path.join(T06_DIR, "t06_train_candidates.csv"))
    val_df = pd.read_csv(os.path.join(T06_DIR, "t06_val_candidates.csv"))
    test_df = pd.read_csv(os.path.join(T06_DIR, "t06_test_candidates.csv"))
    bench_df = pd.read_csv(os.path.join(T06_DIR, "t06_synthetic_benchmark.csv"))

    X_train = train_df[FEATURES]
    X_val_nom = val_df[FEATURES]
    X_val_anom = make_coastal_anomalies(val_df, n=600, seed=101)
    X_val = pd.concat([X_val_nom, X_val_anom], ignore_index=True)
    y_val = np.array([0] * len(X_val_nom) ***REMOVED*** [1] * len(X_val_anom))

    # Bounded IsolationForest candidate search on train -> val
    candidates = []
    best_if = None
    best_score_key = -1.0

    for n_est in [100, 200]:
        for max_samp in [256, 512]:
            for max_feat in [0.8, 1.0]:
                for contam in [0.01, 0.03, 0.05]:
                    t0 = time.perf_counter()
                    pipe = Pipeline([
                        ("scaler", StandardScaler()),
                        ("iforest", IsolationForest(
                            n_estimators=n_est,
                            max_samples=max_samp,
                            max_features=max_feat,
                            contamination=contam,
                            random_state=42,
                        )),
                    ])
                    pipe.fit(X_train)
                    train_ms = (time.perf_counter() - t0) * 1000.0
                    val_scores = pipe.score_samples(X_val)

                    # Threshold sweep on validation nominal quantiles (FPR target <= 0.06)
                    nom_scores = val_scores[:len(X_val_nom)]
                    best_th = float(np.percentile(nom_scores, 3.0))
                    best_val_m = None
                    for q in [1.0, 2.0, 3.0, 4.0, 5.0]:
                        th = float(np.percentile(nom_scores, q))
                        m = compute_metrics(y_val, (val_scores < th).astype(int))
                        if best_val_m is None or m["f2"] > best_val_m["f2"]:
                            best_val_m = m
                            best_th = th

                    rec = {
                        "family": "IsolationForest",
                        "params": {"n_estimators": n_est, "max_samples": max_samp, "max_features": max_feat, "contamination": contam},
                        "threshold": round(best_th, 6),
                        "trainMs": round(train_ms, 2),
                        "valMetrics": best_val_m,
                    }
                    candidates.append(rec)
                    if best_val_m["f2"] > best_score_key:
                        best_score_key = best_val_m["f2"]
                        best_if = (pipe, best_th, rec)

    # Comparative baselines on identical train -> val
    comparative = []
    # 1. Robust Z-score baseline
    t0 = time.perf_counter()
    rscaler = RobustScaler().fit(X_train)
    rz_train_ms = (time.perf_counter() - t0) * 1000.0
    val_z = np.max(np.abs(rscaler.transform(X_val)), axis=1)
    rz_th = float(np.percentile(val_z[:len(X_val_nom)], 97.0))
    rz_val_m = compute_metrics(y_val, (val_z > rz_th).astype(int))
    comparative.append({"family": "RobustZScore", "threshold": round(rz_th, 4), "trainMs": round(rz_train_ms, 2), "valMetrics": rz_val_m})

    # 2. Local Outlier Factor (novelty=True)
    t0 = time.perf_counter()
    lof = Pipeline([("scaler", StandardScaler()), ("lof", LocalOutlierFactor(n_neighbors=20, novelty=True, contamination=0.03))]).fit(X_train)
    lof_train_ms = (time.perf_counter() - t0) * 1000.0
    lof_scores = lof.score_samples(X_val)
    lof_th = float(np.percentile(lof_scores[:len(X_val_nom)], 3.0))
    lof_val_m = compute_metrics(y_val, (lof_scores < lof_th).astype(int))
    comparative.append({"family": "LocalOutlierFactor", "threshold": round(lof_th, 4), "trainMs": round(lof_train_ms, 2), "valMetrics": lof_val_m})

    # 3. One-Class SVM
    t0 = time.perf_counter()
    ocsvm = Pipeline([("scaler", StandardScaler()), ("ocsvm", OneClassSVM(kernel="rbf", nu=0.03, gamma="scale"))]).fit(X_train)
    svm_train_ms = (time.perf_counter() - t0) * 1000.0
    svm_scores = ocsvm.score_samples(X_val)
    svm_th = float(np.percentile(svm_scores[:len(X_val_nom)], 3.0))
    svm_val_m = compute_metrics(y_val, (svm_scores < svm_th).astype(int))
    comparative.append({"family": "OneClassSVM", "threshold": round(svm_th, 4), "trainMs": round(svm_train_ms, 2), "valMetrics": svm_val_m})

    # Frozen test set evaluation (evaluated ONCE after selection!)
    best_pipe, best_th, best_meta = best_if
    X_test_nom = test_df[FEATURES]
    X_test_anom = make_coastal_anomalies(test_df, n=400, seed=202)
    X_test = pd.concat([X_test_nom, X_test_anom], ignore_index=True)
    y_test = np.array([0] * len(X_test_nom) ***REMOVED*** [1] * len(X_test_anom))

    orig_model = joblib.load(os.path.join(ROOT, "ml", "anomaly_model.pkl"))
    orig_test_m = compute_metrics(y_test, (orig_model.predict(X_test) == -1).astype(int))
    cand_test_scores = best_pipe.score_samples(X_test)
    cand_test_m = compute_metrics(y_test, (cand_test_scores < best_th).astype(int))

    # Also evaluate on T05 coastal synthetic benchmark (800 rows)
    orig_bench_m = compute_metrics(bench_df["label"].values, (orig_model.predict(bench_df[FEATURES]) == -1).astype(int))
    cand_bench_m = compute_metrics(bench_df["label"].values, (best_pipe.score_samples(bench_df[FEATURES]) < best_th).astype(int))

    # Latency on 100 single-row predictions
    lats = []
    for i in range(100):
        row = X_test.iloc[[i]]
        s0 = time.perf_counter()
        best_pipe.score_samples(row)
        lats.append((time.perf_counter() - s0) * 1000.0)

    # Unlabelled observed NOAA distribution on frozen test set (descriptive only!)
    nom_test_scores = best_pipe.score_samples(X_test_nom)
    nom_test_flagged = (nom_test_scores < best_th)
    station_obs = {}
    for code, grp in test_df.assign(flagged=nom_test_flagged, score=nom_test_scores).groupby("stationCode"):
        station_obs[str(code)] = {
            "count": int(len(grp)),
            "flaggedCount": int(grp["flagged"].sum()),
            "flaggedFraction": round(float(grp["flagged"].mean()), 4),
            "scoreMedian": round(float(grp["score"].median()), 4),
            "scoreMin": round(float(grp["score"].min()), 4),
        }

    # Save versioned coastal candidate artifact
    cand_path = os.path.join(ROOT, "ml", "coastal_anomaly_model.pkl")
    joblib.dump({"pipeline": best_pipe, "threshold": best_th, "features": FEATURES, "version": "1.0.0-coastal"}, cand_path)
    cand_sha = hashlib.sha256(open(cand_path, "rb").read()).hexdigest()

    report = {
        "selectedCandidate": {
            **best_meta,
            "artifactPath": "ml/coastal_anomaly_model.pkl",
            "artifactBytes": os.path.getsize(cand_path),
            "artifactSha256": cand_sha,
            "singleRowLatencyMs": {"p50": round(float(np.percentile(lats, 50)), 3), "p95": round(float(np.percentile(lats, 95)), 3)},
        },
        "topIfCandidates": sorted(candidates, key=lambda x: x["valMetrics"]["f2"], reverse=True)[:5],
        "comparativeBaselines": comparative,
        "frozenTestEvaluation": {
            "originalModel": orig_test_m,
            "coastalCandidate": cand_test_m,
        },
        "t05CoastalSyntheticBenchmark": {
            "originalModel": orig_bench_m,
            "coastalCandidate": cand_bench_m,
        },
        "unlabelledObservedTestDistribution": {
            "total": int(len(X_test_nom)),
            "flaggedCount": int(nom_test_flagged.sum()),
            "flaggedFraction": round(float(nom_test_flagged.mean()), 4),
            "byStation": station_obs,
        },
    }
    out_path = os.path.join(ROOT, "data", "scientific", "t06_coastal_model_report.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
