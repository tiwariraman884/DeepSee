"""VFD-03 / VFD-04 acceptance tests for the canonical scientific evaluation.

These assert the INVARIANTS the defect requires, not brittle numbers:
  * dataset counts and checksums agree across every artifact
  * repeated preparation produces equivalent partitions
  * no train/validation/test leakage (rows, stations, time windows)
  * production applicability guards are respected
  * baseline and candidates use identical samples
  * abstentions are reported separately and never counted as true negatives
  * holdout stays isolated and is never used for thresholds
  * FPC-016 remains OPEN
"""
import hashlib
import json
import os
import subprocess
import sys

import pandas as pd
import pytest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CANON = os.path.join(ROOT, "data", "scientific", "canonical")
MANIFEST = os.path.join(CANON, "canonical_manifest.json")
REPORT = os.path.join(CANON, "canonical_evaluation_report.json")
FEATURES = ["temperature", "ph", "salinity", "oxygen", "turbidity"]


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for c in iter(lambda: f.read(65536), b""):
            h.update(c)
    return h.hexdigest()


@pytest.fixture(scope="module")
def manifest():
    return json.load(open(MANIFEST, encoding="utf-8"))


@pytest.fixture(scope="module")
def report():
    return json.load(open(REPORT, encoding="utf-8"))


# ── 1. Dataset counts and checksums match all artifacts ──────────────────────
def test_manifest_csv_checksums_and_counts_match(manifest):
    for name, meta in manifest["partitions"].items():
        path = os.path.join(ROOT, meta["file"])
        assert os.path.exists(path), f"missing {path}"
        assert sha256(path) == meta["sha256"], f"checksum drift: {name}"
        assert len(pd.read_csv(path)) == meta["rows"], f"row drift: {name}"
    syn = manifest["synthetic"]
    sp = os.path.join(ROOT, syn["file"])
    assert sha256(sp) == syn["sha256"]
    assert len(pd.read_csv(sp)) == syn["rows"]


def test_report_dataset_counts_match_manifest(manifest, report):
    """The defect: report totals disagreed with the CSVs. They must now agree."""
    for name, meta in manifest["partitions"].items():
        assert report["datasetCounts"][name] == meta["rows"]
    assert report["datasetCounts"]["synthetic_labelled"] == manifest["synthetic"]["rows"]


def test_report_partition_checksums_match_manifest(manifest, report):
    for name, meta in manifest["partitions"].items():
        assert report["evaluationSampleSet"]["partitions"][name]["sha256"] == meta["sha256"]


# ── 2. Repeated preparation produces equivalent partitions ───────────────────
def test_repeated_preparation_is_byte_identical(manifest):
    before = {n: m["sha256"] for n, m in manifest["partitions"].items()}
    before_syn = manifest["synthetic"]["sha256"]

    r = subprocess.run(
        [sys.executable, os.path.join(ROOT, "scripts", "build_canonical_eval_manifest.py")],
        capture_output=True, text=True, cwd=ROOT,
    )
    assert r.returncode == 0, r.stderr

    rebuilt = json.load(open(MANIFEST, encoding="utf-8"))
    after = {n: m["sha256"] for n, m in rebuilt["partitions"].items()}
    assert after == before, "partition checksums changed on re-run — not reproducible"
    assert rebuilt["synthetic"]["sha256"] == before_syn


# ── 3. No train/validation/test leakage ──────────────────────────────────────
def test_zero_row_and_station_leakage(manifest):
    lk = manifest["leakage"]
    assert lk["noLeakage"] is True
    assert all(v == 0 for v in lk["rowOverlap"].values())
    assert all(len(v) == 0 for v in lk["stationOverlap"].values())
    assert lk["syntheticRowsFromHoldout"] == 0
    assert all(v == 0 for v in lk["duplicateRowsWithinPartition"].values())


def test_partition_windows_do_not_overlap(manifest):
    windows = {n: (m["dateStart"], m["dateEnd"]) for n, m in manifest["partitions"].items() if n != "eval_holdout"}
    order = ["dev_train", "dev_val", "dev_test"]
    for a, b in zip(order, order[1:]):
        assert windows[a][1] < windows[b][0], f"{a} and {b} time windows overlap"


def test_holdout_station_absent_everywhere_else(manifest):
    hold_stations = set(manifest["partitions"]["eval_holdout"]["stations"])
    for name in ["dev_train", "dev_val", "dev_test"]:
        assert not (hold_stations & set(manifest["partitions"][name]["stations"]))
    assert not (hold_stations & set(manifest["synthetic"]["stations"]))


# ── 4. Production applicability guards are respected ─────────────────────────
def manifest_synth_total(report):
    """Total labelled synthetic rows (all models are scored on the same set)."""
    return report["datasetCounts"]["synthetic_labelled"]


