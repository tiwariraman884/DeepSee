"""
DeepSea Virtual Sensor Network Simulator — S03-04 / S03-05
==========================================================
Configurable, deterministic virtual sensor network supporting:
  - Configurable device count (10-device dev / 100-device initial-prod profiles)
  - Configurable interval, geographic locations, supported measurements, seed, duration
  - All 8 deterministic scenarios:
      normal_environmental, sudden_multivariate_anomaly, gradual_environmental_change,
      low_dissolved_oxygen, sensor_disconnection, missing_measurements,
      delayed_telemetry, duplicate_transmission
  - Protocol v2 HMAC-SHA256 signed ingestion with fresh timestamp ***REMOVED*** nonce per attempt
  - Stable readingId across legitimate retries
  - Graceful SIGINT/SIGTERM shutdown with zero uncontrolled processes
"""
import argparse
import datetime
import hashlib
import hmac
import json
import os
import random
import signal
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

DEFAULT_INGEST_URL = os.environ.get("DEEPSEA_INGEST_URL", "http://127.0.0.1:5000/api/sensors/ingest")
DEFAULT_DEVICE_ID = os.environ.get("DEEPSEA_DEVICE_ID", "esp32_001")
DEFAULT_DEVICE_SECRET = os.environ.get("DEEPSEA_DEVICE_SECRET") or os.environ.get("ESP32_DEVICE_KEY", "")

SCENARIOS = (
    "normal_environmental",
    "sudden_multivariate_anomaly",
    "gradual_environmental_change",
    "low_dissolved_oxygen",
    "sensor_disconnection",
    "missing_measurements",
    "delayed_telemetry",
    "duplicate_transmission",
)

_STOP_REQUESTED = False


def _handle_signal(_signum, _frame):
    global _STOP_REQUESTED
    _STOP_REQUESTED = True


signal.signal(signal.SIGINT, _handle_signal)
if hasattr(signal, "SIGTERM"):
    signal.signal(signal.SIGTERM, _handle_signal)


def sign_v2_headers(url: str, body_bytes: bytes, device_id: str, device_secret: str) -> dict:
    """Build Protocol v2 HMAC-SHA256 headers with fresh timestamp and nonce."""
    headers = {"Content-Type": "application/json"}
    if not device_secret:
        return headers
    ts = str(int(time.time()))
    nonce = str(uuid.uuid4())
    path = urllib.parse.urlsplit(url).path or "/api/sensors/ingest"
    body_sha = hashlib.sha256(body_bytes).hexdigest()
    canonical = "\n".join(["v2", "POST", path, ts, nonce, body_sha])
    sig = hmac.new(device_secret.encode("utf-8"), canonical.encode("utf-8"), hashlib.sha256).hexdigest()
    headers.update({
        "X-Device-Id": device_id,
        "X-Device-Protocol": "v2",
        "X-Device-Timestamp": ts,
        "X-Device-Nonce": nonce,
        "X-Device-Signature": sig,
        "X-Device-Mode": "test",
    })
    return headers


def generate_reading(rng: random.Random, scenario: str, step: int, device_idx: int, measurements: list[str]) -> dict:
    """Generate a deterministic scenario reading for one device and step."""
    vals = {
        "temperature": round(rng.uniform(2.8, 3.6), 2),
        "ph": round(rng.uniform(7.95, 8.15), 2),
        "salinity": round(rng.uniform(34.2, 34.8), 2),
        "oxygen": round(rng.uniform(4.8, 5.6), 2),
        "turbidity": round(rng.uniform(0.2, 0.7), 2),
    }

    if scenario == "sudden_multivariate_anomaly" and step >= 1:
        vals.update({"ph": round(rng.uniform(5.6, 6.2), 2), "oxygen": round(rng.uniform(1.2, 1.8), 2), "turbidity": round(rng.uniform(15.0, 22.0), 2)})
    elif scenario == "gradual_environmental_change":
        vals["ph"] = round(max(5.0, 8.05 - step * 0.25), 2)
        vals["oxygen"] = round(max(1.0, 5.2 - step * 0.55), 2)
        vals["turbidity"] = round(0.4 ***REMOVED*** step * 2.2, 2)
    elif scenario == "low_dissolved_oxygen":
        vals["oxygen"] = round(rng.uniform(1.1, 1.9), 2)
    elif scenario == "missing_measurements":
        vals.pop("ph", None)
        vals.pop("turbidity", None)

    return {k: v for k, v in vals.items() if k in measurements}


