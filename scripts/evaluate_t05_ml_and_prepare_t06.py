#!/usr/bin/env python3
"""
T05 — Unchanged Isolation Forest Evaluation on NOAA NERRS Observed Data
      ***REMOVED*** Reproducible T06 Dataset Preparation (Time-Block & Station-Level Splits).

Does NOT retrain or modify ml/anomaly_model.pkl.
Does NOT fabricate pollution ground-truth labels on unlabelled observed rows.
"""
import hashlib
import json
import os
import time
import joblib
import numpy as np
import pandas as pd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
NOAA_MANIFEST = os.path.join(ROOT, "data", "scientific", "noaa_nerrs", "manifest.json")
MODEL_PATH = os.path.join(ROOT, "ml", "anomaly_model.pkl")
TRAIN_CSV = os.path.join(ROOT, "ml", "ocean_sensor_data.csv")
T06_DIR = os.path.join(ROOT, "data", "scientific", "t06_datasets")
EVAL_OUT = os.path.join(ROOT, "data", "scientific", "t05_ml_evaluation_summary.json")

FEATURES = ["temperature", "ph", "salinity", "oxygen", "turbidity"]
ACCEPTABLE_FLAGS = {0, 1, 4, 5}
BOUNDS = {
    "temperature": (-2.5, 45.0),
    "ph": (0.0, 14.0),
    "salinity": (0.0, 45.0),
    "oxygen": (0.0, 25.0),
    "turbidity": (0.0, 1000.0),
}


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def load_ml_eligible_noaa() -> pd.DataFrame:
    with open(NOAA_MANIFEST, "r", encoding="utf-8") as f:
        manifest = json.load(f)
    frames = []
    for st in manifest["stations"]:
        df = pd.read_csv(os.path.join(ROOT, st["file"]))
        out = pd.DataFrame()
        out["stationCode"] = df["StationCode"].str.lower()
        out["dateTimeStamp"] = df["DateTimeStamp"]
        out["ts"] = pd.to_datetime(df["DateTimeStamp"], format="%m/%d/%Y %H:%M")
        out["temperature"] = pd.to_numeric(df["Temp"], errors="coerce")
        out["ph"] = pd.to_numeric(df["pH"], errors="coerce")
        out["salinity"] = pd.to_numeric(df["Sal"], errors="coerce")
        out["oxygen"] = pd.to_numeric(df["DO_mgl"], errors="coerce")
        out["turbidity"] = pd.to_numeric(df["Turb"], errors="coerce")
        out["suspectFlagged"] = (
            (pd.to_numeric(df["F_Temp"], errors="coerce") == 1)
            | (pd.to_numeric(df["F_pH"], errors="coerce") == 1)
            | (pd.to_numeric(df["F_Sal"], errors="coerce") == 1)
            | (pd.to_numeric(df["F_DO_mgl"], errors="coerce") == 1)
            | (pd.to_numeric(df["F_Turb"], errors="coerce") == 1)
        )
        ok_qc = (
            pd.to_numeric(df["F_Temp"], errors="coerce").isin(ACCEPTABLE_FLAGS)
            & pd.to_numeric(df["F_pH"], errors="coerce").isin(ACCEPTABLE_FLAGS)
            & pd.to_numeric(df["F_Sal"], errors="coerce").isin(ACCEPTABLE_FLAGS)
            & pd.to_numeric(df["F_DO_mgl"], errors="coerce").isin(ACCEPTABLE_FLAGS)
            & pd.to_numeric(df["F_Turb"], errors="coerce").isin(ACCEPTABLE_FLAGS)
        )
        ok_vals = out[FEATURES].notna().all(axis=1)
        for feat, (lo, hi) in BOUNDS.items():
            ok_vals &= (out[feat] >= lo) & (out[feat] <= hi)
        frames.append(out[ok_qc & ok_vals].copy())
    return pd.concat(frames, ignore_index=True)


