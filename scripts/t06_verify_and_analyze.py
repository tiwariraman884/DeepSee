#!/usr/bin/env python3
"""
T06 Step 1-2:
1. Verify T05 dataset integrity, SHA-256 hashes, and zero train/val/test leakage.
2. Quantify coastal domain shift (ocean_sensor_data.csv vs NOAA NERRS) with KS, Wasserstein, PSI.
3. Evaluate MobileNetV3-Small & RandomForest fallback uncertainty metrics (max prob, entropy, top-2 margin)
   across local known samples and synthetic OOD/degraded inputs.
"""
import hashlib
import io
import json
import math
import os
import time
import joblib
import numpy as np
import pandas as pd
from PIL import Image, ImageFilter
from scipy import stats

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
T06_DIR = os.path.join(ROOT, "data", "scientific", "t06_datasets")
FEATURES = ["temperature", "ph", "salinity", "oxygen", "turbidity"]


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def compute_psi(expected: np.ndarray, actual: np.ndarray, bins: int = 10) -> float:
    quantiles = np.linspace(0, 100, bins ***REMOVED*** 1)
    edges = np.unique(np.percentile(expected, quantiles))
    if len(edges) < 3:
        return 0.0
    edges[0] = -np.inf
    edges[-1] = np.inf
    exp_counts = np.histogram(expected, bins=edges)[0] / max(1, len(expected))
    act_counts = np.histogram(actual, bins=edges)[0] / max(1, len(actual))
    exp_counts = np.clip(exp_counts, 1e-6, None)
    act_counts = np.clip(act_counts, 1e-6, None)
    return float(np.sum((act_counts - exp_counts) * np.log(act_counts / exp_counts)))


def verify_datasets():
    manifest = json.load(open(os.path.join(T06_DIR, "t06_manifest.json"), "r", encoding="utf-8"))
    dfs = {}
    checks = {}
    for name, meta in manifest["splits"].items():
        p = os.path.join(ROOT, meta["file"])
        actual_sha = sha256_file(p)
        df = pd.read_csv(p)
        dfs[name] = df
        checks[name] = {
            "rows": int(len(df)),
            "expectedRows": meta["rows"],
            "sha256Match": actual_sha == meta["sha256"],
            "duplicatesInSplit": int(df.duplicated(subset=["stationCode", "dateTimeStamp"]).sum()),
        }

    keys = {
        name: set(zip(df["stationCode"], df["dateTimeStamp"]))
        for name, df in dfs.items()
    }
    leakage = {
        "train_val_overlap": len(keys["train"] & keys["val"]),
        "train_test_overlap": len(keys["train"] & keys["test"]),
        "val_test_overlap": len(keys["val"] & keys["test"]),
    }
    return {"splits": checks, "leakage": leakage, "dfs": dfs}


def analyze_domain_shift(dfs):
    train_orig = pd.read_csv(os.path.join(ROOT, "ml", "ocean_sensor_data.csv"))[FEATURES]
    noaa_all = pd.concat([dfs["train"], dfs["val"], dfs["test"]], ignore_index=True)

    shift = {}
    for f in FEATURES:
        e = train_orig[f].dropna().values
        a = noaa_all[f].dropna().values
        ks_stat, ks_p = stats.ks_2samp(e, a)
        w_dist = stats.wasserstein_distance(e, a)
        psi = compute_psi(e, a)
        shift[f] = {
            "origMean": round(float(np.mean(e)), 4),
            "origStd": round(float(np.std(e)), 4),
            "origQ25_Med_Q75": [round(float(np.percentile(e, q)), 4) for q in (25, 50, 75)],
            "noaaMean": round(float(np.mean(a)), 4),
            "noaaStd": round(float(np.std(a)), 4),
            "noaaQ25_Med_Q75": [round(float(np.percentile(a, q)), 4) for q in (25, 50, 75)],
            "ksStatistic": round(float(ks_stat), 4),
            "ksPValue": float(f"{ks_p:.3e}"),
            "wassersteinDistance": round(float(w_dist), 4),
            "psi": round(psi, 4),
        }

    corrs = {
        "origSynthetic": train_orig.corr().round(4).to_dict(),
        "noaaObserved": noaa_all[FEATURES].corr().round(4).to_dict(),
    }
    return {"featureShift": shift, "correlations": corrs}


