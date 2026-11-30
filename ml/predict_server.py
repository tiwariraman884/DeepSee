"""
DeepSea ML Inference Server
============================
Long-running Python process that loads the anomaly model into RAM once at
startup and processes each prediction request from stdin in milliseconds —
no repeated model loading on every request.

Architecture:
  Node.js → stdin (JSON line) → predict_server.py → stdout (JSON line) → Node.js

Protocol: newline-delimited JSON (NDJSON)
  Input:  {"id": "req-1", "temperature": 3.1, "ph": 6.5, "salinity": 34.5, "oxygen": 2.1, "turbidity": 12.0}
  Output: {"id": "req-1", "isAnomaly": true, "score": -0.42, "status": "success", "latency_ms": 0.8}
"""
import sys
import json
import os
import time
import signal
import joblib
import pandas as pd

# ─── Model loading (ONCE at startup, then stays in RAM) ──────────────────────
MODEL_PATH = os.path.join(os.path.dirname(__file__), "anomaly_model.pkl")
SCALER_PATH = os.path.join(os.path.dirname(__file__), "anomaly_scaler.pkl")
COASTAL_MODEL_PATH = os.path.join(os.path.dirname(__file__), "coastal_anomaly_model.pkl")

def load_model():
    """Load baseline and optional coastal anomaly models into RAM once at startup."""
    model = joblib.load(MODEL_PATH)
    scaler = None
    if os.path.exists(SCALER_PATH):
        scaler = joblib.load(SCALER_PATH)
    coastal = None
    if os.path.exists(COASTAL_MODEL_PATH):
        coastal = joblib.load(COASTAL_MODEL_PATH)
    sys.stderr.write(f"[ML-SERVER] Model loaded into RAM: {MODEL_PATH} (coastal={'yes' if coastal else 'no'})\n")
    sys.stderr.flush()
    return model, scaler, coastal

# ─── Feature extraction ───────────────────────────────────────────────────────
FEATURE_ORDER = ["temperature", "ph", "salinity", "oxygen", "turbidity"]

def extract_features(data: dict) -> pd.DataFrame:
    """Named DataFrame matching the training schema.

    The Isolation Forest was fitted on a pandas DataFrame with these column
    names (ml/train_anomaly_detector.py). Passing an unnamed ndarray triggers
    sklearn's 'X does not have valid feature names' warning on every request
    — the input schema must be identical to the training schema.
    """
    return pd.DataFrame([[data[f] for f in FEATURE_ORDER]], columns=FEATURE_ORDER)

# ─── Domain Applicability & Prediction (in-RAM, sub-millisecond) ──────────────
def _in_deep_ocean_domain(data: dict) -> bool:
    return (
        0.0 <= float(data["temperature"]) <= 16.0
        and 33.0 <= float(data["salinity"]) <= 36.0
        and 0.5 <= float(data["oxygen"]) <= 7.0
        and 0.0 <= float(data["turbidity"]) <= 30.0
        and 4.0 <= float(data["ph"]) <= 9.5
    )

SUPPORTED_COASTAL_STATIONS = {"apaebwq", "elksmwq", "pdbbywq"}
SYNTHETIC_SOURCES = {"synthetic", "demo", "simulation", "simulated", "hardware"}

def _in_coastal_domain(data: dict) -> bool:
    return (
        -2.5 <= float(data["temperature"]) <= 35.0
        and 0.0 <= float(data["salinity"]) <= 40.0
        and 0.0 <= float(data["oxygen"]) <= 20.0
        and 0.0 <= float(data["turbidity"]) <= 500.0
        and 4.0 <= float(data["ph"]) <= 10.0
    )

def _coastal_station_applicable(data: dict) -> bool:
    station = str(data.get("stationCode") or data.get("stationId") or data.get("site_no") or "").strip().lower()
    source = str(data.get("source") or "").strip().lower()
    provider = str(data.get("provider") or "").strip().lower()
    if source in SYNTHETIC_SOURCES and not provider:
        return True
    if station in SUPPORTED_COASTAL_STATIONS and provider in ("", "noaa_nerrs_swmp", "noaa"):
        return True
    if station or provider or source in ("observed", "historical", "replay"):
        return False
    return True

