# DeepSea Guardian (DeepSee) 🌊🤖

[![Next.js](https://img.shields.io/badge/Next.js-15.1-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue?style=for-the-badge&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)
[![Python](https://img.shields.io/badge/Python-3.9***REMOVED***-yellow?style=for-the-badge&logo=python)](https://www.python.org/)
[![Scikit-Learn](https://img.shields.io/badge/Scikit--Learn-ML-orange?style=for-the-badge&logo=scikit-learn)](https://scikit-learn.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

> **DeepSea Guardian** is an enterprise-grade, AI-powered autonomous marine intelligence and mission control platform. It provides real-time ocean telemetry monitoring, machine-learning-driven water quality anomaly detection, 6-hour pollution drift trajectory forecasting, computer vision marine species classification, and autonomous drone fleet dispatch.

---

## 📑 Table of Contents

- [Overview & Vision](#-overview--vision)
- [Key Features](#-key-features)
- [System Architecture](#-system-architecture)
- [Tech Stack](#-tech-stack)
- [Machine Learning Pipelines](#-machine-learning-pipelines)
- [API Reference](#-api-reference)
- [Project Directory Structure](#-project-directory-structure)
- [Getting Started](#-getting-started)
- [Step-by-Step Demo Walkthrough](#-step-by-step-demo-walkthrough)
- [Security & Best Practices](#-security--best-practices)
- [License](#-license)

---

## 🌊 Overview & Vision

Oceans cover more than 70% of Earth's surface, yet over 80% of deep-sea environments remain unmonitored and vulnerable to catastrophic chemical spills, illegal dumping, plastic accumulation, and biodiversity loss.

**DeepSea Guardian** bridges this gap by combining:
1. **IoT Sensor Mesh Telemetry**: Live streams of physical-chemical water parameters (pH, turbidity, dissolved oxygen, salinity, temperature).
2. **Predictive Machine Learning**: Real-time anomaly detection and drift modeling.
3. **Computer Vision**: Instant image classification of endangered marine wildlife.
4. **Autonomous Response**: Direct dispatching of autonomous underwater vehicles (AUVs) and aerial drones to verified hotspot coordinates.

---

## ✨ Key Features

### 1. 🧠 ML Water Quality Anomaly Detector & Chemical Spill Simulator
- **Algorithm**: Scikit-Learn **Isolation Forest** unsupervised anomaly detector.
- **Interactive Scenarios**:
  - **Clean Ocean Baseline**: Verifies normal oceanic conditions (pH 8.05, Turbidity 0.4 NTU, Dissolved Oxygen 5.2 mg/L).
  - **🚨 Chemical Spill Simulation**: 1-click trigger simulating industrial acidic/oil runoff (pH 6.5, Turbidity 12.0 NTU, Oxygen 2.1 mg/L).
- **Instant Response**: Upon anomaly detection, triggers automated critical alerts and displays a 1-click **Drone Dispatch** action.

### 2. 🚁 Autonomous Drone Fleet Dispatch
- **Mission Control**: Tracks active drone units (e.g. ***REMOVED***AquaDrone-Alpha***REMOVED***) across sectors.
- **Emergency Dispatch**: Computes nearest available drone route, estimated time of arrival (ETA), and streams telemetry for hotspot inspection.

### 3. 📈 Pollution Spread & 6-Hour Trajectory Forecast
- **Method**: Deterministic trend projection (***REMOVED***forecast_spread.py***REMOVED***) — a seeded, reproducible hour-by-hour projection that combines the trend slope (***REMOVED***increasing***REMOVED*** ***REMOVED***0.15/h, ***REMOVED***stable***REMOVED*** ***REMOVED***0.02/h, ***REMOVED***decreasing***REMOVED*** −0.12/h) with a bounded seasonal wobble. It is a transparent heuristic, **not** a trained model — no regression is fitted.
- **Visual Trajectory**: Renders hour-by-hour (***REMOVED***1h to ***REMOVED***6h) projected severity progression curves.

### 4. 🐟 Marine Species Computer Vision Classifier
- **Model**: Transfer-learned **MobileNetV3-Small** (ImageNet-pretrained, 224×224) — see [Machine Learning Pipelines](#-machine-learning-pipelines) for the full accuracy story.
- **Interactive Vision UI**:
  - Drag-and-drop or file upload for custom marine wildlife photos.
  - **1-Click Test Presets**: Test instantly with real samples (Hawksbill Sea Turtle, Blue Whale, Clownfish, Hammerhead Shark).
  - **Results**: Returns species identification and real-time AI confidence score (%).

### 5. 🗺️ Interactive Ocean Monitoring Map
- **Leaflet & OpenStreetMap**: Multi-layered geospatial visualization supporting pollution heatmap clusters, active drone markers, and stationary sensor buoys.
- **Region Filtering**: Filter by Coral Triangle, North Pacific Gyre, Mediterranean Sea, Great Barrier Reef, and more.

### 6. ⏳ Ecosystem Time Machine
- Project ecosystem health, biodiversity impact, and pollution progression across **1 Month**, **6 Months**, **1 Year**, and **5 Year** horizons.

### 7. 🤖 AI Ocean Assistant
- Dedicated natural-language marine assistant providing real-time queries on sensor health, pollution statistics, and emergency protocol recommendations.

---

## 🏛️ System Architecture

***REMOVED******REMOVED******REMOVED***mermaid
graph TD
    subgraph Client ["Frontend (Next.js 15 ***REMOVED*** React 19)"]
        UI["Mission Control Dashboard"]
        Map["Interactive Leaflet Ocean Map"]
        Detector["AI Anomaly Detector"]
        Forecaster["Pollution Spread Forecast"]
        Classifier["AI Species Identifier"]
        Store["Zustand State Store"]
    end

    subgraph API ["Backend (Express & TypeScript)"]
        SensorsRoute["POST /api/sensors/predict"]
        PollutionRoute["POST /api/pollution/forecast"]
        SpeciesRoute["POST /api/species/classify"]
        DB[("SQLite Database / Telemetry")]
    end

    subgraph ML ["Python ML Intelligence Engine"]
        IFModel["Isolation Forest (predict.py)"]
        SpreadModel["Trend Projection (forecast_spread.py)"]
        CVModel["Species Classifier (classify_species.py)"]
    end

    UI --> Store
    Store --> API
    Detector --> SensorsRoute
    Forecaster --> PollutionRoute
    Classifier --> SpeciesRoute

    SensorsRoute --> IFModel
    PollutionRoute --> SpreadModel
    SpeciesRoute --> CVModel
***REMOVED******REMOVED******REMOVED***

---

## 💻 Tech Stack

### Frontend
- **Framework**: Next.js 15.1 (App Router), React 19
- **Styling**: Tailwind CSS, Vanilla CSS animations, Glassmorphism design tokens
- **State Management**: Zustand (App Store, Auth Store, Alerts Store)
- **Icons & UI**: Lucide React, Framer Motion
- **Maps**: Leaflet, React-Leaflet, CartoDB Dark Matter basemaps

### Backend
- **Runtime**: Node.js v20***REMOVED***, Express
- **Language**: TypeScript (***REMOVED***tsx***REMOVED*** watcher)
- **Database**: SQLite (***REMOVED***better-sqlite3***REMOVED***) for persistent missions, telemetry, and alerts
- **Inter-Process Communication**: Node.js ***REMOVED***child_process***REMOVED*** execution of Python ML subroutines

### Machine Learning & Data Science
- **Environment**: Python 3.9***REMOVED***
- **Libraries**: Scikit-Learn, NumPy, Pandas, Pillow (PIL), Joblib, PyTorch, torchvision
- **Pre-trained Models**:
  - ***REMOVED***ml/anomaly_model.pkl***REMOVED***: Isolation Forest for multi-dimensional water quality telemetry
  - ***REMOVED***ml/species_classifier.pt***REMOVED***: Transfer-learned MobileNetV3-Small marine life classifier (~72.6% validation accuracy)

Install the ML dependencies with ***REMOVED***python -m pip install -r ml/requirements.txt***REMOVED***.
For the CPU-only PyTorch build (no NVIDIA GPU required):
***REMOVED***python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu***REMOVED***

---

## 🤖 Machine Learning Pipelines

| Task | Model | Input Features | Output |
|---|---|---|---|
| **Water Anomaly Detection** | Isolation Forest (***REMOVED***anomaly_model.pkl***REMOVED***) | Temperature (°C), pH Level, Salinity (PSU), Dissolved Oxygen (mg/L), Turbidity (NTU) | ***REMOVED***isAnomaly: boolean***REMOVED***, ***REMOVED***status: string***REMOVED*** |
| **Pollution Spread Forecast** | Deterministic trend projection (***REMOVED***forecast_spread.py***REMOVED***, seeded — reproducible) | Current Severity (1-10), Trend (***REMOVED***increasing***REMOVED***, ***REMOVED***stable***REMOVED***, ***REMOVED***decreasing***REMOVED***) | 6-hour hourly projection array ***REMOVED***[{hour, label, severity}]***REMOVED*** |
| **Species Vision Classifier** | Transfer-learned MobileNetV3-Small (***REMOVED***species_classifier.pt***REMOVED***) | Base64-encoded RGB Image (224x224, ImageNet-normalised) | ***REMOVED***species: string***REMOVED***, ***REMOVED***confidence: float (0.0 - 1.0)***REMOVED***, ***REMOVED***label***REMOVED***, ***REMOVED***displayName***REMOVED***, ***REMOVED***covered***REMOVED***, ***REMOVED***matches[]***REMOVED*** |

---

## 🐠 Species Dataset Utilisation

The computer-vision classifier is trained on the Kaggle [***REMOVED***vencerlanz09/sea-animals-image-dataste***REMOVED***](https://www.kaggle.com/datasets/vencerlanz09/sea-animals-image-dataste)
dataset (23 classes). That dataset is used for **three distinct purposes**, so its
images are not just downloaded and forgotten:

| Purpose | Where | Artefact |
|---|---|---|
| **Model training** | ***REMOVED***ml/train_species_classifier_v2.py***REMOVED*** | ***REMOVED***ml/species_classifier.pt***REMOVED*** |
| **Quality measurement** | same script, hold-out split | ***REMOVED***ml/species_classifier_metrics.json***REMOVED*** |
| **UI provenance** | ***REMOVED***ml/export_species_samples.py***REMOVED*** → ***REMOVED***frontend/public/species/samples/***REMOVED*** | ***REMOVED***frontend/src/data/species-samples.json***REMOVED*** |

### Model accuracy

The original approach (32×32 raw pixels ***REMOVED*** colour histogram → Random Forest)
reached only **26.7%** validation accuracy, despite reporting 100% *training*
accuracy — it was memorising. 32×32 downscaling destroys the shape cues needed
to separate a whale from a shark.

The current model fine-tunes an ImageNet-pretrained **MobileNetV3-Small** at
224×224 with class-weighted loss and two-stage training (head, then last block):

| Metric | Before | After |
|---|---|---|
| Validation accuracy | 26.7% | **72.6%** |
| Macro F1 | 0.24 | **0.72** |
| Train/val gap | 73 pts (severe overfit) | 5 pts (healthy) |

Strongest classes: Otter (0.99 F1), Sea Urchins (0.94), Crabs (0.91), Starfish (0.91),
Jellyfish (0.87), Turtle (0.82). Weakest: Eel (0.55), Fish (0.54), Sharks (0.57) —
these are visually similar and legitimately confusable.

Training takes ~25 minutes on CPU (no GPU required). Re-run with:
***REMOVED******REMOVED******REMOVED***bash
python ml/train_species_classifier_v2.py --epochs 6 --stage2-epochs 3 --max-per-class 400
***REMOVED******REMOVED******REMOVED***

### Runtime: resident classifier worker

Loading PyTorch plus the checkpoint takes ~20s, so the model is **not** spawned per
request. ***REMOVED***ml/classify_species_server.py***REMOVED*** runs as a long-lived process managed by
***REMOVED***backend/src/lib/speciesWorker.ts***REMOVED***, started at boot. First request ≈10s, subsequent
≈5s, versus ~44s if the model were reloaded every time.

***REMOVED***ml/classify_species.py***REMOVED*** remains as a one-shot fallback (and still falls back again
to the legacy ***REMOVED***.pkl***REMOVED*** if the ***REMOVED***.pt***REMOVED*** checkpoint is absent).

### Python interpreter resolution

The backend used to invoke bare ***REMOVED***python***REMOVED***, which fails with ***REMOVED***ENOENT***REMOVED*** when Python is
not on PATH — and silently picks a dependency-less interpreter when several are
installed. ***REMOVED***backend/src/lib/python.ts***REMOVED*** now resolves it in order:

1. ***REMOVED***PYTHON_BIN***REMOVED*** environment variable (explicit override)
2. A project virtualenv (***REMOVED***.venv***REMOVED*** / ***REMOVED***venv***REMOVED***)
3. The first interpreter on PATH that can import numpy/sklearn/PIL/joblib
4. ***REMOVED***python***REMOVED*** (last resort)

Set ***REMOVED***PYTHON_BIN***REMOVED*** in ***REMOVED***.env***REMOVED*** only if the auto-detection picks the wrong interpreter.

### Label mapping

The model emits raw dataset class names (***REMOVED***Turtle_Tortoise***REMOVED***, ***REMOVED***Whale***REMOVED***, …), which are
meaningless to the app taxonomy. ***REMOVED***ml/species_label_map.json***REMOVED*** bridges the two and is
mirrored in TypeScript at ***REMOVED***frontend/src/lib/ml/species-vision.ts***REMOVED***.

- 23 dataset classes → 18 app species
- 16 species have dataset coverage; *****REMOVED***sp-005***REMOVED*** and ***REMOVED***sp-010***REMOVED*** do not**
- 12 dataset classes (***REMOVED***Dolphin***REMOVED***, ***REMOVED***Octopus***REMOVED***, ***REMOVED***Seal***REMOVED***, …) exist in training but have no
  app species. The API returns ***REMOVED***covered: false***REMOVED*** for these and the UI shows a
  *category-level detection only* warning rather than inventing a match.
- Several classes map to multiple species (***REMOVED***Whale***REMOVED*** → Blue/Humpback/Right Whale). The UI
  lists every candidate and states that the model cannot separate them.

### Reproducing the artefacts

***REMOVED******REMOVED******REMOVED***bash
python ml/download_sea_animals.py             # fetch the dataset into the kagglehub cache
python ml/train_species_classifier_v2.py      # trains model ***REMOVED*** writes metrics JSON
python ml/export_species_samples.py           # exports sample images into frontend/public
***REMOVED******REMOVED******REMOVED***

> ***REMOVED***export_species_samples.py***REMOVED*** exists because the Kaggle dataset lives in ***REMOVED***~/.cache/kagglehub***REMOVED***,
> outside the Next.js build. ***REMOVED***next/image***REMOVED*** can only serve from ***REMOVED***frontend/public***REMOVED***, so a small
> optimised selection is copied across at setup time. These are **training images, not live
> observation footage** — the UI labels them as such.

---

## 📡 API Reference

### 1. Water Quality Anomaly Detection
***REMOVED******REMOVED******REMOVED***http
POST /api/sensors/predict
Content-Type: application/json

{
  "temperature": 3.1,
  "ph": 6.5,
  "salinity": 34.5,
  "oxygen": 2.1,
  "turbidity": 12.0
}
***REMOVED******REMOVED******REMOVED***
**Response:**
***REMOVED******REMOVED******REMOVED***json
{
  "isAnomaly": true,
  "status": "success"
}
***REMOVED******REMOVED******REMOVED***

### 2. Pollution Spread Forecast
***REMOVED******REMOVED******REMOVED***http
POST /api/pollution/forecast
Content-Type: application/json

{
  "severity": 7.5,
  "trend": "increasing",
  "name": "Chemical Spill Event"
}
***REMOVED******REMOVED******REMOVED***
**Response:**
***REMOVED******REMOVED******REMOVED***json
{
  "status": "success",
  "event": "Chemical Spill Event",
  "currentSeverity": 7.5,
  "predictions": [
    { "hour": 1, "label": "***REMOVED***1h", "severity": 7.97 },
    { "hour": 2, "label": "***REMOVED***2h", "severity": 8.08 },
    { "hour": 3, "label": "***REMOVED***3h", "severity": 8.30 },
    { "hour": 4, "label": "***REMOVED***4h", "severity": 8.16 },
    { "hour": 5, "label": "***REMOVED***5h", "severity": 7.86 },
    { "hour": 6, "label": "***REMOVED***6h", "severity": 8.29 }
  ]
}
***REMOVED******REMOVED******REMOVED***

### 3. Marine Species Image Classification
***REMOVED******REMOVED******REMOVED***http
POST /api/species/classify
Content-Type: application/json

{
  "image_b64": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
}
***REMOVED******REMOVED******REMOVED***
**Response:**
***REMOVED******REMOVED******REMOVED***json
{
  "status": "success",
  "species": "Turtle_Tortoise",
  "confidence": 0.942,
  "rawLabel": "Turtle_Tortoise",
  "label": "Turtle_Tortoise",
  "displayName": "Turtle / Tortoise",
  "covered": true,
  "matches": [
    {
      "id": "sp-001",
      "name": "Hawksbill Turtle",
      "scientificName": "Eretmochelys imbricata",
      "status": "critically_endangered",
      "habitat": "Coral Reefs",
      "region": "Coral Triangle",
      "image": "/species/hawksbill-turtle.webp"
    }
  ]
}
***REMOVED******REMOVED******REMOVED***

***REMOVED***species***REMOVED*** is the raw dataset class the model emitted. ***REMOVED***matches***REMOVED*** resolves it to app
species via ***REMOVED***ml/species_label_map.json***REMOVED***; when several species share a class they are
all listed. ***REMOVED***covered***REMOVED*** is ***REMOVED***false***REMOVED*** for classes with no app counterpart — the UI then
shows a category-level warning instead of a species profile.

---

## 📂 Project Directory Structure

***REMOVED******REMOVED******REMOVED***
DeepSea/
├── backend/
│   ├── src/
│   │   ├── db/               # SQLite database client and schemas
│   │   ├── routes/           # REST endpoints (sensors, pollution, species, drones, alerts)
│   │   └── server.ts         # Express server entrypoint
│   └── package.json
├── frontend/
│   ├── public/               # Static assets, logos, and sample species images
│   │   └── species/samples/  # Training images exported from the Kaggle dataset
│   ├── src/
│   │   ├── app/              # Next.js App Router (dashboard, species, map, drones, alerts, etc.)
│   │   ├── components/       # UI design system & AI capability cards
│   │   │   ├── ai/           # AnomalyDetector, PollutionForecast, SpeciesClassifier, TrainingSamples
│   │   │   ├── layout/       # DashboardShell, Sidebar, Topbar, BottomTabBar
│   │   │   ├── map/          # Leaflet OceanMap integration
│   │   │   └── ui/           # Cards, Buttons, Badges, Modals, Stats
│   │   ├── data/             # Static reference telemetry and datasets
│   │   ├── hooks/            # Custom React hooks (polling, media queries)
│   │   ├── lib/              # Utilities, SEO, rate-limiting, and stores
│   │   └── store/            # Zustand global application state stores
│   ├── next.config.mjs
│   ├── tailwind.config.ts
│   └── package.json
├── ml/
│   ├── anomaly_model.pkl             # Trained Isolation Forest model
│   ├── species_classifier.pt         # Transfer-learned MobileNetV3 vision model
│   ├── species_classifier.pkl        # Legacy scikit-learn model (fallback)
│   ├── species_classifier_metrics.json # Validation accuracy ***REMOVED*** per-class report
│   ├── species_label_map.json        # Kaggle class -> app species mapping
│   ├── requirements.txt              # Python dependencies
│   ├── ocean_sensor_data.csv         # Physical-chemical training dataset
│   ├── predict.py                    # Anomaly detector execution script
│   ├── predict_server.py             # Resident anomaly inference server
│   ├── forecast_spread.py            # Seeded 6-hour trend projection (heuristic)
│   ├── evaluate_anomaly.py           # Honest synthetic-validation report for the anomaly model
│   ├── simulate_live_data.py         # Live sensor-data simulator for the pipeline
│   ├── classify_species.py           # Species CV classification (one-shot)
│   ├── classify_species_server.py    # Resident species inference server
│   ├── download_sea_animals.py       # Fetches the Kaggle species image dataset
│   ├── export_species_samples.py     # Exports dataset samples for UI display
│   ├── train_anomaly_detector.py     # Training script for anomaly model
│   ├── train_species_classifier.py   # Legacy feature-based vision training
│   └── train_species_classifier_v2.py # Transfer-learning vision training
├── .env.example
├── .gitignore
├── package.json
└── README.md
***REMOVED******REMOVED******REMOVED***

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: ***REMOVED***v18.x***REMOVED*** or ***REMOVED***v20.x***REMOVED******REMOVED***
- **Python**: ***REMOVED***3.9***REMOVED******REMOVED*** with ***REMOVED***pip***REMOVED***
- **Git**

### Installation

1. **Clone the repository**:
   ***REMOVED******REMOVED******REMOVED***bash
   git clone https://github.com/tiwariraman884/DeepSee.git
   cd DeepSee
   ***REMOVED******REMOVED******REMOVED***

2. **Install Node.js dependencies**:
   ***REMOVED******REMOVED******REMOVED***bash
   npm install
   npm --prefix backend install
   npm --prefix frontend install
   ***REMOVED******REMOVED******REMOVED***

3. **Install Python ML dependencies**:
   ***REMOVED******REMOVED******REMOVED***bash
   pip install numpy pandas scikit-learn pillow joblib
   ***REMOVED******REMOVED******REMOVED***

4. **Setup Environment Variables**:
   ***REMOVED******REMOVED******REMOVED***bash
   cp .env.example .env
   ***REMOVED******REMOVED******REMOVED***

### Running the Development Environment

Start the frontend and backend dev servers in **separate terminals** (they are
independent processes — the root ***REMOVED***dev***REMOVED*** script starts the frontend only):

***REMOVED******REMOVED******REMOVED***bash
npm run dev:frontend   # Next.js dashboard  → http://localhost:3000
npm run dev:backend    # Express API ***REMOVED*** SSE → http://localhost:5000
***REMOVED******REMOVED******REMOVED***

Backend tests (34***REMOVED*** tests incl. the full anomaly → dispatch → inspection E2E):
***REMOVED******REMOVED******REMOVED***bash
npm --prefix backend test
***REMOVED******REMOVED******REMOVED***

Anomaly model evaluation (synthetic-validation metrics, honestly labelled):
***REMOVED******REMOVED******REMOVED***bash
python ml/evaluate_anomaly.py
***REMOVED******REMOVED******REMOVED***

- 🌐 **Frontend Dashboard**: [http://localhost:3000](http://localhost:3000)
- 🔌 **Backend REST API**: [http://localhost:5000](http://localhost:5000)

---

## 🎯 Step-by-Step Demo Walkthrough

### 1. Test the Chemical Spill Scenario & Auto-Dispatch Drone
1. Open ***REMOVED***http://localhost:3000/dashboard***REMOVED***.
2. Scroll to the **AI Anomaly Detector** section.
3. Click the glowing *****REMOVED***⚠️ Trigger Chemical Spill Scenario***REMOVED***** button.
4. The system executes the Isolation Forest model, detects abnormal pH/turbidity/oxygen levels, and presents an anomaly confirmation.
5. Click *****REMOVED***🚁 Dispatch Nearest Drone for Emergency Inspection***REMOVED***** to dispatch ***REMOVED***AquaDrone-Alpha***REMOVED*** with live telemetry and ETA tracking.

### 2. Test 6-Hour Pollution Spread Forecasting
1. On the dashboard, locate the **AI Spread Forecast** card.
2. Adjust the **Current Severity** slider (e.g. ***REMOVED***7.5***REMOVED***) and select **Trend: Increasing**.
3. Click **Generate 6h Forecast** to view the projected 6-hour severity trajectory curve.

### 3. Test AI Marine Species Identifier
1. Click **Biodiversity** in the sidebar navigation (or go to ***REMOVED***http://localhost:3000/species***REMOVED***).
2. In the **AI Species Identifier** section:
   - Click any 1-click test preset (***REMOVED***🐟 Hawksbill Turtle***REMOVED***, ***REMOVED***🐟 Blue Whale***REMOVED***, ***REMOVED***🐟 Clownfish***REMOVED***, ***REMOVED***🐟 Hammerhead Shark***REMOVED***), or
   - Drag & drop any marine animal photo.
3. Click **Run AI Species Classification** to receive instant species identification and AI confidence scoring.

---

## 🔒 Security & Best Practices

- **Zero Secret Exposure**: ***REMOVED***.env***REMOVED*** files and sensitive SQLite database files are strictly ignored via ***REMOVED***.gitignore***REMOVED***.
- **Input Sanitization**: Python execution scripts feature regex-based and schema-validated payload parsers to prevent command injection and parsing issues across Windows/Linux.
- **Fast Client Navigation**: Unnecessary Framer Motion delays have been eliminated to ensure sub-100ms page transitions across the application.

---

## 📜 License

Distributed under the **MIT License**. See ***REMOVED***LICENSE***REMOVED*** for more information. Developed with passion for ocean conservation and autonomous marine intelligence.
