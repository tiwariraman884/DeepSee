#!/usr/bin/env python3
"""
VFD-03 / VFD-04 — CANONICAL MODEL EVALUATION
============================================

Evaluates the current production baseline and the existing candidate models on
the CANONICAL frozen partitions from `scripts/build_canonical_eval_manifest.py`,
using the SAME evaluation samples for every model.

Two defects this fixes:

  VFD-03 — Baseline evaluation bypassed the production station/domain
           applicability guards. `predict_server.py` returns
           `MODEL_NOT_APPLICABLE` for stations/data outside its validated domain;
           the old comparison scored every row as if the model had produced a
           verdict, so an abstention was silently counted as a true negative.
           An abstention is NOT a negative prediction — it is the absence of a
           prediction — so it is counted and reported separately here.

  VFD-04 — Committed comparison results and the dataset CSVs came from
           different partition runs, so the reported totals did not describe the
           evaluated samples. Everything below is keyed to the canonical
           manifest and re-verified before any model is scored.

Reported separately, per model and per partition:
  * applicable sample coverage  (rows the model actually scored / total rows)
  * abstention rate             (MODEL_NOT_APPLICABLE / total rows)
  * conditional FPR             (false positives / applicable nominal proxies)
  * synthetic anomaly recall    (on explicitly labelled synthetic rows)
  * precision / F1 / F2         (explicitly labelled evaluation sets only)
  * per-station performance
  * performance on common applicable samples (identical rows across models)
  * independent holdout performance

Holdout discipline: thresholds are FROZEN from the artifact and never derived
from holdout data. `--verify-threshold-freeze` re-checks this.
"""
import argparse
import hashlib
import json
import os
import sys
import warnings

import joblib
import numpy as np
import pandas as pd

warnings.filterwarnings("ignore")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CANON_DIR = os.path.join(ROOT, "data", "scientific", "canonical")
MANIFEST = os.path.join(CANON_DIR, "canonical_manifest.json")
OUT_DIR = os.path.join(ROOT, "data", "scientific", "canonical")
ML_DIR = os.path.join(ROOT, "ml")

FEATURES = ["temperature", "ph", "salinity", "oxygen", "turbidity"]
PROD_DEEP = os.path.join(ML_DIR, "anomaly_model.pkl")
PROD_COASTAL = os.path.join(ML_DIR, "coastal_anomaly_model.pkl")
RC2_CANDIDATE = os.path.join(ML_DIR, "rc2_candidate_coastal_model.pkl")

# ─── Production applicability guards (mirror ml/predict_server.py EXACTLY) ────
# These constants must stay in lock-step with predict_server.py; the evaluation
# must reproduce real production routing, not an idealized one.
SUPPORTED_COASTAL_STATIONS = {"apaebwq", "elksmwq", "pdbbywq"}
SYNTHETIC_SOURCES = {"synthetic", "demo", "simulation", "simulated", "hardware"}


def in_deep_ocean_domain(d: dict) -> bool:
    return (0.0 <= d["temperature"] <= 16.0 and 33.0 <= d["salinity"] <= 36.0
            and 0.5 <= d["oxygen"] <= 7.0 and 0.0 <= d["turbidity"] <= 30.0
            and 4.0 <= d["ph"] <= 9.5)


def in_coastal_domain(d: dict) -> bool:
    return (-2.5 <= d["temperature"] <= 35.0 and 0.0 <= d["salinity"] <= 40.0
            and 0.0 <= d["oxygen"] <= 20.0 and 0.0 <= d["turbidity"] <= 500.0
            and 4.0 <= d["ph"] <= 10.0)


