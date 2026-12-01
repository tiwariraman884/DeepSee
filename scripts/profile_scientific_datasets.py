#!/usr/bin/env python3
"""
Reproducible dataset profiling for DeepSea Guardian (T05):
- NOAA NERRS SWMP stations (apaebwq, elksmwq, pdbbywq)
- Core Argo sample (argo_sample_2025_01_01.csv)
- BGC-Argo sample (bgc_argo_sample_2025_01_01.csv)
"""
import json
import os
import pandas as pd
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
NOAA_MANIFEST = os.path.join(ROOT, "data", "scientific", "noaa_nerrs", "manifest.json")
OUT_JSON = os.path.join(ROOT, "data", "scientific", "dataset_profile_summary.json")

# NERRS acceptable QAQC flags: 0=passed automated QAQC, 1=suspect (anomalous but plausible), 4=historical, 5=corrected
# Rejected/missing flags: -1 (not collected), -2 (missing), -3 (rejected QAQC), -4 (below sensor range), -5 (above sensor range)
NERRS_ACCEPTABLE_FLAGS = {0, 1, 4, 5}
NERRS_PARAM_COLS = {
    "temperature": ("Temp", "F_Temp", (-2.5, 45.0)),
    "salinity": ("Sal", "F_Sal", (0.0, 45.0)),
    "oxygen": ("DO_mgl", "F_DO_mgl", (0.0, 25.0)),
    "ph": ("pH", "F_pH", (0.0, 14.0)),
    "turbidity": ("Turb", "F_Turb", (0.0, 1000.0)),
}


def profile_noaa():
    with open(NOAA_MANIFEST, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    stations_out = []
    for st in manifest["stations"]:
        path = os.path.join(ROOT, st["file"])
        df = pd.read_csv(path)
        ts = pd.to_datetime(df["DateTimeStamp"], format="%m/%d/%Y %H:%M", errors="coerce")
        diffs_min = ts.sort_values().diff().dropna().dt.total_seconds() / 60.0
        dup_count = int(df.duplicated(subset=["StationCode", "DateTimeStamp"]).sum())

        features_summary = {}
        usable_masks = {}
        flag_dist = {}
        for feat, (col, fcol, (lo, hi)) in NERRS_PARAM_COLS.items():
            vals = pd.to_numeric(df[col], errors="coerce")
            flags = pd.to_numeric(df[fcol], errors="coerce")
            flag_counts = {str(int(k) if pd.notna(k) else "NA"): int(v) for k, v in flags.value_counts(dropna=False).items()}
            flag_dist[fcol] = flag_counts

            missing_cnt = int(vals.isna().sum())
            qc_rejected_cnt = int((vals.notna() & ~flags.isin(NERRS_ACCEPTABLE_FLAGS)).sum())
            out_of_bounds_cnt = int((vals.notna() & flags.isin(NERRS_ACCEPTABLE_FLAGS) & ((vals < lo) | (vals > hi))).sum())
            usable = vals.notna() & flags.isin(NERRS_ACCEPTABLE_FLAGS) & (vals >= lo) & (vals <= hi)
            usable_masks[feat] = usable

            uvals = vals[usable]
            features_summary[feat] = {
                "column": col,
                "usableCount": int(usable.sum()),
                "missingCount": missing_cnt,
                "qcRejectedCount": qc_rejected_cnt,
                "outOfBoundsCount": out_of_bounds_cnt,
                "min": round(float(uvals.min()), 4) if len(uvals) else None,
                "q25": round(float(uvals.quantile(0.25)), 4) if len(uvals) else None,
                "median": round(float(uvals.median()), 4) if len(uvals) else None,
                "q75": round(float(uvals.quantile(0.75)), 4) if len(uvals) else None,
                "max": round(float(uvals.max()), 4) if len(uvals) else None,
            }

        ml_eligible_mask = (
            usable_masks["temperature"]
            & usable_masks["salinity"]
            & usable_masks["oxygen"]
            & usable_masks["ph"]
            & usable_masks["turbidity"]
        )
        # Correlations on ML-eligible rows
        corr_df = pd.DataFrame({
            feat: pd.to_numeric(df.loc[ml_eligible_mask, col], errors="coerce")
            for feat, (col, _, _) in NERRS_PARAM_COLS.items()
        })
        corr = corr_df.corr().round(4).to_dict() if len(corr_df) > 1 else {}

        gaps_gt_15m = int((diffs_min > 15.0).sum())
        max_gap_min = float(diffs_min.max()) if len(diffs_min) else 0.0

        stations_out.append({
            "stationCode": st["stationCode"],
            "stationName": st["stationName"],
            "reserveName": st["reserveName"],
            "lat": st["lat"],
            "lng": st["lng"],
            "fileBytes": st["bytes"],
            "sha256": st["sha256"],
            "totalRows": int(len(df)),
            "dateStart": ts.min().strftime("%Y-%m-%d %H:%M") if ts.notna().any() else None,
            "dateEnd": ts.max().strftime("%Y-%m-%d %H:%M") if ts.notna().any() else None,
            "duplicateTimestamps": dup_count,
            "samplingIntervalMinutes": {str(round(float(k), 2)): int(v) for k, v in diffs_min.value_counts().head(5).items()},
            "temporalGapsGt15Min": gaps_gt_15m,
            "maxTemporalGapMinutes": max_gap_min,
            "simultaneous5FeatureComplete": int(ml_eligible_mask.sum()),
            "incompleteButRetained": int(len(df) - ml_eligible_mask.sum()),
            "features": features_summary,
            "flagDistribution": flag_dist,
            "correlations": corr,
        })
    return stations_out


def profile_argo():
    out = {}
    for name, rel in [
        ("core_argo_2025_01_01", "data/scientific/argo_sample_2025_01_01.csv"),
        ("bgc_argo_2025_01_01", "data/scientific/bgc_argo_sample_2025_01_01.csv"),
    ]:
        path = os.path.join(ROOT, rel)
        df = pd.read_csv(path, skiprows=[1])  # skip ERDDAP units row
        cols = list(df.columns)
        non_null = {c: int(df[c].notna().sum()) for c in cols}
        # Note: Core Argo lacks ph & turbidity; BGC-Argo has ph_in_situ_total and bbp700 (backscatter != NTU turbidity)
        out[name] = {
            "file": rel,
            "totalRows": int(len(df)),
            "columns": cols,
            "nonNullCounts": non_null,
            "simultaneous5FeatureMlEligible": 0,
            "reasonIneligible": "Core Argo lacks ph & turbidity (and sample has 0 psal/doxy); BGC-Argo has bbp700 (m^-1 optical backscatter) rather than calibrated NTU turbidity.",
        }
    return out


if __name__ == "__main__":
    summary = {
        "noaaNerrs": profile_noaa(),
        "argo": profile_argo(),
    }
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    for st in summary["noaaNerrs"]:
        print(
            f"{st['stationCode']}: total={st['totalRows']}, 5feat_ml={st['simultaneous5FeatureComplete']}, "
            f"incomplete={st['incompleteButRetained']}, gaps>15m={st['temporalGapsGt15Min']} (max={st['maxTemporalGapMinutes']}m), "
            f"range=[{st['dateStart']} .. {st['dateEnd']}]"
        )
        for fn, fd in st["features"].items():
            print(f"  {fn}: usable={fd['usableCount']} miss={fd['missingCount']} qc_rej={fd['qcRejectedCount']} oob={fd['outOfBoundsCount']} [{fd['min']} .. {fd['median']} .. {fd['max']}]")
    print("ARGO:", json.dumps(summary["argo"], indent=2))
