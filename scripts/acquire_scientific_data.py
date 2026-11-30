#!/usr/bin/env python3
"""
Acquire and profile bounded, reproducible observed scientific datasets for DeepSea Guardian (T05):
1. NOAA NERRS SWMP (CDMO DGES public endpoint) — 3 diverse coastal/estuarine stations, 30 days (2025-10-01..2025-10-30).
2. IFREMER BGC-Argo ERDDAP (ArgoFloats-synthetic-BGC) — bounded profile sample for comparison with Core Argo.

Preserves original timestamps, QAQC flags, SHA-256 checksums, source URLs, and attribution.
Never fabricates missing values or bypasses TLS/access controls (uses OS curl/Schannel for TLS).
"""
import csv
import hashlib
import json
import math
import os
import subprocess
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
NOAA_DIR = os.path.join(ROOT, "data", "scientific", "noaa_nerrs")
SCI_DIR = os.path.join(ROOT, "data", "scientific")

STATIONS = [
    {
        "stationCode": "apaebwq",
        "stationName": "East Bay Bottom",
        "reserveName": "Apalachicola Bay NERR, FL",
        "lat": 29.7858,
        "lng": -84.8752,
        "gmtOffsetHours": -5,
        "swmpStatus": "Primary",
    },
    {
        "stationCode": "elksmwq",
        "stationName": "South Marsh",
        "reserveName": "Elkhorn Slough NERR, CA",
        "lat": 36.8179,
        "lng": -121.7394,
        "gmtOffsetHours": -8,
        "swmpStatus": "Primary",
    },
    {
        "stationCode": "pdbbywq",
        "stationName": "Bayview Channel",
        "reserveName": "Padilla Bay NERR, WA",
        "lat": 48.496139,
        "lng": -122.502114,
        "gmtOffsetHours": -8,
        "swmpStatus": "Primary",
    },
]

PARAMS = ["Temp", "Sal", "DO_mgl", "pH", "Turb", "Depth"]
FROM_DATE = "10/01/2025"
TO_DATE = "10/30/2025"
CDMO_BASE = "https://cdmo.baruch.sc.edu/dges/desScripts/getData.cfc"


def curl_get(url: str) -> str:
    res = subprocess.run(
        ["curl.exe", "-sS", "--fail", "--max-time", "30", url],
        capture_output=True,
        text=True,
        check=True,
    )
    return res.stdout


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def parse_cdmo_timestamp(ts_str: str) -> str:
    # Example: "October, 01 2025 00:00:00"
    dt = datetime.strptime(ts_str.strip(), "%B, %d %Y %H:%M:%S")
    return dt.strftime("%m/%d/%Y %H:%M")


def acquire_noaa():
    os.makedirs(NOAA_DIR, exist_ok=True)
    retrieved_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    manifest_stations = []

    for st in STATIONS:
        code = st["stationCode"]
        by_ts = {}
        source_urls = {}

        for p in PARAMS:
            url = f"{CDMO_BASE}?method=graphData&parameter={p}&stationCode={code}&fromDate={FROM_DATE}&toDate={TO_DATE}"
            source_urls[p] = url
            raw = curl_get(url)
            payload = json.loads(raw)
            for row in payload.get("data", []):
                d_raw = row.get("d")
                if not d_raw:
                    continue
                ts_key = parse_cdmo_timestamp(d_raw)
                rec = by_ts.setdefault(ts_key, {"DateTimeStamp": ts_key, "QAQC_Status": row.get("q", "")})
                rec[p] = row.get("v")
                rec[f"F_{p}"] = row.get("f")
                if row.get("q") and not rec.get("QAQC_Status"):
                    rec["QAQC_Status"] = row.get("q")

        out_path = os.path.join(NOAA_DIR, f"{code}_2025_10.csv")
        fieldnames = [
            "StationCode",
            "DateTimeStamp",
            "Temp", "F_Temp",
            "Sal", "F_Sal",
            "DO_mgl", "F_DO_mgl",
            "pH", "F_pH",
            "Turb", "F_Turb",
            "Depth", "F_Depth",
            "QAQC_Status",
        ]
        sorted_keys = sorted(by_ts.keys(), key=lambda s: datetime.strptime(s, "%m/%d/%Y %H:%M"))

        with open(out_path, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=fieldnames)
            w.writeheader()
            for k in sorted_keys:
                r = by_ts[k]
                out_row = {"StationCode": code, "DateTimeStamp": k, "QAQC_Status": r.get("QAQC_Status", "")}
                for p in PARAMS:
                    v = r.get(p)
                    fl = r.get(f"F_{p}")
                    out_row[p] = "" if v is None else v
                    out_row[f"F_{p}"] = "" if fl is None else fl
                w.writerow(out_row)

        manifest_stations.append({
            **st,
            "file": os.path.relpath(out_path, ROOT).replace("\\", "/"),
            "bytes": os.path.getsize(out_path),
            "sha256": sha256_file(out_path),
            "rows": len(sorted_keys),
            "sourceUrls": source_urls,
        })

    manifest = {
        "provider": "noaa_nerrs_swmp",
        "datasetId": "NERRS-SWMP-2025-10",
        "doi": "https://doi.org/10.25921/vw8a-8031",
        "sourcePage": "https://www.nerrsdata.org/",
        "license": "NOAA / US Federal Public Domain Environmental Data (attribution required)",
        "attribution": "NOAA National Estuarine Research Reserve System (NERRS) System-Wide Monitoring Program (CDMO, https://www.nerrsdata.org, doi:10.25921/vw8a-8031).",
        "retrievedAt": retrieved_at,
        "dateRange": {"from": FROM_DATE, "to": TO_DATE, "note": "Timestamps are station local standard time (GMT offset recorded per station)."},
        "stations": manifest_stations,
    }
    manifest_path = os.path.join(NOAA_DIR, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"NOAA acquired: {len(manifest_stations)} stations -> {manifest_path}")
    return manifest


def acquire_bgc_argo():
    url = (
        "https://erddap.ifremer.fr/erddap/tabledap/ArgoFloats-synthetic-BGC.csv?"
        "platform_number,time,latitude,longitude,pres,temp,psal,doxy,ph_in_situ_total,bbp700"
        "&time%3E=2025-01-01T00:00:00Z&time%3C=2025-01-02T00:00:00Z&ph_in_situ_total!=NaN"
    )
    raw = curl_get(url)
    lines = [l for l in raw.splitlines() if l.strip()]
    # Keep header ***REMOVED*** units ***REMOVED*** first 120 data rows for bounded reproducible sample
    bounded = "\n".join(lines[:122]) ***REMOVED*** "\n"
    out_path = os.path.join(SCI_DIR, "bgc_argo_sample_2025_01_01.csv")
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(bounded)
    print(f"BGC-Argo acquired: {max(0, len(lines[:122]) - 2)} rows, {os.path.getsize(out_path)} bytes, sha256={sha256_file(out_path)}")
    return out_path, url


if __name__ == "__main__":
    acquire_noaa()
    acquire_bgc_argo()
