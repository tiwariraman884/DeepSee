# ML Reliability — Limitations and Real-Data Roadmap

**Status:** current as of the stabilization pass. This document records what the
models are, what they were validated on, and what would be required before any
real-world claim could be made. It is deliberately conservative.

---

## 1. Anomaly detection (water quality)

| Property | Value | Evidence |
|---|---|---|
| Algorithm | ***REMOVED***sklearn.ensemble.IsolationForest***REMOVED*** (unsupervised) | ***REMOVED***ml/anomaly_model.pkl***REMOVED***, ***REMOVED***ml/predict_server.py***REMOVED*** |
| Features | ***REMOVED***temperature, ph, salinity, oxygen, turbidity***REMOVED*** (in that order) | ***REMOVED***ml/predict_server.py:38***REMOVED*** ***REMOVED***FEATURE_ORDER***REMOVED***; artifact ***REMOVED***feature_names_in_***REMOVED*** |
| Ground-truth labels at train time | **None** — unsupervised | ***REMOVED***ml/evaluate_anomaly.py:4-16***REMOVED*** |
| Training data | **Synthetic** — ***REMOVED***random.uniform()***REMOVED*** over hand-chosen ranges | ***REMOVED***ml/generate_dataset.py:9-14***REMOVED*** |
| Validation data | 2 000 "normal" rows from that synthetic CSV ***REMOVED*** 500 synthetically generated pollution profiles | ***REMOVED***ml/evaluate_anomaly.py:42-61***REMOVED*** |
| Published metrics | precision 0.811 · recall 0.702 · F1 0.752 · FPR 0.041 · FNR 0.298 | ***REMOVED***ml/anomaly_validation_metrics.json***REMOVED*** |
| Reproducible? | **Yes** — bit-for-bit | ***REMOVED***python ml/evaluate_anomaly.py***REMOVED*** reproduces every figure (see ML_VALIDATION_REPORT.md) |

### What the metrics actually mean

They measure how cleanly the model separates the *training distribution* from
extreme profiles hand-written to look like spills. Because the "normal" and
"anomaly" classes were both produced from the same synthetic generator, a good
score is expected and is **not** evidence of real-world detection ability.

### Honest limitations

1. **No real negative examples.** The model has never seen a real turbidity
   spike from a storm, a resuspension event, a sensor fouling artefact, or a
   legitimate phytoplankton bloom. Those are the dominant real-world false
   positives, and none appear in validation.
2. **Single station geometry.** No spatial or temporal context — one reading at
   a time, no site baselines, no seasonality.
3. **Sensor drift is indistinguishable from an event.** A failing pH probe and
   an acidification event look identical to the model.
4. **Feature completeness gate.** Readings missing any of the five features are
   stored as telemetry but never scored (Phase 6A), so a temperature-only ESP32
   produces no anomaly verdict at all — by design, but it means the "live"
   anomaly stream only exists where full vectors arrive.
5. **Contamination is a modelling assumption.** The decision threshold encodes
   an assumed anomaly rate; it is not calibrated against incident prevalence.

### What is NOT claimed

- No precision/recall is claimed for ocean deployments.
- No claim of detecting "oil spills" or "illegal dumping" from sensor data.
- Anomaly score is a distance from the learned normal manifold, **not** a
  calibrated probability.

---

## 2. Species classification

| Property | Value | Evidence |
|---|---|---|
| Architecture | MobileNetV3-Small, ImageNet-pretrained, transfer-learned, 224×224 | ***REMOVED***ml/species_classifier.pt***REMOVED***, ***REMOVED***ml/classify_species.py***REMOVED*** |
| Classes | 23 broad categories (***REMOVED***Clams***REMOVED***, ***REMOVED***Fish***REMOVED***, ***REMOVED***Sharks***REMOVED***, ***REMOVED***Whale***REMOVED***, …) | artifact ***REMOVED***classes***REMOVED***; ***REMOVED***ml/species_label_map.json***REMOVED*** |
| Dataset | ***REMOVED***vencerlanz09/sea-animals-image-dataste***REMOVED*** (public Kaggle set) | ***REMOVED***ml/species_classifier_metrics.json***REMOVED*** |
| Split | 7 360 train / 1 840 validation, ≤400 images per class | same |
| Validation accuracy | 0.7255 · macro F1 0.7235 | same |
| Per-class spread | 0.539 (***REMOVED***Fish***REMOVED***) – 0.994 (***REMOVED***Otter***REMOVED***) F1 | same, ***REMOVED***perClass***REMOVED*** |
| Label mapping | **23/23 complete**, no gaps in either direction | verified against the ***REMOVED***.pt***REMOVED*** checkpoint (ML_VALIDATION_REPORT.md §3) |

