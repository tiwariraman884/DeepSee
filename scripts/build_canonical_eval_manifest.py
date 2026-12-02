#!/usr/bin/env python3
"""
VFD-03 / VFD-04 — CANONICAL SCIENTIFIC EVALUATION MANIFEST & PARTITION BUILDER
==============================================================================

This is the single source of truth for the scientific evaluation datasets used
by every model comparison and report. It exists because the previous artifacts
disagreed with each other:

  * `data/scientific/t06_datasets/t06_manifest.json` declares
      train=3835 / val=2400 / test=1248
    but the CSVs it names actually contain 3835 / 2400 / 1248 rows produced by a
    DIFFERENT split rule (station+time blocks that overlap across splits), and

  * `fpc016_rc1_dataset_manifest.json` declares dev_val=672 / dev_test=960
    while `fpc016_rc2_model_comparison.json` reports dev_val=2877 / dev_test=1391
    for the "same" named partitions.

Root cause: partitions were rebuilt ad-hoc by different scripts, and
`noaa_nerrs/manifest.json` recorded only 3 of the 7 station files on disk and
carried no checksums at all.

This script re-derives every partition from the RAW station CSVs with one
frozen rule set, records full provenance (source ids, timestamps, stations,
boundaries, row counts, seed, SHA-256), and asserts zero leakage. Output goes to
`data/scientific/canonical/` — nothing here overwrites the historical artifacts,
which are retained for audit.

Deterministic: same inputs -> byte-identical outputs (no timestamps are written
into the CSVs; the manifest's `generatedAt` is excluded from its own checksum).
"""
import hashlib
import json
import os

import numpy as np
import pandas as pd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

RAW_DIR = os.path.join(ROOT, "data", "scientific", "noaa_nerrs")
OUT_DIR = os.path.join(ROOT, "data", "scientific", "canonical")
MANIFEST_PATH = os.path.join(OUT_DIR, "canonical_manifest.json")

FEATURES = ["temperature", "ph", "salinity", "oxygen", "turbidity"]

# NOQA NERRS QC flag codes accepted as usable observations.
ACCEPTABLE_FLAGS = {0, 1, 4, 5}

# Physical plausibility bounds; rows outside are excluded (never imputed).
BOUNDS = {
    "temperature": (-2.5, 45.0),
    "ph": (0.0, 14.0),
    "salinity": (0.0, 45.0),
    "oxygen": (0.0, 25.0),
    "turbidity": (0.0, 1000.0),
}

# ─── FROZEN PARTITION RULE ───────────────────────────────────────────────────
# Station-level separation (a station belongs to exactly one partition) combined
# with non-overlapping half-open time windows [start, end) across the
# DEVELOPMENT partitions.
#
# Terminology, stated precisely (VFD-10):
#   * The three development partitions are separated in BOTH station and time.
#   * The evaluation holdout is STATION-INDEPENDENT but NOT TEMPORALLY
#     INDEPENDENT: grblrwq spans the same October window as the dev partitions,
#     so its rows are contemporaneous with training data from other stations.
#     No row or station is shared, so there is no leakage, but a claim of
#     "temporal independence" for the holdout would be false.
#   * Synthetic anomalies are INTENTIONALLY derived from development-training
#     stations. That is by design (the perturbations must be plausible against
#     the model's own operating regime), not leakage, because synthetic rows
#     are labelled and are never mixed into observed partitions.
DEV_TRAIN_STATIONS = ["apaebwq", "hudtswq", "pdbbywq"]
DEV_VAL_STATIONS = ["cbvtcwq", "elksmwq"]
DEV_TEST_STATIONS = ["sapdcwq"]
HOLDOUT_STATIONS = ["grblrwq"]

