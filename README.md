# DeepSea Guardian (DeepSee) 🌊📘

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com/tiwariraman884/DeepSee/actions)
[![Next.js](https://img.shields.io/badge/Next.js-16.4-black?logo=next.js)](https://nextjs.org/)
[![Python](https://img.shields.io/badge/Python-3.11+-blue.svg)](https://www.python.org/)

> ## ⚠️ Status: Release Candidate (`PUBLIC_DEPLOYMENT_BLOCKED` pending operator & scientific gates)
>
> **DeepSea Guardian** has completed integrated software verification (`T08` + `RFPC-A/B/C`), with **32/45** FPC items resolved and **13** remaining operator-dependent, long-duration (`72h` soak), or scientific-evidence items. Please note:
>
> - **Environmental Anomaly Models:** `ml/anomaly_model.pkl` (deep-ocean, synthetic baseline) and `ml/coastal_anomaly_model.pkl` (trained on unlabelled NOAA NERRS SWMP stations `apaebwq`, `elksmwq`, `pdbbywq`) are **AI-assisted screening models** (`FPC-016` remains `OPEN`: unvalidated for general pollution ground truth; unvalidated observed stations return `MODEL_NOT_APPLICABLE`).
> - **Species Classifier:** CPU-only **MobileNetV3-Small** (`ml/species_classifier.pt`, 23 classes) with Random Forest fallback (`ml/species_classifier.pkl`) and `IDENTIFIED` / `UNCERTAIN` / `UNSUPPORTED_INPUT` / `INVALID_INPUT` states (`FPC-029` remains `OPEN`: real-world OOD evaluation shows high false acceptance on unsupported taxa).
> - **No satellite pipeline & no physical marine field validation:** Drone inspections and camera feeds are **simulated** and labelled as such in the UI.
> - **Pollution "forecast":** Ridge regression severity projection (`notAPhysicalForecast: true`); does not model ocean currents or spill dispersion.
> - **Reference Deployment:** 6-service Docker Compose stack (`postgres:16-alpine`, `backend`, `frontend`, `nginx:1.31.10-alpine`, `prometheus`, `grafana`).
> - **Closure & Blockers:** See [`docs/production/FINAL_PRODUCTION_CLOSURE.md`](docs/production/FINAL_PRODUCTION_CLOSURE.md), [`docs/production/PENDING_ISSUES_REGISTER.md`](docs/production/PENDING_ISSUES_REGISTER.md), and [`docs/production/OPERATOR_ACTIONS.md`](docs/production/OPERATOR_ACTIONS.md).

**DeepSea Guardian (DeepSee)** is an AI-powered marine monitoring prototype. It ingests water-quality telemetry, flags statistical anomalies, and coordinates a simulated drone-response workflow end to end, with an illustrative severity projection. It is a working prototype of that architecture, not a deployed ocean-monitoring service — see the status box above.

<p align="center">
  <img src="homepage-full.png" alt="DeepSea Guardian Dashboard" width="800">
</p>

---

## 📖 Introduction: Why is this Project Important?

Our oceans cover over 70% of the planet, but more than 80% of deep-sea areas are completely unmonitored. 

**The Challenges:**
1. **Late Pollution Alerts**: Oil spills and chemical leaks often go unnoticed for days or weeks.
2. **Harm to Marine Life**: Endangered animals like sea turtles and whales get injured before help arrives.
3. **Expensive Manual Inspections**: Sending human research ships to check the deep sea is slow and costly.

**How DeepSea Guardian Solves This:**
It is designed to demonstrate the loop: **sensor telemetry → anomaly score → alert → drone dispatch → simulated inspection → incident report**, with every stage visible and labelled by provenance.

---

## ⚙️ How the System Works (End-to-End Flow)

```text
[1. Ocean Sensors & Buoys]
           │ (Measure pH, Oxygen, Temperature, Turbidity)
           ▼
[2. AI Brain & Cloud Backend]
           │ (Analyzes readings & detects abnormal spikes)
           ▼
[3. Live Mission Control Dashboard]
           │ (Displays live alerts, maps, and forecasts)
           ▼
[4. Autonomous Drones Dispatched]
           │ (Investigate hotspots and scan marine life)
```

---

## ✨ Key Features Explained Simply

### 1. ML Water Quality Anomaly Detector & Chemical Spill Simulator 🧪
- **Algorithm**: Scikit-Learn **Isolation Forest** unsupervised anomaly detector.
- **How it works**: Monitors water metrics (pH, oxygen, turbidity). If a chemical spill occurs, the water becomes acidic, oxygen drops, and water becomes murky.
- **Interactive Scenarios**: Test with a "Clean Ocean Baseline" or "⚠️ Trigger Chemical Spill Scenario".

### 2. Autonomous Drone Fleet Dispatch 🚁
- **Mission Control**: Tracks active drone units across sectors.
- **Emergency Dispatch**: Computes the nearest available drone route and dispatches `AquaDrone-Alpha` instantly for live video inspection.

### 3. Pollution Severity Projection (illustrative) 📈
- **Method**: Ridge polynomial regression trained on 500 synthetic rows.
- **What it is**: an illustration of how severity *could* evolve for a chosen
  trend (+1h to +6h). It does **not** model ocean currents and is **not** a
  pollution-spread forecast. The API response carries
  `notAPhysicalForecast: true`.

### 4. Marine Species Computer Vision Classifier 🐟
- **Model**: Transfer-learned **MobileNetV3-Small** (ImageNet-pretrained, 224×224).
- **Interactive Vision UI**: Users can click test samples (e.g., Hawksbill Turtle, Clownfish) or upload any fish photo. The AI scans and displays the species name with a confidence score.

### 5. Interactive Ocean Monitoring Map & Time Machine 🗺️⏳
- **Interactive Map**: Displays a worldwide dark-themed ocean map (Leaflet & OpenStreetMap) with colored pins for pollution hotspots, sensor buoys, and drone locations.
- **Ecosystem Time Machine**: Project ecosystem health across 1 Month, 6 Months, 1 Year, and 5 Year horizons.

---

## 🏗 System Architecture

```text
┌─────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (Next.js 16 + React 19)             │
│                                                                     │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐           │
│  │Dashboard │  │Ocean Map │  │Species   │  │Drone     │           │
│  │(Zustand) │  │(Leaflet) │  │Classifier│  │Command   │           │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘           │
│       └──────────────┴──────────────┴──────────────┘                │
│                              │                                      │
│                    SSE / REST API calls                             │
└──────────────────────────────┼──────────────────────────────────────┘
                               │
┌──────────────────────────────┼──────────────────────────────────────┐
│                    BACKEND (Express + TypeScript)                   │
│                              │                                      │
│  ┌───────────────────────────┼───────────────────────────┐          │
│  │                           ▼                           │          │
│  │  ┌─────────┐    ┌──────────────┐    ┌─────────────┐   │          │
│  │  │EventBus │───▶│  ML Worker   │───▶│  SSE Push   │   │          │
│  │  │(Queue)  │    │  (RAM model) │    │  (Live UI)  │   │          │
│  │  └─────────┘    └──────────────┘    └─────────────┘   │          │
│  │        │                                              │          │
│  │        ▼                                              │          │
│  │  ┌──────────────┐                                     │          │
│  │  │ PostgreSQL 16│  (Outbox, Missions, Audit, Telemetry)│          │
│  │  │ / SQLite Dev │                                     │          │
│  │  └──────────────┘                                     │          │
│  └───────────────────────────────────────────────────────┘          │
│                              │                                      │
│                    Python child_process                             │
└──────────────────────────────┼──────────────────────────────────────┘
                               │
┌──────────────────────────────┼──────────────────────────────────────┐
│                    ML ENGINE (Python 3.9+)                          │
│                              │                                      │
│  ┌───────────────────┐  ┌────────────────┐  ┌──────────────────┐    │
│  │ Isolation Forest  │  │ MobileNetV3    │  │ Ridge Polynomial │    │
│  │ (anomaly_model.pkl│  │ (species_      │  │ Regression       │    │
│  │ → Water Anomaly   │  │  classifier.pt)│  │ (forecast_       │    │
│  │   Detection       │  │ → Species CV   │  │  spread.py)      │    │
│  └───────────────────┘  └────────────────┘  └──────────────────┘    │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 🛠️ Tech Stack

### Frontend
- **Framework**: Next.js 16.4.6 (App Router), React 19
- **Styling**: Tailwind CSS, Vanilla CSS animations, Glassmorphism design tokens
- **State Management**: Zustand (App Store, Auth Store, Alerts Store)
- **Maps**: Leaflet, React-Leaflet, OpenStreetMap / CartoDB basemaps, NOAA NERRS & Argo GIS layers

### Backend
- **Runtime**: Node.js v22, Express 5 (TypeScript)
- **Database**: PostgreSQL 16 (`pg.Pool`, durable transactional outbox, migrations `001`–`005`; SQLite retained for local dev/tests)
- **Inter-Process Communication**: Node.js `child_process` NDJSON workers (`predict_server.py`, `classify_species_server.py`)
- **Validation**: Zod v4 schema validation on all API inputs

### Machine Learning & Data Science
- **Environment**: Python 3.11+ (3.13 in Docker runtime)
- **Libraries**: Scikit-Learn (`1.9.0`), NumPy (`2.5.1`), Pandas (`3.0.5`), Pillow (`13.0.0`), Joblib (`1.5.3`), CPU-only PyTorch (`2.15.0+cpu`) & torchvision
- **Models**:
  - `ml/anomaly_model.pkl` & `ml/coastal_anomaly_model.pkl`: Isolation Forest anomaly screening with domain/station applicability guards.
  - `ml/species_classifier.pt` & `ml/species_classifier.pkl`: MobileNetV3-Small (23 classes) with Random Forest fallback and uncertainty gating.

---

## 🚀 Getting Started & Demo Guide

### Prerequisites
- **Node.js**: `v18.x` or `v20.x+`
- **Python**: `3.9+` with `pip`
- **Git**

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/tiwariraman884/DeepSee.git
   cd DeepSee
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   npm --prefix backend install
   npm --prefix frontend install
   
   # Python ML dependencies
   pip install numpy pandas scikit-learn pillow joblib torch torchvision
   ```

3. **Setup Environment Variables**:
   ```bash
   cp .env.example .env
   ```

### Running the Development Environment

Start the frontend and backend servers in **separate terminals**:

```bash
npm run dev:frontend   # Next.js dashboard  → http://localhost:3000
npm run dev:backend    # Express API + SSE → http://localhost:5000
```

### Docker (Recommended 6-Service Stack)

```bash
docker compose --profile monitoring --profile proxy up -d --wait
```
Starts PostgreSQL 16, Backend, Frontend, Nginx reverse proxy (`127.0.0.1:8080`), Prometheus (`127.0.0.1:9090`), and Grafana (`127.0.0.1:3001`) using non-root containers (`uid=1000`).

### How to Demo
1. **Open Mission Control**: Go to `http://localhost:3000`.
2. **Test Chemical Spill**: Scroll down to the AI Anomaly Detector and click **`⚠️ Trigger Chemical Spill Scenario`**. Watch the AI flag the anomaly.
3. **Dispatch Drone**: Click **`🚁 Dispatch Nearest Drone for Emergency Inspection`** to send the drone to the spill site.
4. **Forecast Spread**: Use the AI Spread Forecast tool, set severity, and click **`Generate 6h Forecast`**.
5. **Species Scanner**: Go to the Biodiversity tab, select a test sample or upload a photo, and see the AI classification.

---

## 🛡️ Security & Reliability
- **Authentication**: HMAC-SHA256 session tokens (`exp` enforced, constant-time verification) in `HttpOnly`, `SameSite=Lax` cookies (`Secure` over HTTPS).
- **Signed Telemetry (Protocol v2)**: HMAC-SHA256 + timestamp freshness (`±120s`) + atomic `device_nonces` replay protection + DB-backed `device_credentials` rotation/revocation.
- **Input Validation & Audit**: Zod schemas validate request bodies; persistent audit logs record auth, device, mission, and admin actions.
- **Layered Rate Limiting**: Pre-auth IP burst guard + post-auth per-device rate limiting.
- **Secrets & Scans**: Fail-closed `AUTH_SECRET` and PostgreSQL requirement in production; `secret-scan.js` & Trivy container scanning.
- **Non-Operational Manual Screening**: `POST /api/sensors/predict` runs experimental screening only (`operational: false`) without dispatching drones.
- **Not implemented**: MFA, SSO.

---

## 📄 API Quick Reference

- `POST /api/sensors/predict`: Check telemetry for water quality anomalies.
- `POST /api/pollution/forecast`: Generate a 6-hour pollution spread trajectory.
- `POST /api/species/classify`: Base64 image to marine species classification.
- `GET /api/dashboard/overview`: Fetch real-time dashboard stats.

---

## 📜 License
Distributed under the **MIT License**. See `LICENSE` for more information.
