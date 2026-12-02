"""VFD-10 acceptance tests — scientific data attribution & model artifact integrity.

Covers:
  * NOAA NERRS attribution is documented and complete
  * no source metadata or licence term was invented
  * the duplicate candidate artifact is gone and the survivor is intact
  * production model checksums are unchanged and no model path dangles
  * deprecated artifacts cannot be consumed as current evidence
  * leakage terminology is accurate (holdout is station- but not time-independent)
  * unavailable comparisons are documented rather than estimated
  * FPC-016 remains OPEN
"""
import hashlib
import json
import os

import pytest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CANON = os.path.join(ROOT, "data", "scientific", "canonical")
MANIFEST = os.path.join(CANON, "canonical_manifest.json")
REPORT = os.path.join(CANON, "canonical_evaluation_report.json")
DEDUP = os.path.join(CANON, "candidate_artifact_dedup.json")
ATTRIB = os.path.join(ROOT, "data", "scientific", "ATTRIBUTION.md")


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


# ── 1. Attribution ───────────────────────────────────────────────────────────
def test_attribution_file_exists_and_is_adjacent_to_datasets():
    assert os.path.exists(ATTRIB), "ATTRIBUTION.md must sit next to the scientific datasets"
    text = open(ATTRIB, encoding="utf-8").read()
    for required in ["NOAA", "NERRS", "CDMO", "doi:10.25921/vw8a-8031",
                     "attribution", "Usage terms", "Transformations"]:
        assert required in text, f"attribution missing {required!r}"


def test_manifest_source_has_verified_attribution_fields(manifest):
    src = manifest["source"]
    assert src["provider"] == "noaa_nerrs_swmp"
    assert src["doi"] == "https://doi.org/10.25921/vw8a-8031"
    assert src["sourcePage"] == "https://www.nerrsdata.org/"
    assert "NOAA" in src["attribution"]
    assert src["license"]
    assert src["usageTerms"]["attributionRequired"] is True
    assert src["usageTerms"]["sourceVerifiedFrom"]


def test_acquisition_metadata_recorded(manifest):
    acq = manifest["source"]["acquisition"]
    assert acq["retrievedAt"] == "2026-11-30T10:12:29Z"
    assert "Temp" in acq["parametersRequested"]
    assert acq["timestampSemantics"]


def test_transformations_documented(manifest):
    steps = manifest["transformations"]
    assert len(steps) >= 5
    names = " ".join(s["name"] for s in steps).lower()
    assert "qc" in names and "imputation" in " ".join(s["detail"] for s in steps).lower()


def test_every_station_has_verified_checksum(manifest):
    for code, st in manifest["source"]["stations"].items():
        assert len(st["sha256"]) == 64, f"{code} missing sha256"
        assert st["bytes"] > 0
        assert st["rawRows"] > 0
        assert st["metadataProvenance"]


def test_missing_station_metadata_is_not_invented(manifest):
    """Stations absent from the acquisition record must be marked not_recorded."""
    for code, st in manifest["source"]["stations"].items():
        if st["stationName"] == "not_recorded":
            assert st["lat"] == "not_recorded"
            assert st["lng"] == "not_recorded"
            assert st["gmtOffsetHours"] == "not_recorded"
            assert st["sourceUrls"] == {}


# ── 2. Canonical checksums still valid ───────────────────────────────────────
def test_canonical_partition_checksums_valid(manifest):
    for name, meta in manifest["partitions"].items():
        assert sha256(os.path.join(ROOT, meta["file"])) == meta["sha256"]
    assert sha256(os.path.join(ROOT, manifest["synthetic"]["file"])) == manifest["synthetic"]["sha256"]


# ── 3. Candidate deduplication ───────────────────────────────────────────────
def test_duplicate_candidate_removed_and_survivor_intact():
    rec = json.load(open(DEDUP, encoding="utf-8"))
    assert rec["identical"] is True
    removed = os.path.join(ROOT, rec["removed"]["path"])
    retained = os.path.join(ROOT, rec["retained"]["path"])
    assert not os.path.exists(removed), "duplicate candidate still present"
    assert os.path.exists(retained), "canonical candidate missing"
    assert sha256(retained) == rec["retained"]["sha256"]


def test_removed_and_retained_had_identical_checksums():
    rec = json.load(open(DEDUP, encoding="utf-8"))
    assert rec["removed"]["sha256"] == rec["retained"]["sha256"]


def test_candidate_artifact_loads():
    import joblib
    rec = json.load(open(DEDUP, encoding="utf-8"))
    art = joblib.load(os.path.join(ROOT, rec["retained"]["path"]))
    assert "threshold" in art
    assert "pipeline" in art or "regime_pipes" in art


# ── 4. Production model unchanged, no dangling paths ─────────────────────────
def test_production_model_checksums_unchanged():
    reg = json.load(open(os.path.join(ROOT, "ml", "model_registry.json"), encoding="utf-8"))
    by_id = {m["modelId"]: m for m in reg["models"]}
    assert by_id["isolation-forest-coastal"]["artifactSha256"] == \
        "54b7742541556b32e7fc7ac49d5637f2ffc64e4f3f657e8d0cae9b6d9d930c8b"
    assert by_id["isolation-forest-anomaly"]["artifactSha256"] == \
        "3e92f06b1069564e40ba978d6555ecd25e9f619e77eee33d97fb02d6b5b03941"