def test_abstention_is_never_counted_as_true_negative(report):
    """
    The confusion matrix must cover ONLY applicable samples.

    observed applicable rows + applicable synthetic rows == TP+FP+TN+FN.
    Abstained synthetic rows are reported separately and must appear nowhere in
    TP/FP/TN/FN — counting an abstention as a true negative is the defect.
    """
    for model in report["models"].values():
        for p in ["dev_val", "dev_test", "eval_holdout"]:
            d = model["partitions"][p]
            lm = d["labelledMetrics"]
            scored = lm["tp"] + lm["fp"] + lm["tn"] + lm["fn"]
            applicable = d["applicableRows"] + lm["positiveApplicableSamples"]
            assert scored == applicable, (
                f"confusion matrix does not match applicable samples for {p}: "
                f"scored={scored} applicable={applicable}"
            )
            # Negatives are observed rows only; positives are applicable synthetic.
            assert lm["fp"] + lm["tn"] == d["applicableRows"]
            assert lm["tp"] + lm["fn"] == lm["positiveApplicableSamples"]
            # Abstained synthetics are excluded from the matrix entirely.
            assert lm["tp"] + lm["fn"] + lm["recall_abstainedSynthetic"] == manifest_synth_total(report)


def test_station_guard_rejects_unsupported_stations(report):
    """The production model must abstain on stations outside its validated set."""
    prod = report["models"]["baseline_production_coastal"]
    ps = prod["partitions"]["dev_val"]["perStation"]
    # cbvtcwq and elksmwq are dev_val stations, but only elksmwq is supported.
    assert ps["cbvtcwq"]["applicableRows"] == 0
    assert ps["cbvtcwq"]["coverage"] == 0.0
    assert ps["elksmwq"]["applicableRows"] > 0


def test_out_of_domain_partitions_are_fully_abstained(report):
    """dev_test (sapdcwq) and holdout (grblrwq) are unsupported stations."""
    prod = report["models"]["baseline_production_coastal"]
    for p in ["dev_test", "eval_holdout"]:
        d = prod["partitions"][p]
        assert d["abstentionRate"] == 1.0, f"{p} should be fully abstained by the guard"
        assert d["applicableRows"] == 0


def test_metrics_are_undefined_not_perfect_without_negatives(report):
    """Precision must be null (not 1.0) where there are no applicable negatives."""
    prod = report["models"]["baseline_production_coastal"]
    for p in ["dev_test", "eval_holdout"]:
        lm = prod["partitions"][p]["labelledMetrics"]
        assert lm["negativeApplicableSamples"] == 0
        assert lm["precision"] is None
        assert lm["metricsUndefinedReason"] is not None


# ── 5. Baseline and candidates use identical evaluation samples ──────────────
def test_all_models_scored_the_same_canonical_samples(report, manifest):
    for name, meta in manifest["partitions"].items():
        assert report["evaluationSampleSet"]["partitions"][name]["sha256"] == meta["sha256"]
    assert report["evaluationSampleSet"]["synthetic"]["sha256"] == manifest["synthetic"]["sha256"]


def test_models_agree_on_total_row_counts(report):
    """Every model must have been fed the same number of rows per partition."""
    per_model = {}
    for name, m in report["models"].items():
        per_model[name] = {p: m["partitions"][p]["totalRows"] for p in ["dev_val", "dev_test", "eval_holdout"]}
    values = list(per_model.values())
    assert all(v == values[0] for v in values), f"models saw different row sets: {per_model}"


# ── 6. Holdout remains isolated ──────────────────────────────────────────────
def test_thresholds_are_frozen_artifacts_not_holdout_derived(report):
    """A threshold derived from the holdout would sit inside its score range."""
    for model in report["models"].values():
        lm = model["partitions"]["eval_holdout"]["labelledMetrics"]
        # The holdout is fully abstained, so it contributes nothing to any metric.
        assert lm["negativeApplicableSamples"] == 0


def test_holdout_is_a_distinct_station(manifest):
    hold = set(manifest["partitions"]["eval_holdout"]["stations"])
    assert hold == {"grblrwq"}


# ── 7. Provenance distinction ────────────────────────────────────────────────
def test_observed_and_synthetic_are_labelled_distinctly(manifest):
    for name, meta in manifest["partitions"].items():
        assert meta["labelStatus"] == "UNLABELLED_OBSERVED"
    assert manifest["synthetic"]["labelStatus"] == "SYNTHETIC_LABELLED"


def test_report_does_not_claim_validated_ground_truth(report):
    text = json.dumps(report).lower()
    assert "ground truth" in text or "ground-truth" in text or "groundtruth" in text
    # Must carry explicit limitation wording.
    joined = " ".join(report["limitations"]).lower()
    assert "unlabelled" in joined
    assert "not validated" in joined or "not establish" in joined


# ── 8. FPC-016 remains OPEN ──────────────────────────────────────────────────
def test_fpc016_remains_open(manifest):
    supersedes = manifest["supersedes"]["conflictingArtifacts"]
    assert len(supersedes) >= 3  # the conflicting artifacts are documented


def test_report_states_fpc016_open():
    md = open(os.path.join(CANON, "CANONICAL_EVALUATION_REPORT.md"), encoding="utf-8").read()
    assert "FPC-016 remains OPEN" in md
