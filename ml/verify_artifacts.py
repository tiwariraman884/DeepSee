"""Model ***REMOVED*** dataset provenance and artifact-compatibility check.

Reads what is actually on disk and prints it. It does not retrain anything and it
does not assert a performance number: it reports the facts a validation report is
allowed to rely on.

Usage:  python verify_artifacts.py
Exit:   0 when every required artifact loads on this interpreter, 1 otherwise.
"""
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
FEATURES = ["temperature", "ph", "salinity", "oxygen", "turbidity"]
REQUIRED = ["anomaly_model.pkl", "ocean_sensor_data.csv", "anomaly_validation_metrics.json"]

failures = []


def sha256(path: str, n: int = 32) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()[:n]


def main() -> int:
    print("=" * 66)
    print("DeepSea ML — artifact provenance & compatibility")
    print("=" * 66)

    for name in REQUIRED:
        path = os.path.join(HERE, name)
        if os.path.exists(path):
            print(f"[ok]   {name:<34} {os.path.getsize(path):>10} bytes  sha256={sha256(path)}")
        else:
            print(f"[FAIL] {name:<34} MISSING")
            failures.append(f"{name} missing")

    if failures:
        return 1

    import sklearn
    import numpy
    import pandas
    import joblib

    print("-" * 66)
    print(f"python        : {sys.version.split()[0]}")
    print(f"scikit-learn  : {sklearn.__version__}")
    print(f"numpy         : {numpy.__version__}")
    print(f"pandas        : {pandas.__version__}")
    print(f"joblib        : {joblib.__version__}")

    # ── Model load ***REMOVED*** schema ───────────────────────────────────────────────────
    try:
        model = joblib.load(os.path.join(HERE, "anomaly_model.pkl"))
    except Exception as exc:  # noqa: BLE001 - report, do not traceback
        print(f"[FAIL] anomaly_model.pkl did not load: {exc}")
        return 1

    print("-" * 66)
    print(f"model class   : {type(model).__name__}")
    print(f"n_estimators  : {getattr(model, 'n_estimators', 'n/a')}")
    print(f"contamination : {getattr(model, 'contamination', 'n/a')}")
    names = getattr(model, "feature_names_in_", None)
    names = [str(n) for n in names] if names is not None else []
    print(f"feature names : {names}")
    if names and names != FEATURES:
        print("[FAIL] feature order in the artifact does not match predict_server.py FEATURE_ORDER")
        failures.append("feature order mismatch")

    # A prediction must actually run — loading is not the same as working.
    try:
        frame = pandas.DataFrame([[3.1, 8.05, 34.5, 5.2, 0.4], [3.1, 5.8, 34.5, 1.5, 18.0]], columns=FEATURES)
        labels = model.predict(frame)
        scores = model.score_samples(frame)
        print(f"smoke predict : labels={labels.tolist()} scores={[round(float(s), 4) for s in scores]}")
    except Exception as exc:  # noqa: BLE001
        print(f"[FAIL] predict() raised: {exc}")
        failures.append("predict failed")

    scaler_path = os.path.join(HERE, "anomaly_scaler.pkl")
    print(f"scaler        : {'present' if os.path.exists(scaler_path) else 'absent (model consumes raw features)'}")

    # ── Training dataset provenance ───────────────────────────────────────────
    df = pandas.read_csv(os.path.join(HERE, "ocean_sensor_data.csv"))
    print("-" * 66)
    print(f"dataset rows  : {len(df)}")
    print(f"dataset cols  : {list(df.columns)}")
    if "is_anomaly" in df.columns:
        counts = df["is_anomaly"].value_counts().to_dict()
        print(f"label counts  : {counts}")
        print("PROVENANCE    : SYNTHETIC — produced by ml/generate_dataset.py using")
        print("                random.uniform() over hand-chosen ranges. Not measured")
        print("                ocean data. It cannot support a real-world claim;")
        print("                it only defines the 'normal' distribution the model learned.")

    # ── Published metrics file must agree with the evaluation script ─────────
    with open(os.path.join(HERE, "anomaly_validation_metrics.json"), encoding="utf-8") as fh:
        published = json.load(fh)
    print("-" * 66)
    print(f"metrics file  : {published.get('evaluationType')} generated {published.get('generatedAt')}")
    print(f"  precision={published.get('precision')} recall={published.get('recall')} f1={published.get('f1')}")
    print(f"  fpr={published.get('falsePositiveRate')} fnr={published.get('falseNegativeRate')}")
    print("  Re-run ***REMOVED***python evaluate_anomaly.py***REMOVED*** to confirm these are reproducible.")

    print("=" * 66)
    if failures:
        print(f"RESULT: FAIL ({len(failures)} problem(s): {', '.join(failures)})")
        return 1
    print("RESULT: PASS — required artifacts load and predict on this interpreter.")
    print("NOTE: a PASS means the artifact works. It says nothing about real-world accuracy.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
