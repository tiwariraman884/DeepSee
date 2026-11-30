"""
Long-running species-classification inference server.

Reads one JSON request per line from stdin and writes one JSON response per
line to stdout:

  in : {"image_b64": "data:image/webp;base64,..."}
  out: {"status": "success", "species": "Whale", "confidence": 0.944}

Why this exists: spawning a fresh Python process per request costs ~15s with the
legacy scikit-learn model and ~44s with the PyTorch transfer-learning model,
because every call re-imports torch and reloads the checkpoint. The frontend's
dev proxy gives up long before that and reports "socket hang up". Keeping the
model resident drops per-request latency to well under a second.
"""
import sys, json, base64, io, os, time

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_PT = os.path.join(HERE, "species_classifier.pt")
MODEL_PKL = os.path.join(HERE, "species_classifier.pkl")

_model = None
_classes = None
_tf = None
_kind = None


def load_model():
    """Load the best available model once at startup."""
    global _model, _classes, _tf, _kind

    if os.path.exists(MODEL_PT):
        try:
            import torch
            import torch.nn as nn
            from torchvision import transforms, models

            ckpt = torch.load(MODEL_PT, map_location="cpu", weights_only=False)
            _classes = ckpt["classes"]
            img_size = ckpt.get("img_size", 224)
            mean = ckpt.get("mean", [0.485, 0.456, 0.406])
            std = ckpt.get("std", [0.229, 0.224, 0.225])

            model = models.mobilenet_v3_small(weights=None)
            model.classifier[3] = nn.Linear(model.classifier[3].in_features, len(_classes))
            model.load_state_dict(ckpt["state_dict"])
            model.eval()

            _tf = transforms.Compose([
                transforms.Resize((img_size, img_size)),
                transforms.ToTensor(),
                transforms.Normalize(mean, std),
            ])
            _model = model
            _kind = "torch"
            return
        except Exception as exc:
            print(f"[SPECIES-SERVER] torch load failed: {exc}", file=sys.stderr, flush=True)

    if os.path.exists(MODEL_PKL):
        import joblib
        _model = joblib.load(MODEL_PKL)
        _kind = "legacy"


def _uncertainty_meta(probs_list, img):
    import numpy as np
    arr = np.asarray(img.convert("RGB"), dtype=np.float32)
    pixel_std = float(np.std(arr))
    w, h = img.size
    if w < 16 or h < 16 or pixel_std < 2.0:
        return {
            "uncertaintyState": "UNSUPPORTED_INPUT",
            "uncertain": True,
            "reason": "Flat, uniform, or too-small image lacks visual features for species classification",
            "pixelStd": round(pixel_std, 3),
        }
    p = np.clip(np.asarray(probs_list, dtype=np.float64), 1e-12, 1.0)
    sp = np.sort(p)[::-1]
    max_p = float(sp[0])
    margin = float(sp[0] - sp[1]) if len(sp) > 1 else max_p
    norm_ent = float(-np.sum(p * np.log(p)) / np.log(len(p)))
    is_uncertain = (max_p < 0.50) or (norm_ent >= 0.60) or (margin < 0.15)
    return {
        "uncertaintyState": "UNCERTAIN" if is_uncertain else "IDENTIFIED",
        "uncertain": is_uncertain,
        "normEntropy": round(norm_ent, 4),
        "top2Margin": round(margin, 4),
        "pixelStd": round(pixel_std, 3),
    }


def predict(img):
    if _kind == "torch":
        import torch
        tensor = _tf(img.convert("RGB")).unsqueeze(0)
        with torch.no_grad():
            probs = torch.softmax(_model(tensor), dim=1)[0]
        idx = int(torch.argmax(probs))
        meta = _uncertainty_meta(probs.numpy(), img)
        return _classes[idx], float(probs[idx]), meta

    if _kind == "legacy":
        import numpy as np
        IMG_SIZE = (32, 32)
        im = img.convert("RGB").resize(IMG_SIZE)
        hist = np.array(
            im.histogram()[0:256] ***REMOVED*** im.histogram()[256:512] ***REMOVED*** im.histogram()[512:768]
        )
        hist = hist.reshape(3, 32, 8).sum(axis=1).flatten()
        pixels = np.array(im).flatten() / 255.0
        feats = np.concatenate([hist / (IMG_SIZE[0] * IMG_SIZE[1]), pixels]).reshape(1, -1)
        pred = _model.predict(feats)[0]
        probs = _model.predict_proba(feats)[0]
        meta = _uncertainty_meta(probs, img)
        return str(pred), float(np.max(probs)), meta

    raise RuntimeError("No model loaded")


def main():
    t0 = time.time()
    load_model()
    if _kind is None:
        print(json.dumps({
            "type": "ready",
            "ok": False,
            "error": "No model found. Run train_species_classifier_v2.py first.",
        }), flush=True)
        return

    print(json.dumps({
        "type": "ready",
        "ok": True,
        "kind": _kind,
        "classes": len(_classes) if _classes else None,
        "loadMs": int((time.time() - t0) * 1000),
    }), flush=True)

    from PIL import Image
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            data = json.loads(line)
            if data.get("action") == "shutdown":
                break

            b64_str = data.get("image_b64", "")
            if "," in b64_str:
                b64_str = b64_str.split(",")[1]

            img = Image.open(io.BytesIO(base64.b64decode(b64_str, validate=True)))
            species, conf, meta = predict(img)
            is_fallback = _kind != "torch"
            print(json.dumps({
                "status": "success",
                "species": species,
                "confidence": conf,
                **meta,
                "modelId": "species-classifier-rf-fallback" if is_fallback else "species-classifier-mobilenet",
                "modelVersion": "1.0.0",
                "actualModel": "random_forest_classifier" if is_fallback else "mobilenet_v3_small",
                "fallback": is_fallback,
                "limitation": "Random Forest fallback active without OOD rejection." if is_fallback else "Closed-set 23-class classifier; OOD calibration unverified.",
            }), flush=True)

        except Exception as exc:
            print(json.dumps({"status": "error", "uncertaintyState": "INVALID_INPUT", "message": str(exc)}), flush=True)


if __name__ == "__main__":
    main()