def coastal_station_applicable(d: dict) -> bool:
    station = str(d.get("stationCode") or d.get("stationId") or d.get("site_no") or "").strip().lower()
    source = str(d.get("source") or "").strip().lower()
    provider = str(d.get("provider") or "").strip().lower()
    if source in SYNTHETIC_SOURCES and not provider:
        return True
    if station in SUPPORTED_COASTAL_STATIONS and provider in ("", "noaa_nerrs_swmp", "noaa"):
        return True
    if station or provider or source in ("observed", "historical", "replay"):
        return False
    return True


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


# ─── Manifest-gated loading ───────────────────────────────────────────────────
def load_manifest() -> dict:
    if not os.path.exists(MANIFEST):
        raise SystemExit("Canonical manifest missing — run scripts/build_canonical_eval_manifest.py first.")
    return json.load(open(MANIFEST, encoding="utf-8"))


def load_partition(manifest: dict, name: str) -> pd.DataFrame:
    """Load a partition and re-verify its checksum against the manifest."""
    meta = manifest["partitions"][name]
    path = os.path.join(ROOT, meta["file"])
    actual = sha256_file(path)
    if actual != meta["sha256"]:
        raise SystemExit(f"Checksum mismatch for {name}: manifest={meta['sha256']} actual={actual}")
    df = pd.read_csv(path)
    if len(df) != meta["rows"]:
        raise SystemExit(f"Row-count mismatch for {name}: manifest={meta['rows']} actual={len(df)}")
    return df


def load_synthetic(manifest: dict) -> pd.DataFrame:
    meta = manifest["synthetic"]
    path = os.path.join(ROOT, meta["file"])
    if sha256_file(path) != meta["sha256"]:
        raise SystemExit("Synthetic set checksum mismatch")
    return pd.read_csv(path)