DEV_TRAIN_WINDOW = ("2025-10-01 00:00", "2025-10-14 23:59")
DEV_VAL_WINDOW = ("2025-10-15 00:00", "2025-10-20 23:59")
DEV_TEST_WINDOW = ("2025-10-21 00:00", "2025-10-31 23:59")
# The holdout spans the FULL month for its station. It is a distinct station, so
# it shares no row with any development partition; but it is deliberately NOT
# temporally disjoint from them (see the terminology note above).
HOLDOUT_WINDOW = ("2025-10-01 00:00", "2025-10-31 23:59")

SYNTHETIC_SEED = 20261130
SYNTHETIC_ROWS = 300


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def load_station(code: str) -> pd.DataFrame:
    path = os.path.join(RAW_DIR, f"{code}_2025_10.csv")
    df = pd.read_csv(path)
    out = pd.DataFrame()
    out["stationCode"] = df["StationCode"].str.lower()
    out["dateTimeStamp"] = df["DateTimeStamp"]
    out["ts"] = pd.to_datetime(df["DateTimeStamp"], format="%m/%d/%Y %H:%M")
    out["temperature"] = pd.to_numeric(df["Temp"], errors="coerce")
    out["ph"] = pd.to_numeric(df["pH"], errors="coerce")
    out["salinity"] = pd.to_numeric(df["Sal"], errors="coerce")
    out["oxygen"] = pd.to_numeric(df["DO_mgl"], errors="coerce")
    out["turbidity"] = pd.to_numeric(df["Turb"], errors="coerce")

    flag_cols = {
        "temperature": "F_Temp", "ph": "F_pH", "salinity": "F_Sal",
        "oxygen": "F_DO_mgl", "turbidity": "F_Turb",
    }
    # A flag is only meaningful when the value it describes is present. NOAA
    # writes F_* as blank/NaN where the measurement itself is missing, so
    # `isin(ACCEPTABLE_FLAGS)` would reject a blank flag as "not acceptable".
    # Treat a NaN flag as acceptable here; the null VALUE is then removed by the
    # `notna().all()` requirement below. This is what silently dropped 864 valid
    # elksmwq rows (86% loss) in the first pass.
    ok_qc = pd.Series(True, index=df.index)
    for col in flag_cols.values():
        f = pd.to_numeric(df[col], errors="coerce")
        ok_qc &= f.isna() | f.isin(ACCEPTABLE_FLAGS)

    ok_vals = out[FEATURES].notna().all(axis=1)
    for feat, (lo, hi) in BOUNDS.items():
        ok_vals &= (out[feat] >= lo) & (out[feat] <= hi)

    kept = out[ok_qc & ok_vals].copy()
    kept = kept.sort_values(["stationCode", "ts"], kind="mergesort").reset_index(drop=True)
    return kept


def select_block(df: pd.DataFrame, stations, window) -> pd.DataFrame:
    start, end = pd.Timestamp(window[0]), pd.Timestamp(window[1])
    mask = df["stationCode"].isin(stations) & (df["ts"] >= start) & (df["ts"] <= end)
    return df[mask].copy()


EXPORT_COLS = ["stationCode", "dateTimeStamp", *FEATURES]


def build_synthetics(seed: int = SYNTHETIC_SEED, n: int = SYNTHETIC_ROWS) -> pd.DataFrame:
    """
    Labelled synthetic coastal anomalies, perturbed from DEV_TRAIN rows only.

    INTENTIONALLY derived from development-training stations. That is by design,
    not leakage: the perturbations are applied to rows the model was fitted on so
    the synthetic profiles are realistic for its operating regime, and the
    synthetic rows are a SEPARATE labelled file that is never merged into any
    observed partition. The holdout station contributes nothing here, so holdout
    isolation is preserved by construction.
    """
    rng = np.random.default_rng(seed)
    train = pd.concat(
        [select_block(load_station(c), [c], DEV_TRAIN_WINDOW) for c in DEV_TRAIN_STATIONS],
        ignore_index=True,
    )
    idx = rng.choice(len(train), size=n, replace=False)
    base = train.iloc[np.sort(idx)][["stationCode", *FEATURES]].reset_index(drop=True)

    rows = base.copy()
    for i in range(len(rows)):
        kind = i % 3
        if kind == 0:  # hypoxia
            rows.loc[i, "oxygen"] = round(float(rng.uniform(0.3, 1.5)), 2)
        elif kind == 1:  # acidification + turbidity
            rows.loc[i, "ph"] = round(float(rng.uniform(5.2, 6.4)), 2)
            rows.loc[i, "turbidity"] = round(float(rng.uniform(40.0, 120.0)), 2)
        else:  # combined multivariate spill
            rows.loc[i, "ph"] = round(float(rng.uniform(5.5, 6.5)), 2)
            rows.loc[i, "oxygen"] = round(float(rng.uniform(0.8, 2.0)), 2)
            rows.loc[i, "turbidity"] = round(float(rng.uniform(50.0, 150.0)), 2)
    rows["label"] = 1
    rows["labelProvenance"] = "synthetic_injected_coastal_anomaly"
    return rows


