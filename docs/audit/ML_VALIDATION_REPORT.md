# ML VALIDATION REPORT

Everything below was **re-executed** during this stabilization pass on the
committed artifacts. No number in this document is copied from a previous
report, and no dataset, metric or confidence score was invented.

| Field | Value |
|---|---|
| Interpreter | Python 3.14.6 (Windows x64) |
| numpy / pandas / scikit-learn / joblib | 2.5.1 / 3.0.5 / 1.9.0 / 1.5.3 |
| Artifact under test | ***REMOVED***ml/anomaly_model.pkl***REMOVED*** |
| Commands | ***REMOVED***python ml/evaluate_anomaly.py***REMOVED***, ***REMOVED***python ml/verify_artifacts.py***REMOVED*** |

---

## 1. Anomaly model — reproducible metrics

Command:

***REMOVED******REMOVED******REMOVED***bash
cd ml && python evaluate_anomaly.py
***REMOVED******REMOVED******REMOVED***

Observed output (verbatim figures):

***REMOVED******REMOVED******REMOVED***
Precision             : 0.811
Recall                : 0.702
F1 score              : 0.752
False Positive Rate   : 0.041
False Negative Rate   : 0.298

                      predicted-normal   predicted-anomaly
  actual normal                1918                  82
  actual anomaly                149                 351
***REMOVED******REMOVED******REMOVED***

These match ***REMOVED***ml/anomaly_validation_metrics.json***REMOVED*** **exactly** (same values, same
confusion matrix, same seed 42). The published artifact is therefore reproducible
from the committed code and data.

### 1.1 What is being measured

| Class | Composition |
|---|---|
| Normal (n = 2000) | rows sampled from ***REMOVED***ocean_sensor_data.csv***REMOVED***, extreme 0.5 % tail excluded |
| Anomaly (n = 500) | **synthetically generated** pollution profiles: chemical spill, turbidity event, oxygen depletion, acidification |

The Isolation Forest is **unsupervised** — it had no labels at training time.
This is a *separation* measurement between the learned normal manifold and
hand-constructed contamination, not a supervised accuracy.

### 1.2 Dataset provenance — SYNTHETIC

***REMOVED***ml/ocean_sensor_data.csv***REMOVED*** is **not** ocean data. It is produced by
***REMOVED***ml/generate_dataset.py***REMOVED***:

***REMOVED******REMOVED******REMOVED***python
NORMAL_TEMP_RANGE = (2.0, 4.0)
NORMAL_PH_RANGE   = (7.8, 8.1)
NORMAL_SALINITY   = (34.0, 35.0)
NORMAL_OXYGEN     = (4.0, 6.0)
NORMAL_TURBIDITY  = (0.1, 1.0)
...
random.uniform(*NORMAL_TEMP_RANGE)
***REMOVED******REMOVED******REMOVED***

with **no seed**, 5 000 rows, 95 % normal / 5 % anomaly. The model learned the
uniform box above. Any claim of real-world detection performance is unsupported.

### 1.3 Honest reading of the numbers

- A **29.8 % false-negative rate** means roughly three in ten of the modelled
  spill profiles were classified as normal. For a monitoring system that is a
  materially weak detection rate.
- A **4.1 % false-positive rate** on 1 918 normals is ~82 false alarms for that
  sample size — operationally significant at fleet scale.
- Because both classes come from the same generator, these figures are an
  **upper bound** on real performance, not an estimate of it.

### 1.4 Artifact compatibility

***REMOVED***python ml/verify_artifacts.py***REMOVED*** → **PASS**:

- ***REMOVED***anomaly_model.pkl***REMOVED*** loads under scikit-learn 1.9.0;
- ***REMOVED***feature_names_in_***REMOVED*** equals ***REMOVED***["temperature","ph","salinity","oxygen","turbidity"]***REMOVED***,
  which is exactly ***REMOVED***FEATURE_ORDER***REMOVED*** in ***REMOVED***ml/predict_server.py***REMOVED*** (a mismatch here
  would silently mis-map features);
- a smoke ***REMOVED***predict()***REMOVED*** on a normal vector and a spill vector runs and returns
  labels/scores;
- no scaler artifact is present, so the model consumes raw features.

---

## 2. Species classifier

| Metric | Value |
|---|---|
| Validation accuracy | **0.7255** |
| Macro F1 | 0.7235 |
| Weighted F1 | 0.7235 |
| Validation samples | 1 840 (80 per class) |
| Classes | 23 |
| Dataset | ***REMOVED***vencerlanz09/sea-animals-image-dataste***REMOVED*** (public Kaggle) |

### 2.1 Per-class performance (F1), sorted worst → best

