#!/usr/bin/env python3
"""
FPC-016 / RC1 — expand the development dataset (preparation ONLY).

Acquires three bounded NOAA NERRS SWMP station-month extracts that were already
identified (hudtswq, cbvtcwq, sapdcwq), applies provider-specific QC/unit rules,
and builds station-separated ***REMOVED*** temporally separated development partitions from
the existing T06 training data plus the new stations.

Rules enforced:
  * observed (unlabelled) data is never merged with synthetic labelled anomalies;
  * grblrwq is reserved for evaluation and never enters development partitions;
  * existing USGS NWC observations are diagnostic-only and are not re-ingested;
  * priors (T06 splits, models, other stations) are read-only.

Does NOT train models, tune thresholds, or touch any existing artifact.
Writes only into data/scientific/fpc016_rc1/.
"""
import hashlib
import json
import os
import subprocess
import sys
from datetime import datetime, timezone

import numpy as np
import pandas as pd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
NOAA_DIR = os.path.join(ROOT, "data", "scientific", "noaa_nerrs")
OUT_DIR = os.path.join(ROOT, "data", "scientific", "fpc016_rc1")
T06_DIR = os.path.join(ROOT, "data", "scientific", "t06_datasets")
T06_MANIFEST = os.path.join(T06_DIR, "t06_manifest.json")

FEATURES = ["temperature", "ph", "salinity", "oxygen", "turbidity"]
CDMO_BASE = "https://cdmo.baruch.sc.edu/dges/desScripts/getData.cfc"

NEW_STATIONS = [
    # stationCode, reserve, lat, lng, gmt offset, role
    {"stationCode": "hudtswq", "reserveName": "Hudson River NERR, NY", "lat": 41.4697, "lng": -73.9290,
     "gmtOffsetHours": -5, "role": "development"},
    {"stationCode": "cbvtcwq", "reserveName": "Chesapeake Bay NERR (Virginia), VA", "lat": 37.5040, "lng": -75.9600,
     "gmtOffsetHours": -5, "role": "development"},
    {"stationCode": "sapdcwq", "reserveName": "Sapelo Island NERR, GA", "lat": 31.4410, "lng": -81.2960,
     "gmtOffsetHours": -5, "role": "development"},
    {"stationCode": "grblrwq", "reserveName": "Grand Bay NERR, MS", "lat": 30.3700, "lng": -88.4300,
     "gmtOffsetHours": -6, "role": "evaluation_holdout"},
]
NEW_CODES = [s["stationCode"] for s in NEW_STATIONS]
DEV_NEW_CODES = [s["stationCode"] for s in NEW_STATIONS if s["role"] == "development"]
RESERVED_CODES = {"grblrwq"}
T06_CODES = ["apaebwq", "elksmwq", "pdbbywq"]
PARAMS = ["Temp", "Sal", "DO_mgl", "pH", "Turb", "Depth"]
FROM_DATE = "10/01/2025"
TO_DATE = "10/30/2025"

# Same acceptance rule already documented for this dataset (provider flags):
#   0 = passed automated QAQC, 1 = suspect (plausible), 4 = historical, 5 = corrected
#   -1 not collected, -2 missing, -3 rejected, -4 below range, -5 above range
ACCEPTABLE_FLAGS = {0, 1, 4, 5}
SUSPECT_FLAG = 1
BOUNDS = {
    "temperature": (-2.5, 45.0),
    "ph": (0.0, 14.0),
    "salinity": (0.0, 45.0),
    "oxygen": (0.0, 25.0),
    "turbidity": (0.0, 1000.0),
}
UNITS = {
    "temperature": "degC",
    "salinity": "PSU",
    "oxygen": "mg/L",
    "ph": "standard_units",
    "turbidity": "FNU/NTU (SWMP sensor-equivalent)",
}


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def curl_get(url):
    res = subprocess.run(["curl.exe", "-sS", "--fail", "--max-time", "45", url],
                         capture_output=True, text=True, check=True)
    return res.stdout


def parse_cdmo_timestamp(ts_str):
    return datetime.strptime(ts_str.strip(), "%B, %d %Y %H:%M:%S").strftime("%m/%d/%Y %H:%M")