def evaluate_species_uncertainty():
    import torch
    import torch.nn as nn
    from torchvision import transforms, models

    pt_path = os.path.join(ROOT, "ml", "species_classifier.pt")
    pkl_path = os.path.join(ROOT, "ml", "species_classifier.pkl")
    ckpt = torch.load(pt_path, map_location="cpu", weights_only=False)
    classes = ckpt["classes"]
    tf = transforms.Compose([
        transforms.Resize((ckpt.get("img_size", 224), ckpt.get("img_size", 224))),
        transforms.ToTensor(),
        transforms.Normalize(ckpt.get("mean", [0.485, 0.456, 0.406]), ckpt.get("std", [0.229, 0.224, 0.225])),
    ])
    mob = models.mobilenet_v3_small(weights=None)
    mob.classifier[3] = nn.Linear(mob.classifier[3].in_features, len(classes))
    mob.load_state_dict(ckpt["state_dict"])
    mob.eval()

    rf = joblib.load(pkl_path)

    def metrics_from_probs(probs: np.ndarray):
        p = np.clip(probs, 1e-12, 1.0)
        sorted_p = np.sort(p)[::-1]
        max_p = float(sorted_p[0])
        margin = float(sorted_p[0] - sorted_p[1]) if len(sorted_p) > 1 else max_p
        entropy = float(-np.sum(p * np.log(p)) / np.log(len(p)))  # normalized [0, 1]
        return max_p, margin, entropy

    def rf_feats(img: Image.Image):
        im = img.convert("RGB").resize((32, 32))
        hist = np.array(im.histogram()[0:256] ***REMOVED*** im.histogram()[256:512] ***REMOVED*** im.histogram()[512:768])
        hist = hist.reshape(3, 32, 8).sum(axis=1).flatten()
        pixels = np.array(im).flatten() / 255.0
        return np.concatenate([hist / (32 * 32), pixels]).reshape(1, -1)

    samples_dir = os.path.join(ROOT, "frontend", "public", "species", "samples")
    label_map = json.load(open(os.path.join(ROOT, "ml", "species_label_map.json"), "r", encoding="utf-8"))
    # Known samples (NOT independent held-out test data)
    known_mob, known_rf = [], []
    if os.path.isdir(samples_dir):
        for fn in sorted(os.listdir(samples_dir)):
            if not fn.lower().endswith((".webp", ".png", ".jpg", ".jpeg")):
                continue
            img = Image.open(os.path.join(samples_dir, fn)).convert("RGB")
            t0 = time.perf_counter()
            with torch.no_grad():
                logits = mob(tf(img).unsqueeze(0))[0]
                probs = torch.softmax(logits, dim=0).numpy()
            lat_m = (time.perf_counter() - t0) * 1000.0
            mp, mg, ent = metrics_from_probs(probs)
            known_mob.append({"file": fn, "pred": classes[int(np.argmax(probs))], "maxProb": round(mp, 4), "margin": round(mg, 4), "normEntropy": round(ent, 4), "ms": round(lat_m, 2)})

            t1 = time.perf_counter()
            rprobs = rf.predict_proba(rf_feats(img))[0]
            lat_r = (time.perf_counter() - t1) * 1000.0
            rmp, rmg, rent = metrics_from_probs(rprobs)
            known_rf.append({"file": fn, "pred": str(rf.classes_[int(np.argmax(rprobs))]), "maxProb": round(rmp, 4), "margin": round(rmg, 4), "normEntropy": round(rent, 4), "ms": round(lat_r, 2)})

    # Synthetic OOD & degraded inputs
    rng = np.random.default_rng(42)
    ood_cases = {
        "solid_black": Image.new("RGB", (224, 224), (0, 0, 0)),
        "solid_blue": Image.new("RGB", (224, 224), (10, 80, 180)),
        "random_noise": Image.fromarray(rng.integers(0, 256, (224, 224, 3), dtype=np.uint8)),
        "checkerboard": Image.fromarray(np.kron([[0, 255] * 8, [255, 0] * 8] * 8, np.ones((14, 14), dtype=np.uint8)).astype(np.uint8)).convert("RGB"),
        "low_light_dark_noise": Image.fromarray(rng.integers(0, 18, (224, 224, 3), dtype=np.uint8)),
        "low_res_blur_gradient": Image.fromarray(np.tile(np.linspace(0, 255, 32, dtype=np.uint8), (32, 1))).convert("RGB").filter(ImageFilter.GaussianBlur(3)),
    }
    ood_mob, ood_rf = [], []
    for name, img in ood_cases.items():
        with torch.no_grad():
            probs = torch.softmax(mob(tf(img).unsqueeze(0))[0], dim=0).numpy()
        mp, mg, ent = metrics_from_probs(probs)
        ood_mob.append({"case": name, "pred": classes[int(np.argmax(probs))], "maxProb": round(mp, 4), "margin": round(mg, 4), "normEntropy": round(ent, 4)})

        rprobs = rf.predict_proba(rf_feats(img))[0]
        rmp, rmg, rent = metrics_from_probs(rprobs)
        ood_rf.append({"case": name, "pred": str(rf.classes_[int(np.argmax(rprobs))]), "maxProb": round(rmp, 4), "margin": round(rmg, 4), "normEntropy": round(rent, 4)})

    return {
        "mobilenetKnownSamples": {
            "count": len(known_mob),
            "note": "33 exported sample images — NOT independent held-out test data",
            "maxProbMinMedMax": [min(x["maxProb"] for x in known_mob), round(float(np.median([x["maxProb"] for x in known_mob])), 4), max(x["maxProb"] for x in known_mob)],
            "entropyMinMedMax": [min(x["normEntropy"] for x in known_mob), round(float(np.median([x["normEntropy"] for x in known_mob])), 4), max(x["normEntropy"] for x in known_mob)],
            "marginMinMedMax": [min(x["margin"] for x in known_mob), round(float(np.median([x["margin"] for x in known_mob])), 4), max(x["margin"] for x in known_mob)],
            "latencyP50Ms": round(float(np.percentile([x["ms"] for x in known_mob], 50)), 2),
        },
        "mobilenetSyntheticOod": ood_mob,
        "rfFallbackKnownSamples": {
            "count": len(known_rf),
            "maxProbMinMedMax": [min(x["maxProb"] for x in known_rf), round(float(np.median([x["maxProb"] for x in known_rf])), 4), max(x["maxProb"] for x in known_rf)],
            "entropyMinMedMax": [min(x["normEntropy"] for x in known_rf), round(float(np.median([x["normEntropy"] for x in known_rf])), 4), max(x["normEntropy"] for x in known_rf)],
            "latencyP50Ms": round(float(np.percentile([x["ms"] for x in known_rf], 50)), 2),
        },
        "rfFallbackSyntheticOod": ood_rf,
    }


if __name__ == "__main__":
    v = verify_datasets()
    ds = analyze_domain_shift(v["dfs"])
    sp = evaluate_species_uncertainty()
    out = {
        "dataIntegrity": {"splits": v["splits"], "leakage": v["leakage"]},
        "domainShift": ds,
        "speciesUncertainty": sp,
    }
    out_path = os.path.join(ROOT, "data", "scientific", "t06_domain_and_species_analysis.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)
    print("LEAKAGE:", json.dumps(v["leakage"]))
    print("DOMAIN_SHIFT:", json.dumps(ds["featureShift"], indent=2))
    print("SPECIES_UNCERTAINTY:", json.dumps(sp, indent=2))