def predict(model, scaler, coastal, data: dict) -> dict:
    t0 = time.perf_counter()
    req_domain = str(data.get("domain") or "auto").lower()
    X = extract_features(data)

    use_coastal = False
    if req_domain == "coastal":
        if coastal is None or not _in_coastal_domain(data) or not _coastal_station_applicable(data):
            return {
                "isAnomaly": False,
                "score": 0.0,
                "status": "not_applicable",
                "applicability": "MODEL_NOT_APPLICABLE",
                "domain": "coastal",
                "modelId": "isolation-forest-coastal",
                "reason": "Input outside validated coastal station coverage (apaebwq, elksmwq, pdbbywq) or domain",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 3),
            }
        use_coastal = True
    elif req_domain == "deep_ocean":
        if not _in_deep_ocean_domain(data):
            return {
                "isAnomaly": False,
                "score": 0.0,
                "status": "not_applicable",
                "applicability": "MODEL_NOT_APPLICABLE",
                "domain": "deep_ocean",
                "modelId": "isolation-forest-anomaly",
                "reason": "Input outside deep-ocean synthetic training domain (temp 0-16C, sal 33-36 PSU)",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 3),
            }
    else:
        if _in_deep_ocean_domain(data):
            use_coastal = False
        elif coastal is not None and _in_coastal_domain(data) and _coastal_station_applicable(data):
            use_coastal = True
        else:
            return {
                "isAnomaly": False,
                "score": 0.0,
                "status": "not_applicable",
                "applicability": "MODEL_NOT_APPLICABLE",
                "domain": "unsupported",
                "modelId": "none",
                "reason": "Input outside supported deep-ocean and coastal estuarine model domains",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 3),
            }

    if use_coastal:
        pipe = coastal["pipeline"]
        th = float(coastal["threshold"])
        score = float(pipe.score_samples(X)[0])
        is_anom = bool(score < th)
        latency = round((time.perf_counter() - t0) * 1000, 3)
        return {
            "isAnomaly": is_anom,
            "score": round(score, 4),
            "status": "success",
            "applicability": "APPLICABLE",
            "domain": "coastal",
            "modelId": "isolation-forest-coastal",
            "modelVersion": str(coastal.get("version", "1.0.0-coastal")),
            "latency_ms": latency,
        }

    if scaler is not None:
        X = scaler.transform(X)
    pred = model.predict(X)[0]           # -1 = anomaly, 1 = normal
    score = float(model.score_samples(X)[0])
    latency = round((time.perf_counter() - t0) * 1000, 3)   # ms
    return {
        "isAnomaly": bool(pred == -1),
        "score": round(score, 4),
        "status": "success",
        "applicability": "APPLICABLE",
        "domain": "deep_ocean",
        "modelId": "isolation-forest-anomaly",
        "modelVersion": "1.0.0",
        "latency_ms": latency
    }

# ─── Main loop (reads NDJSON from stdin, writes NDJSON to stdout) ─────────────
def main():
    sys.stderr.write("[ML-SERVER] Starting DeepSea Inference Server...\n")
    sys.stderr.flush()

    try:
        model, scaler, coastal = load_model()
    except Exception as e:
        sys.stderr.write(f"[ML-SERVER] FATAL: Could not load model: {e}\n")
        sys.stderr.flush()
        sys.exit(1)

    sys.stderr.write("[ML-SERVER] Ready. Waiting for requests on stdin...\n")
    sys.stderr.flush()

    # Signal to Node.js that we are ready
    ready_msg = json.dumps({"type": "ready", "model": os.path.basename(MODEL_PATH), "coastalLoaded": coastal is not None})
    sys.stdout.write(ready_msg ***REMOVED*** "\n")
    sys.stdout.flush()

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue

        req_id = None
        try:
            data = json.loads(line)
            req_id = data.get("id", "unknown")
            result = predict(model, scaler, coastal, data)
            result["id"] = req_id
            result["type"] = "prediction"
            sys.stdout.write(json.dumps(result) ***REMOVED*** "\n")
            sys.stdout.flush()
        except Exception as e:
            err = {"id": req_id, "type": "error", "status": "error", "message": str(e)}
            sys.stdout.write(json.dumps(err) ***REMOVED*** "\n")
            sys.stdout.flush()

if __name__ == "__main__":
    main()