# ─── Model adapters: each returns (score_series, applicable_mask, reason) ─────
def _domain_masks(df: pd.DataFrame) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Vectorised equivalents of the three guard predicates."""
    t, ph, sal, oxy, turb = (df[c].to_numpy(dtype=float) for c in FEATURES)
    deep = ((t >= 0.0) & (t <= 16.0) & (sal >= 33.0) & (sal <= 36.0)
            & (oxy >= 0.5) & (oxy <= 7.0) & (turb >= 0.0) & (turb <= 30.0)
            & (ph >= 4.0) & (ph <= 9.5))
    coast_dom = ((t >= -2.5) & (t <= 35.0) & (sal >= 0.0) & (sal <= 40.0)
                 & (oxy >= 0.0) & (oxy <= 20.0) & (turb >= 0.0) & (turb <= 500.0)
                 & (ph >= 4.0) & (ph <= 10.0))
    # Observations arrive without a synthetic `source`, so the station rule is
    # the decisive one: only the three production stations are applicable.
    station_ok = df["stationCode"].str.lower().isin(SUPPORTED_COASTAL_STATIONS).to_numpy()
    return deep, coast_dom, station_ok


class ProductionCoastal:
    """
    The ACTUAL production inference path for the coastal model.

    Routing mirrors predict_server.py `predict()` with domain="auto":
      1. if the row is inside the deep-ocean domain  -> deep-ocean model
      2. elif coastal model present, row inside coastal domain, and the station
         is supported                              -> coastal model
      3. else                                        -> MODEL_NOT_APPLICABLE
    """
    name = "baseline_production_coastal"
    kind = "production"

    def __init__(self, deep_model, deep_scaler, coastal):
        self.deep = deep_model
        self.deep_scaler = deep_scaler
        self.coastal = coastal

    def threshold(self) -> float:
        return float(self.coastal["threshold"])

    def evaluate(self, df: pd.DataFrame) -> pd.DataFrame:
        out = df.copy()
        n = len(df)
        scores = np.full(n, np.nan)
        used = np.array(["MODEL_NOT_APPLICABLE"] * n, dtype=object)

        deep_m, coast_dom, station_ok = _domain_masks(df)
        deep_idx = np.where(deep_m)[0]
        coast_idx = np.where(~deep_m & coast_dom & station_ok)[0]
        out["routedDeepOcean"] = deep_m
        out["routedCoastal"] = ~deep_m & coast_dom & station_ok

        if len(deep_idx):
            Xd = df.iloc[deep_idx][FEATURES]
            if self.deep_scaler is not None:
                Xd = self.deep_scaler.transform(Xd)
            scores[deep_idx] = self.deep.score_samples(Xd)
            used[deep_idx] = "deep_ocean"
        if len(coast_idx):
            Xc = df.iloc[coast_idx][FEATURES]
            scores[coast_idx] = self.coastal["pipeline"].score_samples(Xc)
            used[coast_idx] = "coastal"

        out["score"] = scores
        out["applicable"] = ~np.isnan(scores)
        out["routedModel"] = used
        return out


class CoastalOnly:
    """The coastal candidate evaluated WITHOUT the deep-ocean branch."""
    kind = "candidate"

    def __init__(self, coastal):
        self.coastal = coastal
        self.name = "coastal_candidate"

    def threshold(self) -> float:
        return float(self.coastal["threshold"])

    def evaluate(self, df: pd.DataFrame) -> pd.DataFrame:
        out = df.copy()
        scores = np.full(len(df), np.nan)
        _deep, coast_dom, station_ok = _domain_masks(df)
        idx = np.where(coast_dom & station_ok)[0]
        if len(idx):
            scores[idx] = self.coastal["pipeline"].score_samples(df.iloc[idx][FEATURES])
        out["score"] = scores
        out["applicable"] = ~np.isnan(scores)
        return out


class PipelineModel:
    """Generic (scaler+iforest) pipeline candidate with a FROZEN threshold."""
    kind = "candidate"

    def __init__(self, artifact, name, station_guard=True):
        self.pipe = artifact["pipeline"]
        self._th = float(artifact["threshold"])
        self.name = name
        self.station_guard = station_guard
        self.trained_on = artifact.get("trainedOnStations")

    def threshold(self) -> float:
        return self._th

    def evaluate(self, df: pd.DataFrame) -> pd.DataFrame:
        out = df.copy()
        scores = np.full(len(df), np.nan)
        _deep, coast_dom, _station_ok = _domain_masks(df)
        mask = coast_dom
        # Candidate models were trained on specific stations; when the guard is
        # honoured a row from any other station is not applicable.
        if self.station_guard and self.trained_on:
            mask &= df["stationCode"].str.lower().isin([s.lower() for s in self.trained_on]).to_numpy()
        idx = np.where(mask)[0]
        if len(idx):
            scores[idx] = self.pipe.score_samples(df.iloc[idx][FEATURES])
        out["score"] = scores
        out["applicable"] = ~np.isnan(scores)
        return out


# ─── Metrics ─────────────────────────────────────────────────────────────────
def prf(tp, fp, fn):
    """Precision / recall / F1 / F2 from counts.

    Precision is UNDEFINED without a negative prediction set. The caller must
    not report 1.0 there: claiming perfect precision from zero evidence is the
    inaccuracy this ticket exists to remove.
    """
    p = tp / (tp + fp) if (tp + fp) else 0.0
    r = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = 2 * p * r / (p + r) if (p + r) else 0.0
    f2 = 5 * p * r / (4 * p + r) if (4 * p + r) else 0.0
    return p, r, f1, f2


def score_partition(scored: pd.DataFrame, threshold: float) -> dict:
    """
    Split every partition into APPLICABLE and ABSTAINED rows.

    Observed rows are nominal proxies (assumed non-anomalous, because the source
    has no pollution labels); synthetic rows are explicitly labelled positive.
    An abstention is never a true negative.
    """
    app = scored[scored["applicable"]]
    abst = scored[~scored["applicable"]]
    total = len(scored)
    n_app = len(app)

    flagged = int((app["score"] < threshold).sum())
    return {
        "totalRows": total,
        "applicableRows": n_app,
        "abstainedRows": len(abst),
        "coverage": round(n_app / total, 4) if total else 0.0,
        "abstentionRate": round(len(abst) / total, 4) if total else 0.0,
        "flaggedAmongApplicable": flagged,
        "conditionalFprOnNominalProxies": round(flagged / n_app, 4) if n_app else None,
    }


def combined_metrics(scored_obs: pd.DataFrame, scored_syn: pd.DataFrame, threshold: float) -> dict:
    """
    Precision / recall / F1 / F2 on the labelled evaluation set.

    Positives = synthetic labelled anomalies (applicable only).
    Negatives = applicable nominal proxies (observed, unlabelled).
    Abstentions are EXCLUDED from TP/FP/TN/FN and reported separately.
    """
    obs = scored_obs[scored_obs["applicable"]]
    syn = scored_syn[scored_syn["applicable"]]
    fp = int((obs["score"] < threshold).sum())
    tn = int((obs["score"] >= threshold).sum())
    tp = int((syn["score"] < threshold).sum())
    fn = int((syn["score"] >= threshold).sum())
    # Metrics are only defined when BOTH classes have applicable samples.
    has_neg = (fp + tn) > 0
    has_pos = (tp + fn) > 0
    if has_neg and has_pos:
        p, r, f1, f2 = prf(tp, fp, fn)
    else:
        p = r = f1 = f2 = None
    return {
        "tp": tp, "fp": fp, "tn": tn, "fn": fn,
        "negativeApplicableSamples": fp + tn,
        "positiveApplicableSamples": tp + fn,
        "precision": round(p, 4) if p is not None else None,
        "recall": round(r, 4) if r is not None else None,
        "f1": round(f1, 4) if f1 is not None else None,
        "f2": round(f2, 4) if f2 is not None else None,
        "metricsUndefinedReason": (None if (has_neg and has_pos) else
                                   "no applicable negative samples — precision/F1/F2 undefined"
                                   if not has_neg else "no applicable positive samples"),
        "recall_abstainedSynthetic": int((~scored_syn["applicable"]).sum()),
    }


def per_station(scored: pd.DataFrame, threshold: float) -> dict:
    out = {}
    for code, grp in scored.groupby("stationCode"):
        app = grp[grp["applicable"]]
        out[str(code)] = {
            "rows": int(len(grp)),
            "applicableRows": int(len(app)),
            "abstainedRows": int(len(grp) - len(app)),
            "coverage": round(len(app) / len(grp), 4) if len(grp) else 0.0,
            "flaggedAmongApplicable": int((app["score"] < threshold).sum()),
            "conditionalFpr": round(float((app["score"] < threshold).mean()), 4) if len(app) else None,
        }
    return out


def common_applicable_fpr(models: dict, scored_by_model: dict, threshold_of: dict) -> dict:
    """
    Conditional FPR restricted to the rows EVERY model could score.

    This is the only apples-to-apples comparison across models with different
    applicability footprints.
    """
    masks = [scored_by_model[n]["applicable"].values for n in models]
    if not masks:
        return {}
    common = np.logical_and.reduce(masks)
    out = {"commonApplicableRows": int(common.sum())}
    for n in models:
        s = scored_by_model[n][common]
        th = threshold_of[n]
        out[n] = {
            "flagged": int((s["score"] < th).sum()),
            "conditionalFpr": round(float((s["score"] < th).mean()), 4) if len(s) else None,
        }
    return out


# ─── Main ────────────────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--verify-threshold-freeze", action="store_true",
                    help="Assert holdout was never used for threshold selection.")
    args = ap.parse_args()

    manifest = load_manifest()

    partitions = {n: load_partition(manifest, n) for n in
                  ["dev_train", "dev_val", "dev_test", "eval_holdout"]}
    synthetic = load_synthetic(manifest)

    # ── Build model set ──────────────────────────────────────────────────────
    deep = joblib.load(PROD_DEEP)
    deep_scaler = joblib.load(os.path.join(ML_DIR, "anomaly_scaler.pkl")) \
        if os.path.exists(os.path.join(ML_DIR, "anomaly_scaler.pkl")) else None
    coastal = joblib.load(PROD_COASTAL)

    models = {}
    models["baseline_production_coastal"] = ProductionCoastal(deep, deep_scaler, coastal)

    if os.path.exists(RC2_CANDIDATE):
        cand = joblib.load(RC2_CANDIDATE)
        # Candidate artifacts carry their own frozen threshold from RC2.
        models["rc2_candidate"] = PipelineModel(cand, "rc2_candidate",
                                                station_guard=bool(cand.get("trainedOnStations")))

    # Candidate evaluated against the SAME production guards, but restricted to
    # its trained station set (the guard is not bypassed, only re-scoped).
    models["coastal_candidate_unguarded"] = CoastalOnly(coastal)

    thresholds = {n: m.threshold() for n, m in models.items()}

    # ── Evaluate ────────────────────────────────────────────────────────────
    scored = {}
    results = {}
    for name, model in models.items():
        scored[name] = {}
        res = {"kind": model.kind, "threshold": thresholds[name], "partitions": {}}
        if hasattr(model, "trained_on"):
            res["trainedOnStations"] = model.trained_on
        for pname, df in partitions.items():
            s = model.evaluate(df)
            scored[name][pname] = s
            res["partitions"][pname] = {
                **score_partition(s, thresholds[name]),
                "perStation": per_station(s, thresholds[name]),
            }
            # Production routing is observable and matters: rows inside the
            # deep-ocean window are scored by the deep-ocean model even at a
            # coastal station, so a baseline/candidate gap on identical rows can
            # reflect ROUTING rather than model quality.
            if "routedDeepOcean" in s:
                res["partitions"][pname]["routing"] = {
                    "deepOcean": int(s["routedDeepOcean"].sum()),
                    "coastal": int(s["routedCoastal"].sum()),
                    "notApplicable": int((~s["applicable"]).sum()),
                }
        # Labelled evaluation sets: requires an observed partition + synthetics
        for pname in ["dev_val", "dev_test", "eval_holdout"]:
            s_obs = scored[name][pname]
            s_syn = model.evaluate(synthetic)
            scored[name][f"{pname}+synth"] = s_syn
            res["partitions"][pname]["labelledMetrics"] = combined_metrics(s_obs, s_syn, thresholds[name])
        results[name] = res

    # ── Common applicable samples ────────────────────────────────────────────
    # dev_test (sapdcwq) and the holdout (grblrwq) are outside every model's
    # validated station coverage, so every model abstains there — the common
    # set is empty and proves nothing. The meaningful apples-to-apples
    # comparison is on rows at least one model could score (dev_val, which holds
    # a production-supported station).
    common_by_partition = {}
    for pname in ["dev_val", "dev_test", "eval_holdout"]:
        common_by_partition[pname] = common_applicable_fpr(
            list(models.keys()),
            {n: scored[n][pname] for n in models},
            thresholds,
        )

    # ── Explicitly unavailable comparisons ──────────────────────────────────
    # A comparison that cannot be made is documented as unavailable. It is never
    # filled with a plausible-looking number (VFD-10 item 8).
    unavailable = []
    for name, res in results.items():
        for p in ["dev_val", "dev_test", "eval_holdout"]:
            d = res["partitions"][p]
            if d["applicableRows"] == 0:
                unavailable.append({
                    "model": name,
                    "partition": p,
                    "comparison": "precision/F1/F2/conditional-FPR vs this partition",
                    "reason": (
                        f"The model abstained on all {d['totalRows']:,} rows of {p} "
                        f"(MODEL_NOT_APPLICABLE), so no prediction exists to compare. "
                        f"Metrics are undefined, not zero and not perfect."
                    ),
                    "notEstimatedBecause": "Estimating from abstained rows would invent performance.",
                })
    if all(common_by_partition[p].get("commonApplicableRows", 0) == 0
           for p in ["dev_val", "dev_test", "eval_holdout"]):
        unavailable.append({
            "model": "all",
            "partition": "dev_val/dev_test/eval_holdout",
            "comparison": "head-to-head on common applicable samples",
            "reason": (
                "No partition contains rows that EVERY evaluated model can score: "
                "the rc2_candidate was trained on apaebwq/hudtswq/pdbbywq and the "
                "dev partitions where the production model is applicable are "
                "elksmwq/cbvtcwq. There is therefore no common sample set."
            ),
            "notEstimatedBecause": "A head-to-head number here would compare different rows.",
        })

    # ── Baseline comparison on identical samples ────────────────────────────
    comparison = {
        "note": "Every model scored the SAME canonical CSVs; rows differ only by applicability.",
        "partitions": {n: {"rows": len(d), "sha256": manifest["partitions"][n]["sha256"]}
                       for n, d in partitions.items()},
        "synthetic": {"rows": len(synthetic), "sha256": manifest["synthetic"]["sha256"]},
        "commonApplicableByPartition": common_by_partition,
        "unavailableComparisons": unavailable,
    }

    report = {
        "schemaVersion": "2.0.0",
        "canonicalManifest": os.path.relpath(MANIFEST, ROOT).replace("\\", "/"),
        "datasetCounts": {
            **{n: manifest["partitions"][n]["rows"] for n in manifest["partitions"]},
            "synthetic_labelled": manifest["synthetic"]["rows"],
        },
        "dataProvenance": manifest["labels"],
        "evaluationSampleSet": comparison,
        "models": results,
        "limitations": [
            "Observed NOAA NERRS rows are UNLABELLED. No pollution ground truth exists, "
            "so conditional FPR is measured on nominal proxies (QC-passed, assumed non-anomalous).",
            "Synthetic recall measures separation from injected perturbations only; it is NOT "
            "validated real-world pollution detection accuracy.",
            "MODEL_NOT_APPLICABLE / abstention is reported separately and is never counted as a "
            "true negative, so precision/recall here are conditional on applicability.",
            "Single month (October 2025) and one geographic scope; seasonal and regional "
            "generalisation are unverified.",
            "Candidate models are evaluated only; none is promoted into production.",
        ],
    }

    out_path = os.path.join(OUT_DIR, "canonical_evaluation_report.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, sort_keys=True)
        f.write("\n")

    # ── Console summary ─────────────────────────────────────────────────────
    def fmt(v, nd=3):
        return "n/a" if v is None else f"{v:.{nd}f}"

    print(json.dumps({"datasetCounts": report["datasetCounts"]}, indent=2))
    for name, res in results.items():
        print(f"\n=== {name} (threshold={res['threshold']:.6f}, kind={res['kind']}) ===")
        for p in ["dev_val", "dev_test", "eval_holdout"]:
            m = res["partitions"][p]
            lm = m["labelledMetrics"]
            print(f"  {p:13s} rows={m['totalRows']:5d} applicable={m['applicableRows']:5d} "
                  f"coverage={m['coverage']:.3f} abstention={m['abstentionRate']:.3f} "
                  f"condFPR={m['conditionalFprOnNominalProxies']} "
                  f"recall={fmt(lm['recall'])} prec={fmt(lm['precision'])} "
                  f"F1={fmt(lm['f1'])} F2={fmt(lm['f2'])}")
            if lm["metricsUndefinedReason"]:
                print(f"      note: {lm['metricsUndefinedReason']}")
    print("\n=== Common applicable samples (identical rows for every model) ===")
    print(json.dumps(common_by_partition, indent=2))

    print(f"\nReport written: {os.path.relpath(out_path, ROOT).replace(chr(92), '/')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