def evaluate():
    model = joblib.load(MODEL_PATH)
    train_df = pd.read_csv(TRAIN_CSV)[FEATURES]
    train_min = train_df.min().to_dict()
    train_max = train_df.max().to_dict()

    noaa = load_ml_eligible_noaa()
    X = noaa[FEATURES]

    t0 = time.perf_counter()
    preds = model.predict(X)
    scores = model.score_samples(X)
    total_ms = (time.perf_counter() - t0) * 1000.0

    # Per-sample latency benchmark (100 single-row inferences)
    latencies = []
    for i in range(min(100, len(X))):
        row = X.iloc[[i]]
        s0 = time.perf_counter()
        model.predict(row)
        model.score_samples(row)
        latencies.append((time.perf_counter() - s0) * 1000.0)

    noaa["pred"] = preds
    noaa["isAnomaly"] = preds == -1
    noaa["score"] = scores

    station_stats = {}
    for code, grp in noaa.groupby("stationCode"):
        first_half = grp[grp["ts"] < pd.Timestamp("2025-10-16")]
        second_half = grp[grp["ts"] >= pd.Timestamp("2025-10-16")]
        out_of_train_range = {
            f: int(((grp[f] < train_min[f]) | (grp[f] > train_max[f])).sum())
            for f in FEATURES
        }
        station_stats[str(code)] = {
            "count": int(len(grp)),
            "flaggedAnomalyCount": int(grp["isAnomaly"].sum()),
            "flaggedAnomalyFraction": round(float(grp["isAnomaly"].mean()), 4),
            "firstHalfFlaggedFraction": round(float(first_half["isAnomaly"].mean()), 4) if len(first_half) else None,
            "secondHalfFlaggedFraction": round(float(second_half["isAnomaly"].mean()), 4) if len(second_half) else None,
            "scoreMin": round(float(grp["score"].min()), 4),
            "scoreQ25": round(float(grp["score"].quantile(0.25)), 4),
            "scoreMedian": round(float(grp["score"].median()), 4),
            "scoreQ75": round(float(grp["score"].quantile(0.75)), 4),
            "scoreMax": round(float(grp["score"].max()), 4),
            "scoreMean": round(float(grp["score"].mean()), 4),
            "suspectFlag1Count": int(grp["suspectFlagged"].sum()),
            "outOfTrainingRangeCounts": out_of_train_range,
        }

    # Prepare T06 splits (time-block ***REMOVED*** station separation, zero random row leakage)
    os.makedirs(T06_DIR, exist_ok=True)
    train_cand = noaa[
        noaa["stationCode"].isin(["apaebwq", "pdbbywq"])
        & (noaa["ts"] < pd.Timestamp("2025-10-21"))
    ].copy()
    val_cand = noaa[
        (noaa["stationCode"].isin(["apaebwq", "pdbbywq"]) & (noaa["ts"] >= pd.Timestamp("2025-10-21")) & (noaa["ts"] < pd.Timestamp("2025-10-26")))
        | ((noaa["stationCode"] == "elksmwq") & (noaa["ts"] < pd.Timestamp("2025-10-16")))
    ].copy()
    test_cand = noaa[
        (noaa["stationCode"].isin(["apaebwq", "pdbbywq"]) & (noaa["ts"] >= pd.Timestamp("2025-10-26")))
        | ((noaa["stationCode"] == "elksmwq") & (noaa["ts"] >= pd.Timestamp("2025-10-16")))
    ].copy()

    cols_export = ["stationCode", "dateTimeStamp", "temperature", "ph", "salinity", "oxygen", "turbidity", "suspectFlagged"]
    split_files = {}
    for sname, sdf in [
        ("train", train_cand),
        ("val", val_cand),
        ("test", test_cand),
    ]:
        p = os.path.join(T06_DIR, f"t06_{sname}_candidates.csv")
        sdf[cols_export].to_csv(p, index=False)
        split_files[sname] = {
            "file": os.path.relpath(p, ROOT).replace("\\", "/"),
            "rows": int(len(sdf)),
            "stations": sorted(sdf["stationCode"].unique().tolist()),
            "dateStart": sdf["ts"].min().strftime("%Y-%m-%d %H:%M"),
            "dateEnd": sdf["ts"].max().strftime("%Y-%m-%d %H:%M"),
            "sha256": sha256_file(p),
        }

    # Scientifically informed synthetic anomaly benchmark (separate from observed data!)
    rng = np.random.default_rng(42)
    base_sample = noaa.sample(n=600, random_state=42)[["stationCode"] ***REMOVED*** FEATURES].copy()
    base_sample["label"] = 0
    base_sample["labelProvenance"] = "synthetic_unperturbed_noaa_baseline_for_benchmark_only"
    synth_anom = noaa.sample(n=200, random_state=101)[["stationCode"] ***REMOVED*** FEATURES].copy()
    for idx in range(len(synth_anom)):
        kind = idx % 3
        if kind == 0:  # hypoxia
            synth_anom.iloc[idx, synth_anom.columns.get_loc("oxygen")] = round(float(rng.uniform(0.3, 1.5)), 2)
        elif kind == 1:  # acidification ***REMOVED*** turbidity
            synth_anom.iloc[idx, synth_anom.columns.get_loc("ph")] = round(float(rng.uniform(5.2, 6.4)), 2)
            synth_anom.iloc[idx, synth_anom.columns.get_loc("turbidity")] = round(float(rng.uniform(40.0, 120.0)), 2)
        else:  # combined multivariate spill signature
            synth_anom.iloc[idx, synth_anom.columns.get_loc("ph")] = round(float(rng.uniform(5.5, 6.5)), 2)
            synth_anom.iloc[idx, synth_anom.columns.get_loc("oxygen")] = round(float(rng.uniform(0.8, 2.0)), 2)
            synth_anom.iloc[idx, synth_anom.columns.get_loc("turbidity")] = round(float(rng.uniform(50.0, 150.0)), 2)
    synth_anom["label"] = 1
    synth_anom["labelProvenance"] = "synthetic_injected_coastal_anomaly_seed_42"
    bench_df = pd.concat([base_sample, synth_anom], ignore_index=True)
    bench_path = os.path.join(T06_DIR, "t06_synthetic_benchmark.csv")
    bench_df.to_csv(bench_path, index=False)

    # Evaluate unchanged production model on this separate coastal synthetic benchmark
    bp = (model.predict(bench_df[FEATURES]) == -1).astype(int)
    by = bench_df["label"].values
    tp = int(((bp == 1) & (by == 1)).sum())
    tn = int(((bp == 0) & (by == 0)).sum())
    fp = int(((bp == 1) & (by == 0)).sum())
    fn = int(((bp == 0) & (by == 1)).sum())

    t06_manifest = {
        "schemaVersion": "1.0.0",
        "featureOrder": FEATURES,
        "splitStrategy": "station_and_chronological_time_block (zero random row-level leakage)",
        "missingDataPolicy": "Only simultaneous 5-feature QAQC-approved rows included; no imputation.",
        "qcRules": "NOAA NERRS F_* in {0, 1, 4, 5}; plausibility bounds enforced.",
        "labelProvenance": "Observed splits are unlabelled (no ground-truth pollution labels); synthetic benchmark is explicitly labelled SYNTHETIC.",
        "splits": split_files,
        "syntheticBenchmark": {
            "file": os.path.relpath(bench_path, ROOT).replace("\\", "/"),
            "rows": int(len(bench_df)),
            "sha256": sha256_file(bench_path),
            "seed": 42,
        },
    }
    manifest_path = os.path.join(T06_DIR, "t06_manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(t06_manifest, f, indent=2)

    summary = {
        "modelArtifact": "ml/anomaly_model.pkl",
        "modelRetrained": False,
        "trainingDatasetBounds": {"min": train_min, "max": train_max},
        "observedEvaluation": {
            "totalMlEligibleRows": int(len(noaa)),
            "flaggedAnomalyCount": int(noaa["isAnomaly"].sum()),
            "flaggedAnomalyFraction": round(float(noaa["isAnomaly"].mean()), 4),
            "batchTotalMs": round(total_ms, 3),
            "singleRowLatencyMs": {
                "p50": round(float(np.percentile(latencies, 50)), 3),
                "p95": round(float(np.percentile(latencies, 95)), 3),
                "mean": round(float(np.mean(latencies)), 3),
            },
            "byStation": station_stats,
        },
        "syntheticCoastalBenchmarkUnchangedModel": {
            "tp": tp, "tn": tn, "fp": fp, "fn": fn,
            "note": "Reflects domain shift from deep-ocean synthetic training bounds (temp 2-15C, sal 34-35 PSU) to coastal estuaries.",
        },
        "t06Manifest": manifest_path,
    }
    with open(EVAL_OUT, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    evaluate()