### Honest limitations

1. **Broad, not species-level.** "Fish", "Sharks", "Corals" are catch-all
   classes. The UI must not present the output as a species identification.
2. **Catalogue imagery, not field imagery.** Real underwater frames — low light,
   turbidity, occlusion, unusual angles — are out of distribution.
3. **Unseen taxa are forced into a label.** There is no "unknown" class, so a
   deep-sea organism outside these 23 will still receive a confident-looking
   label.
4. **Validation, not test.** The 1 840 held-out images come from the same source
   distribution; no independent third-party test set was used.

---

## 3. Pollution severity projection (formerly "spread forecast")

Renamed in the UI and API to **illustrative severity projection**.

- **Model:** ***REMOVED***PolynomialFeatures(2) → Ridge(alpha=0.1)***REMOVED***, trained on 500 rows
  generated at import time by ***REMOVED***random.seed(42)***REMOVED*** inside
  ***REMOVED***ml/forecast_spread.py:13-54***REMOVED***.
- **Inputs used:** current severity (1-10), trend sign, hour (***REMOVED***1…***REMOVED***6). Nothing else.
- **Inputs NOT used:** water currents, wind, bathymetry, water temperature,
  salinity, location, time of day, river discharge.
- **Output:** a smooth curve clipped to [1, 10].

Because no physical transport term is present, this model **cannot predict where
a pollutant will move**. It can only illustrate *how severity might evolve* for a
user-chosen trend. The API response now carries
***REMOVED***kind: "illustrative_projection"***REMOVED***, ***REMOVED***notAPhysicalForecast: true***REMOVED***, a plain-language
disclosure, and explicit ***REMOVED***inputsUsed***REMOVED*** / ***REMOVED***inputsNotUsed***REMOVED*** arrays
(***REMOVED***backend/src/routes/pollution.ts***REMOVED***).

What a genuine dispersion forecast would require: a hydrodynamic field (currents
at depth), diffusivity coefficients, wind forcing for surface spills, source
rate/term estimates, and validation against drifter or satellite observations.

---

## 4. Roadmap — real oceanographic data integration

Ordered by the smallest change that makes a claim defensible.

### Phase A — Real normal baseline (unblocks the anomaly model)

1. Ingest ≥ 30 days of real telemetry from ≥ 3 stations (public sources:
   NOAA NDBC, IOOS/Seabird, Argo floats for T/S/depth, EMODnet chemistry).
2. Replace ***REMOVED***ml/generate_dataset.py***REMOVED*** output with the real baseline and retrain.
3. Re-run ***REMOVED***ml/evaluate_anomaly.py***REMOVED***. Report against **real** labelled events
   where available (e.g. documented spill/hypoxia records), otherwise publish
   the confusion matrix on a hold-out *period* rather than synthetic classes.
4. Add per-sensor baselining (rolling median ***REMOVED*** MAD) so drift is separable from
   events.

### Phase B — Calibration and honest reporting

5. Persist the decision threshold and the contamination assumption in the
   artifact, and report precision/recall **at that threshold** on real data.
6. Add an explicit ***REMOVED***unknown***REMOVED***/***REMOVED***insufficient data***REMOVED*** state so the UI never implies a
   verdict where none exists.
7. Track drift: log the anomaly rate per sensor per week; alert on a shift.

### Phase C — Species model

8. Fine-tune on paired underwater imagery for the target regions, with an
   ***REMOVED***unknown***REMOVED*** class and a confidence floor below which the UI says
   "unidentified".
9. Evaluate on an independent regional test set; publish per-class metrics.

### Phase D — Projection model

10. Replace the synthetic Ridge model with an advection-diffusion solver driven
    by real currents (e.g. CMEMS / HYCOM fields). Until then the UI keeps the
    "illustrative projection" label.

### Phase E — Hardware validation

11. Only after a physical deployment produces a sustained real telemetry record
    may any document describe the system as hardware-validated. That has **not**
    happened; no hardware evidence exists in this repository.

---

## 5. How to re-verify everything in this document

***REMOVED******REMOVED******REMOVED***bash
# Metrics (reproduces the published numbers exactly)
cd ml && python evaluate_anomaly.py

# Artifact load, feature order, smoke predict, dataset provenance
cd ml && python verify_artifacts.py

# Label-map consistency against the .pt checkpoint
cd ml && python -c "import torch,json;c=torch.load('species_classifier.pt',map_location='cpu',weights_only=False)['classes'];m=json.load(open('species_label_map.json',encoding='utf-8'))['classToSpecies'];print(len(c),len(m),set(c)^set(m))"
***REMOVED******REMOVED******REMOVED***