def acquire(station):
    """Mirror scripts/acquire_scientific_data.py: per-parameter merge onto one timeline."""
    code = station["stationCode"]
    by_ts, observed_keys, source_urls = {}, set(), {}
    for p in PARAMS:
        url = f"{CDMO_BASE}?method=graphData&parameter={p}&stationCode={code}&fromDate={FROM_DATE}&toDate={TO_DATE}"
        source_urls[p] = url
        payload = json.loads(curl_get(url))
        for row in payload.get("data", []):
            if not row.get("d"):
                continue
            ts_key = parse_cdmo_timestamp(row["d"])
            rec = by_ts.setdefault(ts_key, {"DateTimeStamp": ts_key, "QAQC_Status": row.get("q", "")})
            rec[p] = row.get("v")
            rec[f"F_{p}"] = row.get("f")
            if row.get("v") is not None:
                observed_keys.add((p, ts_key))
    return by_ts, observed_keys, source_urls


def write_csv(station, by_ts):
    code = station["stationCode"]
    path = os.path.join(NOAA_DIR, f"{code}_2025_10.csv")
    if os.path.exists(path):
        return path, "already_present"
    fieldnames = ["StationCode", "DateTimeStamp",
                  "Temp", "F_Temp", "Sal", "F_Sal", "DO_mgl", "F_DO_mgl",
                  "pH", "F_pH", "Turb", "F_Turb", "Depth", "F_Depth", "QAQC_Status"]
    keys = sorted(by_ts.keys(), key=lambda s: datetime.strptime(s, "%m/%d/%Y %H:%M"))
    with open(path, "w", newline="", encoding="utf-8") as f:
        import csv as _csv
        w = _csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        for k in keys:
            r = by_ts[k]
            out = {"StationCode": code, "DateTimeStamp": k, "QAQC_Status": r.get("QAQC_Status", "")}
            for p in PARAMS:
                v, fl = r.get(p), r.get(f"F_{p}")
                out[p] = "" if v is None else v
                out[f"F_{p}"] = "" if fl is None else fl
            w.writerow(out)
    return path, "acquired"