| Class | P | R | F1 |
|---|---|---|---|
| Fish | 0.569 | 0.513 | **0.539** |
| Eel | 0.586 | 0.513 | 0.547 |
| Sharks | 0.631 | 0.513 | 0.566 |
| Octopus | 0.662 | 0.538 | 0.593 |
| Shrimp | 0.623 | 0.600 | 0.612 |
| Squid | 0.577 | 0.700 | 0.633 |
| Whale | 0.641 | 0.625 | 0.633 |
| Clams | 0.642 | 0.650 | 0.646 |
| Corals | 0.532 | 0.825 | 0.647 |
| Lobster | 0.663 | 0.663 | 0.663 |
| Sea Rays | 0.704 | 0.625 | 0.662 |
| Puffers | 0.699 | 0.638 | 0.667 |
| Nudibranchs | 0.700 | 0.700 | 0.700 |
| Seahorse | 0.818 | 0.675 | 0.740 |
| Dolphin | 0.800 | 0.750 | 0.774 |
| Seal | 0.759 | 0.788 | 0.773 |
| Penguin | 0.783 | 0.813 | 0.798 |
| Turtle_Tortoise | 0.833 | 0.813 | 0.823 |
| Jelly Fish | 0.807 | 0.938 | 0.867 |
| Crabs | 0.893 | 0.938 | 0.915 |
| Starfish | 0.902 | 0.925 | 0.914 |
| Sea Urchins | 0.927 | 0.950 | 0.938 |
| Otter | 0.988 | 1.000 | **0.994** |

The spread is large (0.539 → 0.994). *****REMOVED***Fish***REMOVED*** — the most generic and probably
most common label in real footage — is the worst class.** Presenting a single
aggregate "72.6% accuracy" without this spread would mislead.

### 2.2 Label mapping verification

The ***REMOVED***.pt***REMOVED*** checkpoint stores its class list. Compared against
***REMOVED***ml/species_label_map.json***REMOVED***:

***REMOVED******REMOVED******REMOVED***
pt classes: 23
map classes: 23
pt classes missing from map: []
map classes missing from pt: []
img_size: 224
***REMOVED******REMOVED******REMOVED***

**23/23, zero gaps in either direction.** A mismatch here would be a silent
correctness bug: the model would report an index whose label meant something
else. No such bug exists.

### 2.3 Limitations

- Broad categories ("Fish", "Sharks", "Corals"), not species-level.
- Catalogue imagery; real underwater frames are out of distribution.
- No ***REMOVED***unknown***REMOVED*** class — unseen taxa are forced into a confident-looking label.
- ***REMOVED***torch***REMOVED***/***REMOVED***torchvision***REMOVED*** are **training-time** dependencies
  (***REMOVED***ml/requirements-training.txt***REMOVED***). The runtime image installs only
  ***REMOVED***ml/requirements.txt***REMOVED***, so the species path degrades to "unavailable" rather
  than pretending to classify.

---

## 3. Pollution severity projection

The UI and API no longer call this a "spread forecast".

| Property | Value |
|---|---|
| Model | ***REMOVED***PolynomialFeatures(degree=2) → Ridge(alpha=0.1)***REMOVED*** |
| Training rows | 500, generated at import with ***REMOVED***np.random.seed(42)***REMOVED*** |
| Inputs | current severity, trend sign, hour |
| Physics | none — no currents, wind, bathymetry, temperature, location |
| Validation | **none** — no ground truth exists for "future severity" |

**Correct classification: SYNTHETIC / illustrative.** ***REMOVED***POST /api/pollution/forecast***REMOVED***
now returns ***REMOVED***kind: "illustrative_projection"***REMOVED***, ***REMOVED***notAPhysicalForecast: true***REMOVED***, a
plain-language disclosure, and ***REMOVED***inputsUsed***REMOVED*** / ***REMOVED***inputsNotUsed***REMOVED*** arrays. The UI card
is titled "Illustrative Severity Projection" with an inline amber notice.

---

## 4. Synthetic vs. real validation — explicit statement

| Model | Validated on | Real-world performance claimed? |
|---|---|---|
| Anomaly (Isolation Forest) | Synthetic profiles vs. synthetic normals | **No** |
| Species (MobileNetV3-Small) | Public catalogue imagery, held-out split | **No** (catalogue only) |
| Projection (Ridge) | Nothing | **No** |

No model in this repository has been evaluated on field data. No confidence score
displayed anywhere in the UI is a calibrated probability.

---

## 5. How this report was produced

***REMOVED******REMOVED******REMOVED***bash
cd ml
python evaluate_anomaly.py          # §1 metrics — reproduces published values
python verify_artifacts.py          # §1.4 artifact ***REMOVED*** provenance -> PASS
python -c "import torch,json;c=torch.load('species_classifier.pt',map_location='cpu',weights_only=False)['classes'];m=json.load(open('species_label_map.json',encoding='utf-8'))['classToSpecies'];print(len(c),len(m),set(c)^set(m))"
***REMOVED******REMOVED******REMOVED***

***REMOVED***verify_artifacts.py***REMOVED*** was added in this pass specifically so the "does the model
actually load and does its feature order match the server" question has a
one-command, testable answer instead of a prose claim.

A roadmap for real oceanographic data is in
[***REMOVED***ML_LIMITATIONS_AND_ROADMAP.md***REMOVED***](./ML_LIMITATIONS_AND_ROADMAP.md).