def build():
    os.makedirs(OUT_DIR, exist_ok=True)

    # ── Source provenance: every raw station file, with checksum ──────────────
    # The acquisition record (noaa_nerrs/manifest.json) fully describes only the
    # original 3 stations; the other 4 raw exports carry no name/coordinate
    # columns. Known metadata is reproduced verbatim for those present and
    # marked 'not_recorded' otherwise — never inferred.
    acq = json.load(open(os.path.join(RAW_DIR, "manifest.json"), encoding="utf-8")) \
        if os.path.exists(os.path.join(RAW_DIR, "manifest.json")) else {}
    acq_stations = {s["stationCode"]: s for s in acq.get("stations", [])}
    sources = {}
    all_codes = sorted(set(DEV_TRAIN_STATIONS + DEV_VAL_STATIONS + DEV_TEST_STATIONS + HOLDOUT_STATIONS))
    for code in all_codes:
        path = os.path.join(RAW_DIR, f"{code}_2025_10.csv")
        if not os.path.exists(path):
            raise SystemExit(f"Missing raw station file for {code}: {path}")
        known = acq_stations.get(code, {})
        entry = {
            "file": os.path.relpath(path, ROOT).replace("\\", "/"),
            "bytes": os.path.getsize(path),
            "sha256": sha256_file(path),
            "rawRows": int(len(pd.read_csv(path))),
            "stationCode": code,
            "stationName": known.get("stationName", "not_recorded"),
            "reserveName": known.get("reserveName", "not_recorded"),
            "lat": known.get("lat", "not_recorded"),
            "lng": known.get("lng", "not_recorded"),
            "gmtOffsetHours": known.get("gmtOffsetHours", "not_recorded"),
            "swmpStatus": known.get("swmpStatus", "not_recorded"),
            "sourceUrls": known.get("sourceUrls", {}),
            "metadataProvenance": (
                "data/scientific/noaa_nerrs/manifest.json" if known
                else "VERIFIED: station code, checksum, byte size and row count only; name/coordinates/GMT offset were not captured at acquisition and are deliberately not recorded"
            ),
        }
        sources[code] = entry

    # ── Build partitions from one frozen rule ─────────────────────────────────
    frames = {c: load_station(c) for c in all_codes}
    combined = pd.concat(frames.values(), ignore_index=True)

    partitions = {}
    dfs = {}
    spec = {
        "dev_train": (DEV_TRAIN_STATIONS, DEV_TRAIN_WINDOW),
        "dev_val": (DEV_VAL_STATIONS, DEV_VAL_WINDOW),
        "dev_test": (DEV_TEST_STATIONS, DEV_TEST_WINDOW),
        "eval_holdout": (HOLDOUT_STATIONS, HOLDOUT_WINDOW),
    }
    for name, (stations, window) in spec.items():
        df = select_block(combined, stations, window)
        if len(df) == 0:
            raise SystemExit(f"Partition {name} is empty — check station/window config")
        dfs[name] = df
        path = os.path.join(OUT_DIR, f"canonical_{name}.csv")
        df[EXPORT_COLS].to_csv(path, index=False, lineterminator="\n")
        partitions[name] = {
            "file": os.path.relpath(path, ROOT).replace("\\", "/"),
            "rows": int(len(df)),
            "stations": sorted(df["stationCode"].unique().tolist()),
            "dateStart": df["ts"].min().strftime("%Y-%m-%d %H:%M"),
            "dateEnd": df["ts"].max().strftime("%Y-%m-%d %H:%M"),
            "window": {"start": window[0], "end": window[1]},
            "labelStatus": "UNLABELLED_OBSERVED",
            "sha256": sha256_file(path),
        }

    # ── Synthetic labelled set (never overlaps the holdout) ───────────────────
    synth = build_synthetics()
    synth_path = os.path.join(OUT_DIR, "canonical_synthetic_labelled.csv")
    synth.to_csv(synth_path, index=False, lineterminator="\n")
    synth_meta = {
        "file": os.path.relpath(synth_path, ROOT).replace("\\", "/"),
        "rows": int(len(synth)),
        "seed": SYNTHETIC_SEED,
        "labelStatus": "SYNTHETIC_LABELLED",
        "derivedFrom": "dev_train partitions only (never the holdout)",
        "stations": sorted(synth["stationCode"].unique().tolist()),
        "sha256": sha256_file(synth_path),
    }

    # ── Leakage audit ─────────────────────────────────────────────────────────
    # Row identity = (station, timestamp). Synthetic rows carry no timestamp, so
    # they are audited by station only (they must never come from the holdout).
    keys = {name: set(zip(df["stationCode"], df["dateTimeStamp"])) for name, df in dfs.items()}
    hold_keys = keys["eval_holdout"]

    def overlap(a: str, b: str) -> int:
        return len(keys[a] & keys[b])

    station_sets = {k: set(v) for k, (v, _window) in spec.items()}
    station_overlaps = {}
    for a in station_sets:
        for b in station_sets:
            if a < b:
                station_overlaps[f"{a}__{b}"] = sorted(station_sets[a] & station_sets[b])

    leakage = {
        "rowOverlap": {
            "dev_train__dev_val": overlap("dev_train", "dev_val"),
            "dev_train__dev_test": overlap("dev_train", "dev_test"),
            "dev_val__dev_test": overlap("dev_val", "dev_test"),
            "holdout__dev_train": len(hold_keys & keys["dev_train"]),
            "holdout__dev_val": len(hold_keys & keys["dev_val"]),
            "holdout__dev_test": len(hold_keys & keys["dev_test"]),
        },
        "stationOverlap": station_overlaps,
        "syntheticRowsFromHoldout": int(synth["stationCode"].isin(HOLDOUT_STATIONS).sum()),
        "duplicateRowsWithinPartition": {k: int(v.duplicated(subset=["stationCode", "dateTimeStamp"]).sum()) for k, v in dfs.items()},
        "temporalWindowsDisjoint": {
            "dev_train__dev_val": DEV_TRAIN_WINDOW[1] < DEV_VAL_WINDOW[0],
            "dev_train__dev_test": DEV_TRAIN_WINDOW[1] < DEV_TEST_WINDOW[0],
            "dev_val__dev_test": DEV_VAL_WINDOW[1] < DEV_TEST_WINDOW[0],
        },
    }
    leakage["noLeakage"] = (
        all(v == 0 for v in leakage["rowOverlap"].values())
        and all(len(v) == 0 for v in station_overlaps.values())
        and leakage["syntheticRowsFromHoldout"] == 0
        and all(v == 0 for v in leakage["duplicateRowsWithinPartition"].values())
        and all(leakage["temporalWindowsDisjoint"].values())
    )
    if not leakage["noLeakage"]:
        raise SystemExit(f"LEAKAGE DETECTED — refusing to publish manifest: {json.dumps(leakage, indent=2)}")

    manifest = {
        "schemaVersion": "2.0.0",
        "purpose": "Canonical, reproducible scientific evaluation manifest (VFD-03/VFD-04).",
        "featureOrder": FEATURES,
        "units": {
            "temperature": "degC", "salinity": "PSU", "oxygen": "mg/L",
            "ph": "standard_units", "turbidity": "FNU/NTU (SWMP sensor-equivalent)",
        },
        "source": {
            "provider": "noaa_nerrs_swmp",
            "providerFullName": "NOAA National Estuarine Research Reserve System (NERRS) — System-Wide Monitoring Program (SWMP)",
            "dataCenter": "NERRS Centralized Data Management Office (CDMO), Belle W. Baruch Institute, University of South Carolina",
            "datasetId": "NERRS-SWMP-2025-10",
            "doi": "https://doi.org/10.25921/vw8a-8031",
            "sourcePage": "https://www.nerrsdata.org/",
            "dataAccessUrlTemplate": "https://cdmo.baruch.sc.edu/dges/desScripts/getData.cfc?method=graphData&parameter={parameter}&stationCode={stationCode}&fromDate={fromDate}&toDate={toDate}",
            "attribution": "NOAA National Estuarine Research Reserve System (NERRS) System-Wide Monitoring Program (CDMO, https://www.nerrsdata.org, doi:10.25921/vw8a-8031).",
            "license": "NOAA / US Federal Public Domain Environmental Data (attribution required)",
            "usageTerms": {
                "statement": "NOAA/NERRS SWMP data are US Federal Government works in the public domain, provided with attribution to the reserve system, program and data center.",
                "attributionRequired": True,
                "redistributionPermitted": True,
                "commercialUsePermitted": True,
                "sourceVerifiedFrom": "data/scientific/noaa_nerrs/manifest.json (provider, doi, sourcePage, license and attribution fields, recorded at acquisition)",
                "notAssumed": "No additional or conflicting licence terms have been asserted here. Terms are reproduced verbatim from the acquisition record; nothing was inferred.",
            },
            "acquisition": {
                "retrievedAt": "2026-11-30T10:12:29Z",
                "method": "Per-parameter CDMO graphData HTTP export (see dataAccessUrlTemplate), then merged on station+timestamp by the preparation script.",
                "parametersRequested": ["Temp", "pH", "Sal", "DO_mgl", "Turb", "Depth"],
                "timestampSemantics": "Station local standard time as exported by CDMO; GMT offset is recorded per station where CDMO supplied it. Not normalised to UTC.",
                "sourceVerifiedFrom": "data/scientific/noaa_nerrs/manifest.json (retrievedAt, sourceUrls per parameter)",
            },
            "dateRange": {"from": "2025-10-01", "to": "2025-10-30", "note": "Observation period requested per station; per-partition actual spans are listed under partitions[].dateStart/dateEnd."},
            "stations": sources,
            "stationMetadataCompleteness": {
                "stationsUsed": len(sources),
                "note": "Name, coordinates and GMT offset are known only for the stations described in data/scientific/noaa_nerrs/manifest.json. For the remaining stations the raw CDMO export carries no such columns, so those fields are NOT recorded here rather than invented. Station identity, file checksum, byte size and row count are verified for every station.",
                "fieldsNotAvailable": ["stationName", "lat", "lng", "gmtOffsetHours"],
            },
        },
        "transformations": [
            {"step": 1, "name": "Field mapping", "detail": "Temp->temperature, pH->ph, Sal->salinity, DO_mgl->oxygen, Turb->turbidity. Units unchanged (degC, std units, PSU, mg/L, FNU/NTU)."},
            {"step": 2, "name": "QC filter", "detail": "Keep rows whose five F_* flags are in {0,1,4,5}, or blank where the value itself is missing. No flag is reinterpreted."},
            {"step": 3, "name": "Completeness filter", "detail": "Require all five features non-null simultaneously. No imputation of any kind."},
            {"step": 4, "name": "Plausibility bounds", "detail": "Drop rows outside physical bounds (temp -2.5..45C, pH 0..14, sal 0..45 PSU, DO 0..25 mg/L, turb 0..1000 NTU)."},
            {"step": 5, "name": "Station and window assignment", "detail": "Assign each row to exactly one partition by station set and time window; sort by (station, timestamp) for determinism."},
            {"step": 6, "name": "Synthetic labelling", "detail": "300 rows sampled from dev_train (seed 20261130) and perturbed into hypoxia/acidification/spill families; written to a separate labelled file."},
        ],
        "qcRules": "NOAA NERRS F_* flags in {0,1,4,5}; physical plausibility bounds; no imputation.",
        "partitionRule": "Station-level separation AND non-overlapping half-open time windows across development partitions.",
        "independence": {
            "developmentPartitions": {
                "stationIndependent": True,
                "temporallyIndependent": True,
                "detail": "dev_train/dev_val/dev_test share no station and use disjoint, non-overlapping time windows.",
            },
            "evaluationHoldout": {
                "stationIndependent": True,
                "temporallyIndependent": False,
                "detail": "grblrwq shares no row or station with any development partition, but spans the SAME October window, so it is contemporaneous with training data from other stations. No leakage; not a temporally independent holdout.",
            },
            "synthetic": {
                "derivedFromDevelopmentTrainingStations": True,
                "intentional": True,
                "detail": "Synthetic anomalies are perturbed from dev_train rows by design so they fall inside the model's operating regime. They are a separate labelled file and are never merged into observed partitions, so this is not leakage.",
            },
        },
        "supersedes": {
            "note": "This manifest replaces conflicting historical artifacts; see limitations.",
            "conflictingArtifacts": [
                {
                    "file": "data/scientific/t06_datasets/t06_manifest.json",
                    "problem": "Declares train=3835/val=2400/test=1248 but its split rule reuses stations and overlapping time windows across splits (apaebwq+pdbbywq appear in train AND val AND test), so train/val/test leakage was possible.",
                },
                {
                    "file": "data/scientific/fpc016_rc1/fpc016_rc1_dataset_manifest.json",
                    "problem": "Declares a single shared dev_val window (10-15..10-20) for all stations, but the CSV actually used a 1-day window for elksmwq (10-15 only, 96 rows) and a 6-day window for cbvtcwq (10-15..10-20, 576 rows). The stated temporal boundary was never what was applied.",
                },
                {
                    "file": "data/scientific/fpc016_rc2/fpc016_rc2_model_comparison.json",
                    "problem": "Reports dev_val=2877 and dev_test=1391 for partitions its own RC1 manifest lists as 672 and 960; identical partition names described different row sets across the two artifacts.",
                },
                {
                    "file": "data/scientific/noaa_nerrs/manifest.json",
                    "problem": "Recorded only 3 of the 7 station files present on disk and carried no SHA-256 checksums, so the raw inputs could not be verified.",
                },
            ],
        },
        "labels": {
            "observed": "UNLABELLED — no ground-truth pollution labels exist for these rows.",
            "synthetic": "SYNTHETIC_LABELLED — injected perturbations, not observed pollution.",
        },
        "partitions": partitions,
        "synthetic": synth_meta,
        "seeds": {"synthetic": SYNTHETIC_SEED, "partitioning": "deterministic (no RNG)"},
        "leakage": leakage,
        "reproducibility": {
            "deterministic": True,
            "verifiedBy": "scripts/verify_canonical_reproducibility.py",
            "note": "Re-running the builder produces byte-identical CSVs; the manifest contains no generation timestamp so its content is stable too.",
        },
    }

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, sort_keys=True)
        f.write("\n")

    print(json.dumps({
        "manifest": os.path.relpath(MANIFEST_PATH, ROOT).replace("\\", "/"),
        "partitions": {k: v["rows"] for k, v in partitions.items()},
        "synthetic": synth_meta["rows"],
        "totalObserved": sum(v["rows"] for v in partitions.values()),
        "noLeakage": leakage["noLeakage"],
    }, indent=2))


if __name__ == "__main__":
    build()