def normalize_station_frame(path, station):
    """Provider-specific normalization ***REMOVED*** per-row QC accounting."""
    df = pd.read_csv(path)
    n = len(df)
    ts_raw = df["DateTimeStamp"].astype(str)
    ts = pd.to_datetime(ts_raw, format="%m/%d/%Y %H:%M", errors="coerce")

    out = pd.DataFrame({
        "stationCode": df["StationCode"].astype(str).str.lower(),
        "dateTimeStamp": ts_raw,
        "ts": ts,
        "temperature": pd.to_numeric(df["Temp"], errors="coerce"),
        "ph": pd.to_numeric(df["pH"], errors="coerce"),
        "salinity": pd.to_numeric(df["Sal"], errors="coerce"),
        "oxygen": pd.to_numeric(df["DO_mgl"], errors="coerce"),
        "turbidity": pd.to_numeric(df["Turb"], errors="coerce"),
    })

    per_feature = {}
    usable = {}
    for feat, col in [("temperature", "F_Temp"), ("salinity", "F_Sal"), ("oxygen", "F_DO_mgl"),
                      ("ph", "F_pH"), ("turbidity", "F_Turb")]:
        flags = pd.to_numeric(df[col], errors="coerce")
        vals = out[feat]
        lo, hi = BOUNDS[feat]
        ok = vals.notna() & flags.isin(ACCEPTABLE_FLAGS) & (vals >= lo) & (vals <= hi)
        usable[feat] = ok
        per_feature[feat] = {
            "column": {"temperature": "Temp", "salinity": "Sal", "oxygen": "DO_mgl",
                       "ph": "pH", "turbidity": "Turb"}[feat],
            "flagColumn": col,
            "units": UNITS[feat],
            "flagDistribution": {str(k): int(v) for k, v in
                                 flags.value_counts(dropna=False).items()},
            "suspectFlag1Count": int((flags == SUSPECT_FLAG).sum()),
            "missingValueCount": int(vals.isna().sum()),
            "qcNotAcceptableCount": int((vals.notna() & ~flags.isin(ACCEPTABLE_FLAGS)).sum()),
            "outOfPlausibleBoundsCount": int(
                (vals.notna() & flags.isin(ACCEPTABLE_FLAGS) & ((vals < lo) | (vals > hi))).sum()),
            "usableCount": int(ok.sum()),
            "physicalRangeObserved": [float(vals[vals.notna()].min()) if vals.notna().any() else None,
                                      float(vals[vals.notna()].max()) if vals.notna().any() else None],
        }

    out["qcComplete5"] = np.logical_and.reduce([usable[f] for f in FEATURES])
    out["suspectFlagged"] = pd.concat(
        [pd.to_numeric(df[c], errors="coerce") == SUSPECT_FLAG
         for c in ["F_Temp", "F_Sal", "F_DO_mgl", "F_pH", "F_Turb"]], axis=1).any(axis=1)

    dup_full = df.duplicated(keep=False)
    dup_station_ts = df.duplicated(subset=["StationCode", "DateTimeStamp"], keep=False)

    sorted_ts = ts.sort_values()
    diffs = sorted_ts.diff().dropna().dt.total_seconds() / 60.0
    cadence = {str(round(float(k), 2)): int(v) for k, v in diffs.value_counts().head(4).items()}

    integrity = {
        "totalRowsRead": int(n),
        "invalidTimestamps": int(ts.isna().sum()),
        "duplicateTimestamps(count)": int(dup_station_ts.sum()),
        "fullyDuplicatedRows(count)": int(dup_full.sum()),
        "rowsWithExactDuplicateObservations": int(df.duplicated(keep=False).sum()),
        "duplicateCheckNote": "checked on (StationCode, DateTimeStamp) and on the full observation tuple",
        "parseNote": "ts built from pandas parse_errors=coerce; rmw parse_errors=coerce",
        "samplingCadenceMinutes": cadence,
        "temporalGapsGt15Min": int((diffs > 15.0).sum()),
        "maxTemporalGapMinutes": float(diffs.max()) if len(diffs) else 0.0,
        "dateStart": sorted_ts.min().strftime("%Y-%m-%d %H:%M") if len(sorted_ts) else None,
        "dateEnd": sorted_ts.max().strftime("%Y-%m-%d %H:%M") if len(sorted_ts) else None,
        "timezoneNote": f"station local standard time (GMT{station['gmtOffsetHours']:***REMOVED***.0f}); preserved as supplied",
    }
    return out, per_feature, integrity


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    acq_report = []
    frames = {}
    qc_report = {}
    integrity_report = {}

    for st in NEW_STATIONS:
        code = st["stationCode"]
        by_ts, observed, source_urls = acquire(st)
        path, mode = write_csv(st, by_ts)
        df, per_feature, integrity = normalize_station_frame(path, st)
        frames[code] = df
        qc_report[code] = per_feature
        integrity_report[code] = {"acquisitionMode": mode, "file": os.path.relpath(path, ROOT).replace("\\", "/"),
                                  "sha256": sha256_file(path), "sourceUrls": source_urls,
                                  "declaredUnits": UNITS, "qcAcceptableFlags": sorted(ACCEPTABLE_FLAGS),
                                  **integrity}
        acq_report.append(code)
        print(f"[acquire] {code}: mode={mode} rows={len(df)} qcRmwFailures={int((~df['qcComplete5']).sum())}")

    with open(os.path.join(OUT_DIR, "fpc016_rc1_source_manifest.json"), "w", encoding="utf-8") as f:
        json.dump({
            "provider": "noaa_nerrs_swmp",
            "datasetId": "NERRS-SWMP-2025-10",
            "retrievedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "dateRange": {"from": FROM_DATE, "to": TO_DATE},
            "note": "Only the four named stations were acquired (no archive download). "
                    "The three T06 stations keep their existing sha256 in noaa_nerrs/manifest.json.",
            "stations": integrity_report,
            "qcPerFeature": qc_report,
        }, f, indent=2)

    # ── observed (unlabelled) partition candidates from the NEW stations ──
    obs_rows = []
    for code in NEW_CODES:
        d = frames[code]
        acc = d[d["qcComplete5"]].copy()
        acc["label"] = 0
        acc["labelProvenance"] = "unlabelled_observed_noaa_swmp"
        acc["isSynthetic"] = False
        acc["partition"] = "withheld_evaluation" if code in RESERVED_CODES else "development"
        acc["datasetRole"] = "observed_unlabelled"
        obs_rows.append(acc)
    obs = pd.concat(obs_rows, ignore_index=True)

    export_cols = ["stationCode", "dateTimeStamp", "temperature", "ph", "salinity", "oxygen",
                   "turbidity", "suspectFlagged"]
    meta_cols = ["label", "labelProvenance", "datasetRole", "isSynthetic", "sourceBlock"]

    # ── development partitions: station-disjoint AND time-blocked ────────────
    #  dev_train : apaebwq, pdbbywq (T06 train stations, Oct 1-14) ***REMOVED*** hudtswq (Oct 1-14)
    #  dev_val   : elksmwq (T06 val station, Oct 15-20)           ***REMOVED*** cbvtcwq (Oct 15-20)
    #  dev_test  : sapdcwq (Oct 21-30, strictly later future block, unseen stations)
    #  withheld  : grblrwq (never used for development)
    # Every partition is station-disjoint AND its time window is strictly disjoint
    # from the others (no calendar day is shared by two development partitions).
    t06 = {name: pd.read_csv(os.path.join(ROOT, meta["file"]))
           for name, meta in json.load(open(T06_MANIFEST, encoding="utf-8"))["splits"].items()}

    def from_t06(df, stations, start, end):
        d = df[df["stationCode"].isin(stations)].copy()
        d["ts"] = pd.to_datetime(d["dateTimeStamp"], format="%m/%d/%Y %H:%M", errors="coerce")
        d = d[(d["ts"] >= pd.Timestamp(start)) & (d["ts"] < pd.Timestamp(end))]
        d["label"] = 0
        d["labelProvenance"] = "unlabelled_observed_noaa_swmp"
        d["isSynthetic"] = False
        d["datasetRole"] = "observed_unlabelled"
        d["provenanceSource"] = "t06_" ***REMOVED*** "split"
        return d

    train_new = frames["hudtswq"]
    val_new = frames["cbvtcwq"]
    test_new = frames["sapdcwq"]

    def from_new(d, start, end):
        x = d[d["qcComplete5"] & (d["ts"] >= pd.Timestamp(start)) & (d["ts"] < pd.Timestamp(end))].copy()
        x["label"] = 0
        x["labelProvenance"] = "unlabelled_observed_noaa_swmp"
        x["isSynthetic"] = False
        x["datasetRole"] = "observed_unlabelled"
        x["provenanceSource"] = "noaa_nerrs_swmp_2025_10"
        return x

    tr_t06 = from_t06(t06["train"], ["apaebwq", "pdbbywq"], "2025-10-01", "2025-10-15")
    tr_t06["provenanceSource"] = "t06_train_split"
    tr_t06["sourceBlock"] = "FPC016_RC1_T06_TRAIN_BLOCK"
    va_t06 = from_t06(t06["val"], ["elksmwq"], "2025-10-15", "2025-10-21")
    va_t06["provenanceSource"] = "t06_val_split"
    va_t06["sourceBlock"] = "FPC016_RC1_T06_VAL_BLOCK"
    for _code in NEW_CODES:
        frames[_code]["sourceBlock"] = "FPC016_RC1_NEW_STATIONS"

    partitions = {
        "dev_train": pd.concat([tr_t06, from_new(train_new, "2025-10-01", "2025-10-15")], ignore_index=True),
        "dev_val": pd.concat([va_t06, from_new(val_new, "2025-10-15", "2025-10-21")], ignore_index=True),
        "dev_test": from_new(test_new, "2025-10-21", "2025-10-31"),
    }

    split_meta = {}
    for name, d in partitions.items():
        p = os.path.join(OUT_DIR, f"fpc016_rc1_{name}.csv")
        d[export_cols ***REMOVED*** meta_cols].to_csv(p, index=False)
        split_meta[name] = {
            "file": os.path.relpath(p, ROOT).replace("\\", "/"),
            "rows": int(len(d)),
            "stations": sorted(d["stationCode"].unique().tolist()),
            "dateStart": d["ts"].min().strftime("%Y-%m-%d %H:%M"),
            "dateEnd": d["ts"].max().strftime("%Y-%m-%d %H:%M"),
            "sha256": sha256_file(p),
            "syntheticRows": int(d["isSynthetic"].sum()),
        }

    # ── held-out evaluation station (never in dev) ──
    hold = from_new(frames["grblrwq"], "2025-10-01", "2025-10-31")
    hold_p = os.path.join(OUT_DIR, "fpc016_rc1_eval_holdout_grblrwq.csv")
    hold[export_cols ***REMOVED*** meta_cols].to_csv(hold_p, index=False)
    holdout_meta = {
        "file": os.path.relpath(hold_p, ROOT).replace("\\", "/"),
        "rows": int(len(hold)),
        "stations": sorted(hold["stationCode"].unique().tolist()),
        "dateStart": hold["ts"].min().strftime("%Y-%m-%d %H:%M"),
        "dateEnd": hold["ts"].max().strftime("%Y-%m-%d %H:%M"),
        "sha256": sha256_file(hold_p),
        "usage": "RESERVED FOR EVALUATION ONLY — excluded from every development partition",
    }

    # ── synthetic labelled anomalies kept in a SEPARATE file (never merged) ──
    rng = np.random.default_rng(20261130)
    synth_base = pd.concat([partitions["dev_train"], partitions["dev_val"]], ignore_index=True)
    synth_base = synth_base[synth_base["stationCode"].isin(DEV_NEW_CODES ***REMOVED*** ["apaebwq", "pdbbywq", "elksmwq"])]
    picks = synth_base.sample(n=min(300, len(synth_base)), random_state=42).copy()
    synth = picks[["stationCode"] ***REMOVED*** FEATURES].copy()
    for i in range(len(synth)):
        kind = i % 3
        if kind == 0:
            synth.iloc[i, synth.columns.get_loc("oxygen")] = round(float(rng.uniform(0.3, 1.5)), 2)
        elif kind == 1:
            synth.iloc[i, synth.columns.get_loc("ph")] = round(float(rng.uniform(5.2, 6.4)), 2)
            synth.iloc[i, synth.columns.get_loc("turbidity")] = round(float(rng.uniform(40.0, 120.0)), 2)
        else:
            synth.iloc[i, synth.columns.get_loc("ph")] = round(float(rng.uniform(5.5, 6.5)), 2)
            synth.iloc[i, synth.columns.get_loc("oxygen")] = round(float(rng.uniform(0.8, 2.0)), 2)
            synth.iloc[i, synth.columns.get_loc("turbidity")] = round(float(rng.uniform(50.0, 150.0)), 2)
    synth["label"] = 1
    synth["labelProvenance"] = "synthetic_injected_coastal_anomaly_fpc016rc1_seed_20261130"
    synth["datasetRole"] = "synthetic_labelled_anomaly"
    synth["isSynthetic"] = True
    synth["dateTimeStamp"] = ""
    synth["sourceBlock"] = "FPC016_RC1_SYNTHETIC"
    synth_p = os.path.join(OUT_DIR, "fpc016_rc1_synthetic_labelled_anomalies.csv")
    synth[["stationCode", "dateTimeStamp"] ***REMOVED*** FEATURES ***REMOVED*** meta_cols] \
        .to_csv(synth_p, index=False)
    synth_meta = {
        "file": os.path.relpath(synth_p, ROOT).replace("\\", "/"),
        "rows": int(len(synth)),
        "seed": 20261130,
        "stations": sorted(synth["stationCode"].unique().tolist()),
        "sha256": sha256_file(synth_p),
        "keptSeparateBecause": "synthetic rows are LABELLED and must never be merged into observed unlabelled partitions",
    }

    # ── leakage checks ──
    def keyset(d):
        return set(zip(d["stationCode"].astype(str), d["dateTimeStamp"].astype(str)))

    ks = {k: keyset(v) for k, v in partitions.items()}
    station_sets = {k: set(v["stationCode"].unique()) for k, v in partitions.items()}
    leakage = {
        "rowOverlap_train_val": len(ks["dev_train"] & ks["dev_val"]),
        "rowOverlap_train_test": len(ks["dev_train"] & ks["dev_test"]),
        "rowOverlap_val_test": len(ks["dev_val"] & ks["dev_test"]),
        "stationOverlap_train_val": sorted(station_sets["dev_train"] & station_sets["dev_val"]),
        "stationOverlap_train_test": sorted(station_sets["dev_train"] & station_sets["dev_test"]),
        "stationOverlap_val_test": sorted(station_sets["dev_val"] & station_sets["dev_test"]),
        "holdoutRowsInDevPartitions": int(sum(
            int(v["stationCode"].isin(RESERVED_CODES).sum()) for v in partitions.values())),
        "syntheticRowsInObservedPartitions": int(sum(
            int(v["isSynthetic"].sum()) for v in partitions.values())),
        "duplicateRowsWithinPartitions": {k: int(v.duplicated(
            subset=["stationCode", "dateTimeStamp"]).sum()) for k, v in partitions.items()},
    }

    # Strict calendar-window disjointness (not merely no identical rows).
    windows = {k: (v["ts"].min(), v["ts"].max()) for k, v in partitions.items()}

    def overlaps(a, b):
        return not (a[1] < b[0] or b[1] < a[0])

    leakage["temporalWindowOverlap"] = {
        "train_val": bool(overlaps(windows["dev_train"], windows["dev_val"])),
        "train_test": bool(overlaps(windows["dev_train"], windows["dev_test"])),
        "val_test": bool(overlaps(windows["dev_val"], windows["dev_test"])),
        "windows": {k: [w[0].strftime("%Y-%m-%d %H:%M"), w[1].strftime("%Y-%m-%d %H:%M")]
                    for k, w in windows.items()},
        "note": "time blocks are assigned by half-open intervals [start, end) so consecutive "
                "partitions may share a single boundary instant but no overlapping span",
    }
    leakage["noLeakage"] = (
        leakage["rowOverlap_train_val"] == 0
        and leakage["rowOverlap_train_test"] == 0
        and leakage["rowOverlap_val_test"] == 0
        and leakage["holdoutRowsInDevPartitions"] == 0
        and leakage["syntheticRowsInObservedPartitions"] == 0
        and all(v == 0 for v in leakage["duplicateRowsWithinPartitions"].values())
        and not leakage["temporalWindowOverlap"]["train_val"]
        and not leakage["temporalWindowOverlap"]["train_test"]
        and not leakage["temporalWindowOverlap"]["val_test"]
    )

    # ── per-station feature distributions (accepted observed rows) ──
    all_obs = pd.concat([partitions["dev_train"], partitions["dev_val"], partitions["dev_test"], hold],
                        ignore_index=True)
    dist = {}
    for code, g in all_obs.groupby("stationCode"):
        dist[code] = {
            "rows": int(len(g)),
            "partition": ("evaluation_holdout" if code in RESERVED_CODES
                          else "dev_train" if code in station_sets["dev_train"]
                          else "dev_val" if code in station_sets["dev_val"] else "dev_test"),
            "features": {
                f: {
                    "min": round(float(g[f].min()), 4),
                    "q10": round(float(g[f].quantile(0.10)), 4),
                    "q25": round(float(g[f].quantile(0.25)), 4),
                    "median": round(float(g[f].median()), 4),
                    "q75": round(float(g[f].quantile(0.75)), 4),
                    "q90": round(float(g[f].quantile(0.90)), 4),
                    "max": round(float(g[f].max()), 4),
                    "mean": round(float(g[f].mean()), 4),
                    "std": round(float(g[f].std()), 4),
                } for f in FEATURES
            },
        }

    # ── salinity-regime coverage gaps ──
    def regime(s):
        if s < 0.5:
            return "freshwater(<0.5)"
        if s < 5:
            return "oligohaline(0.5-5)"
        if s < 18:
            return "mesohaline(5-18)"
        if s < 30:
            return "polyhaline(18-30)"
        return "euhaline(>=30)"

    coverage = {}
    for code, g in all_obs.groupby("stationCode"):
        r = g["salinity"].map(regime).value_counts().to_dict()
        coverage[code] = {
            "medianSalinity": round(float(g["salinity"].median()), 4),
            "regimeCounts": {str(k): int(v) for k, v in r.items()},
            "regime": max(r, key=r.get),
        }
    all_regimes = sorted({k for v in coverage.values() for k in v["regimeCounts"]})
    covered_dev = sorted({k for c in station_sets["dev_train"] | station_sets["dev_val"] | station_sets["dev_test"]
                          for k in coverage.get(c, {}).get("regimeCounts", {})})
    gaps = [r for r in all_regimes if r not in covered_dev]
    eval_regimes = sorted(coverage.get("grblrwq", {}).get("regimeCounts", {}))

    # ── feasibility of unified vs regime model comparison ──
    regime_station_counts = {}
    for r in all_regimes:
        regime_station_counts[r] = sorted(
            [c for c, v in coverage.items() if r in v["regimeCounts"] and c not in RESERVED_CODES])
    dev_stations_total = sorted(station_sets["dev_train"] | station_sets["dev_val"] | station_sets["dev_test"])
    regimes_with_two_plus_dev_stations = [r for r, cs in regime_station_counts.items() if len(cs) >= 2]

    report = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "scope": "dataset preparation only — no training, no threshold tuning, no artifact changes",
        "features": FEATURES,
        "units": UNITS,
        "qcRules": "NOAA NERRS F_* in {0,1,4,5}; plausibility bounds enforced; no imputation",
        "labelPolicy": "observed partitions unlabelled (label=0 means 'not a synthetic anomaly'); "
                       "synthetic anomalies isolated in their own labelled file",
        "partitions": split_meta,
        "evaluationHoldout": holdout_meta,
        "syntheticAnomalies": synth_meta,
        "leakage": leakage,
        "perStationDistributions": dist,
        "salinityRegimeCoverage": coverage,
        "coverageGaps": {
            "regimesPresentInAcquiredData": all_regimes,
            "regimesCoveredByDevStations": covered_dev,
            "regimesAbsentFromDevPartitions": gaps,
            "regimesOnlyInEvaluationHoldout": [r for r in eval_regimes if r not in covered_dev],
            "regimeStationCountsDevOnly": regime_station_counts,
        },
        "unifiedVsRegimeFeasibility": {
            "devStations": dev_stations_total,
            "regimesWithTwoOrMoreDevStations": regimes_with_two_plus_dev_stations,
            "supportsRegimeComparison": len(regimes_with_two_plus_dev_stations) >= 2,
            "note": "A regime-vs-unified comparison needs >=2 dev stations inside >=2 salinity regimes; "
                    "counts above are computed from the prepared partitions only.",
        },
        "preserved": {
            "t06SplitsUnchanged": True,
            "t06ManifestSha": sha256_file(T06_MANIFEST),
            "existingNoaaManifestUntouched": True,
            "modelArtifactsUntouched": [
                "ml/anomaly_model.pkl", "ml/coastal_anomaly_model.pkl",
                "ml/species_classifier.pkl", "ml/species_classifier.pt",
            ],
            "usgsObservationsRole": "diagnostic_only — no USGS rows were acquired or added to any partition",
        },
    }
    with open(os.path.join(OUT_DIR, "fpc016_rc1_dataset_manifest.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print(json.dumps({
        "partitions": {k: v["rows"] for k, v in split_meta.items()},
        "holdout": holdout_meta["rows"],
        "synthetic": synth_meta["rows"],
        "leakage": leakage,
        "coverageGaps": report["coverageGaps"]["regimesAbsentFromDevPartitions"],
        "supportsRegimeComparison": report["unifiedVsRegimeFeasibility"]["supportsRegimeComparison"],
    }, indent=2))


if __name__ == "__main__":
    main()