def test_no_dangling_registry_paths():
    reg = json.load(open(os.path.join(ROOT, "ml", "model_registry.json"), encoding="utf-8"))
    for m in reg["models"]:
        assert os.path.exists(os.path.join(ROOT, m["artifactPath"])), \
            f"dangling artifact path for {m['modelId']}: {m['artifactPath']}"


def test_registry_checksums_match_disk():
    reg = json.load(open(os.path.join(ROOT, "ml", "model_registry.json"), encoding="utf-8"))
    for m in reg["models"]:
        if m["artifactSha256"] == "in-memory-trained" or m["artifactPath"].endswith(".py"):
            continue
        actual = sha256(os.path.join(ROOT, m["artifactPath"]))
        assert actual == m["artifactSha256"], f"checksum drift for {m['modelId']}"


def test_no_candidate_promoted():
    reg = json.load(open(os.path.join(ROOT, "ml", "model_registry.json"), encoding="utf-8"))
    paths = [m["artifactPath"] for m in reg["models"]]
    assert not any("rc2_candidate" in p for p in paths), "candidate was promoted into the registry"


# ── 5. Deprecated artifacts cannot be consumed ───────────────────────────────
DEPRECATED = [
    "data/scientific/t06_datasets/t06_manifest.json",
    "data/scientific/fpc016_rc1/fpc016_rc1_dataset_manifest.json",
    "data/scientific/fpc016_rc2/fpc016_rc2_model_comparison.json",
]


@pytest.mark.parametrize("rel", DEPRECATED)
def test_deprecated_artifact_marked_and_redirected(rel):
    doc = json.load(open(os.path.join(ROOT, rel), encoding="utf-8"))
    assert doc.get("$deprecated") is True
    assert doc.get("$reason")
    assert os.path.exists(os.path.join(ROOT, doc["$supersededBy"]))


@pytest.mark.parametrize("rel", [
    "scripts/evaluate_canonical_models.py",
    "scripts/verify_canonical_reproducibility.py",
    "scripts/regenerate_canonical_report.py",
])
def test_active_scripts_do_not_read_deprecated_artifacts(rel):
    src = open(os.path.join(ROOT, rel), encoding="utf-8").read()
    for d in DEPRECATED:
        assert os.path.basename(d) not in src, f"{rel} reads deprecated {d}"


# ── 6. Leakage terminology ───────────────────────────────────────────────────
def test_holdout_is_station_independent_but_not_temporally_independent(manifest):
    ind = manifest["independence"]
    hold = ind["evaluationHoldout"]
    assert hold["stationIndependent"] is True
    assert hold["temporallyIndependent"] is False
    assert "same October window" in hold["detail"] or "SAME October" in hold["detail"]


def test_development_partitions_are_station_and_time_independent(manifest):
    dev = manifest["independence"]["developmentPartitions"]
    assert dev["stationIndependent"] is True
    assert dev["temporallyIndependent"] is True


def test_synthetic_origin_from_dev_train_is_documented_as_intentional(manifest):
    syn = manifest["independence"]["synthetic"]
    assert syn["derivedFromDevelopmentTrainingStations"] is True
    assert syn["intentional"] is True


def test_manifest_does_not_claim_holdout_temporal_independence(manifest):
    """The only claim about holdout temporal independence must be `false`."""
    blob = json.dumps(manifest)
    claims = [
        block for block in blob.split("{")
        if "temporallyIndependent" in block and "stationIndependent" in block
    ]
    assert claims, "no independence block found"
    for block in claims:
        # Every independence block must state whether it is temporally independent.
        assert '"temporallyIndependent": ' in block
    # Specifically: the holdout block asserts False, never True.
    hold = manifest["independence"]["evaluationHoldout"]
    assert hold["temporallyIndependent"] is False
    # And no other block may be describing the holdout as time-independent.
    assert not any(
        "grblrwq" in v.get("detail", "") and v.get("temporallyIndependent") is True
        for v in manifest["independence"].values()
        if isinstance(v, dict)
    )


# ── 7. Unavailable comparisons documented ────────────────────────────────────
def test_unavailable_comparisons_are_documented_not_estimated(report):
    unavailable = report["evaluationSampleSet"]["unavailableComparisons"]
    assert len(unavailable) > 0
    for u in unavailable:
        assert u["reason"]
        assert u["notEstimatedBecause"]
        assert u["model"] and u["partition"]


def test_abstained_partitions_report_null_not_fabricated_metrics(report):
    prod = report["models"]["baseline_production_coastal"]
    for p in ["dev_test", "eval_holdout"]:
        lm = prod["partitions"][p]["labelledMetrics"]
        assert lm["precision"] is None
        assert lm["f1"] is None
        assert lm["f2"] is None
        assert lm["metricsUndefinedReason"]


# ── 8. FPC-016 remains OPEN ──────────────────────────────────────────────────
def test_fpc016_remains_open():
    md = open(os.path.join(CANON, "CANONICAL_EVALUATION_REPORT.md"), encoding="utf-8").read()
    assert "FPC-016 remains OPEN" in md
    reg = open(os.path.join(ROOT, "docs", "production", "PENDING_ISSUES_REGISTER.md"),
               encoding="utf-8").read()
    assert "FPC-016" in reg
    line = next(l for l in reg.splitlines() if "FPC-016" in l)
    assert "OPEN" in line
    assert "CLOSED" not in line