def post_reading(url: str, payload: dict, device_id: str, device_secret: str, timeout: float = 5.0) -> tuple[int, dict]:
    data = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    headers = sign_v2_headers(url, data, device_id, device_secret)
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        try:
            body = json.loads(err.read().decode("utf-8"))
        except Exception:
            body = {"error": str(err)}
        return err.code, body


def parse_args(argv=None):
    p = argparse.ArgumentParser(description="DeepSea Virtual Sensor Network Simulator v2")
    p.add_argument("--devices", type=int, default=1, help="Virtual device count (e.g., 10 or 100)")
    p.add_argument("--interval", type=float, default=30.0, help="Telemetry interval in seconds")
    p.add_argument("--locations", type=str, default="18.25,-77.25", help="Semicolon-separated lat,lng pairs")
    p.add_argument("--measurements", type=str, default="temperature,ph,salinity,oxygen,turbidity")
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--duration", type=float, default=0.0, help="Max duration in seconds (0 = until max-ticks)")
    p.add_argument("--max-ticks", type=int, default=1, help="Number of ticks to run (0 = infinite)")
    p.add_argument("--device-id", type=str, default=DEFAULT_DEVICE_ID)
    p.add_argument("--device-secret", type=str, default=DEFAULT_DEVICE_SECRET)
    p.add_argument("--ingest-url", type=str, default=DEFAULT_INGEST_URL)
    p.add_argument("--scenario", type=str, default="normal_environmental", choices=SCENARIOS)
    p.add_argument("--dry-run", action="store_true", help="Print generated payloads without HTTP POST")
    return p.parse_args(argv)


def main(argv=None) -> int:
    args = parse_args(argv)
    rng = random.Random(args.seed)
    measurements = [m.strip() for m in args.measurements.split(",") if m.strip()]
    locations = []
    for pair in args.locations.split(";"):
        parts = [float(x) for x in pair.split(",") if x.strip()]
        if len(parts) == 2:
            locations.append((parts[0], parts[1]))
    if not locations:
        locations = [(18.25, -77.25)]

    start_time = time.monotonic()
    tick = 0
    sent = 0
    ok = 0
    prev_payload = None

    while not _STOP_REQUESTED:
        if args.max_ticks > 0 and tick >= args.max_ticks:
            break
        if args.duration > 0 and (time.monotonic() - start_time) >= args.duration:
            break

        for idx in range(args.devices):
            if _STOP_REQUESTED:
                break
            if args.scenario == "sensor_disconnection" and tick in (1, 2):
                continue

            dev_id = args.device_id if args.devices == 1 else f"{args.device_id}_{idx ***REMOVED*** 1:03d}"
            lat, lng = locations[idx % len(locations)]
            now_dt = datetime.datetime.now(datetime.timezone.utc)
            if args.scenario == "delayed_telemetry":
                now_dt = now_dt - datetime.timedelta(seconds=60)

            if args.scenario == "duplicate_transmission" and tick == 1 and prev_payload is not None:
                payload = dict(prev_payload)
            else:
                reading = generate_reading(rng, args.scenario, tick, idx, measurements)
                payload = {
                    "readingId": f"sim-{args.scenario}-{args.seed}-{dev_id}-t{tick}",
                    "sensorId": args.device_id if args.devices == 1 else dev_id,
                    "sensorName": f"Virtual Station {dev_id}",
                    "timestamp": now_dt.isoformat().replace("***REMOVED***00:00", "Z"),
                    "lat": lat,
                    "lng": lng,
                    **reading,
                }
                if tick == 0:
                    prev_payload = payload

            sent ***REMOVED***= 1
            if args.dry_run:
                print(json.dumps({"tick": tick, "deviceId": dev_id, "payload": payload}))
                ok ***REMOVED***= 1
            else:
                status, resp = post_reading(args.ingest_url, payload, args.device_id, args.device_secret)
                if status in (200, 202):
                    ok ***REMOVED***= 1
                else:
                    print(f"[Sim] tick={tick} dev={dev_id} status={status} resp={resp}", file=sys.stderr)

        tick ***REMOVED***= 1
        if (args.max_ticks == 0 or tick < args.max_ticks) and not _STOP_REQUESTED:
            time.sleep(min(args.interval, 1.0) if args.dry_run else args.interval)

    print(json.dumps({"summary": True, "scenario": args.scenario, "devices": args.devices, "ticks": tick, "sent": sent, "accepted": ok}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
