# DeepSea Guardian (DeepSee) 🌊📘

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com/tiwariraman884/DeepSee/actions)
[![Next.js](https://img.shields.io/badge/Next.js-16.4-black?logo=next.js)](https://nextjs.org/)
[![Python](https://img.shields.io/badge/Python-3.11***REMOVED***-blue.svg)](https://www.python.org/)

> ## ⚠️ Status: Release Candidate (***REMOVED***PUBLIC_DEPLOYMENT_BLOCKED***REMOVED*** pending operator & scientific gates)
>
> **DeepSea Guardian** has completed integrated software verification (***REMOVED***T08***REMOVED*** ***REMOVED*** ***REMOVED***RFPC-A/B/C***REMOVED***), with **32/45** FPC items resolved and **13** remaining operator-dependent, long-duration (***REMOVED***72h***REMOVED*** soak), or scientific-evidence items. Please note:
>
> - **Environmental Anomaly Models:** ***REMOVED***ml/anomaly_model.pkl***REMOVED*** (deep-ocean, synthetic baseline) and ***REMOVED***ml/coastal_anomaly_model.pkl***REMOVED*** (trained on unlabelled NOAA NERRS SWMP stations ***REMOVED***apaebwq***REMOVED***, ***REMOVED***elksmwq***REMOVED***, ***REMOVED***pdbbywq***REMOVED***) are **AI-assisted screening models** (***REMOVED***FPC-016***REMOVED*** remains ***REMOVED***OPEN***REMOVED***: unvalidated for general pollution ground truth; unvalidated observed stations return ***REMOVED***MODEL_NOT_APPLICABLE***REMOVED***).
> - **Species Classifier:** CPU-only **MobileNetV3-Small** (***REMOVED***ml/species_classifier.pt***REMOVED***, 23 classes) with Random Forest fallback (***REMOVED***ml/species_classifier.pkl***REMOVED***) and ***REMOVED***IDENTIFIED***REMOVED*** / ***REMOVED***UNCERTAIN***REMOVED*** / ***REMOVED***UNSUPPORTED_INPUT***REMOVED*** / ***REMOVED***INVALID_INPUT***REMOVED*** states (***REMOVED***FPC-029***REMOVED*** remains ***REMOVED***OPEN***REMOVED***: real-world OOD evaluation shows high false acceptance on unsupported taxa).
> - **No satellite pipeline & no physical marine field validation:** Drone inspections and camera feeds are **simulated** and labelled as such in the UI.
> - **Pollution "forecast":** Ridge regression severity projection (***REMOVED***notAPhysicalForecast: true***REMOVED***); does not model ocean currents or spill dispersion.
> - **Reference Deployment:** 6-service Docker Compose stack (***REMOVED***postgres:16-alpine***REMOVED***, ***REMOVED***backend***REMOVED***, ***REMOVED***frontend***REMOVED***, ***REMOVED***nginx:1.31.10-alpine***REMOVED***, ***REMOVED***prometheus***REMOVED***, ***REMOVED***grafana***REMOVED***).
> - **Closure & Blockers:** See [***REMOVED***docs/production/FINAL_PRODUCTION_CLOSURE.md***REMOVED***](docs/production/FINAL_PRODUCTION_CLOSURE.md), [***REMOVED***docs/production/PENDING_ISSUES_REGISTER.md***REMOVED***](docs/production/PENDING_ISSUES_REGISTER.md), and [***REMOVED***docs/production/OPERATOR_ACTIONS.md***REMOVED***](docs/production/OPERATOR_ACTIONS.md).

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

***REMOVED******REMOVED******REMOVED***text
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
***REMOVED******REMOVED******REMOVED***

---

## ✨ Key Features Explained Simply

### 1. ML Water Quality Anomaly Detector & Chemical Spill Simulator 🧪
- **Algorithm**: Scikit-Learn **Isolation Forest** unsupervised anomaly detector.
- **How it works**: Monitors water metrics (pH, oxygen, turbidity). If a chemical spill occurs, the water becomes acidic, oxygen drops, and water becomes murky.
- **Interactive Scenarios**: Test with a "Clean Ocean Baseline" or "⚠️ Trigger Chemical Spill Scenario".

### 2. Autonomous Drone Fleet Dispatch 🚁
- **Mission Control**: Tracks active drone units across sectors.
- **Emergency Dispatch**: Computes the nearest available drone route and dispatches ***REMOVED***AquaDrone-Alpha***REMOVED*** instantly for live video inspection.

### 3. Pollution Severity Projection (illustrative) 📈
- **Method**: Ridge polynomial regression trained on 500 synthetic rows.
- **What it is**: an illustration of how severity *could* evolve for a chosen
  trend (***REMOVED***1h to ***REMOVED***6h). It does **not** model ocean currents and is **not** a
  pollution-spread forecast. The API response carries
  ***REMOVED***notAPhysicalForecast: true***REMOVED***.

### 4. Marine Species Computer Vision Classifier 🐟
- **Model**: Transfer-learned **MobileNetV3-Small** (ImageNet-pretrained, 224×224).
- **Interactive Vision UI**: Users can click test samples (e.g., Hawksbill Turtle, Clownfish) or upload any fish photo. The AI scans and displays the species name with a confidence score.

### 5. Interactive Ocean Monitoring Map & Time Machine 🗺️⏳
- **Interactive Map**: Displays a worldwide dark-themed ocean map (Leaflet & OpenStreetMap) with colored pins for pollution hotspots, sensor buoys, and drone locations.
- **Ecosystem Time Machine**: Project ecosystem health across 1 Month, 6 Months, 1 Year, and 5 Year horizons.

---

## 🏗 System Architecture

***REMOVED******REMOVED******REMOVED***text
┌─────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (Next.js 16 ***REMOVED*** React 19)             │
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
│                    BACKEND (Express ***REMOVED*** TypeScript)                   │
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
│                    ML ENGINE (Python 3.9***REMOVED***)                          │
│                              │                                      │
│  ┌───────────────────┐  ┌────────────────┐  ┌──────────────────┐    │
│  │ Isolation Forest  │  │ MobileNetV3    │  │ Ridge Polynomial │    │
│  │ (anomaly_model.pkl│  │ (species_      │  │ Regression       │    │
│  │ → Water Anomaly   │  │  classifier.pt)│  │ (forecast_       │    │
│  │   Detection       │  │ → Species CV   │  │  spread.py)      │    │
│  └───────────────────┘  └────────────────┘  └──────────────────┘    │
└─────────────────────────────────────────────────────────────────────┘
***REMOVED******REMOVED******REMOVED***

---

## 🛠️ Tech Stack

### Frontend
- **Framework**: Next.js 16.4.6 (App Router), React 19
- **Styling**: Tailwind CSS, Vanilla CSS animations, Glassmorphism design tokens
- **State Management**: Zustand (App Store, Auth Store, Alerts Store)
- **Maps**: Leaflet, React-Leaflet, OpenStreetMap / CartoDB basemaps, NOAA NERRS & Argo GIS layers

### Backend
- **Runtime**: Node.js v22, Express 5 (TypeScript)
- **Database**: PostgreSQL 16 (***REMOVED***pg.Pool***REMOVED***, durable transactional outbox, migrations ***REMOVED***001***REMOVED***–***REMOVED***005***REMOVED***; SQLite retained for local dev/tests)
- **Inter-Process Communication**: Node.js ***REMOVED***child_process***REMOVED*** NDJSON workers (***REMOVED***predict_server.py***REMOVED***, ***REMOVED***classify_species_server.py***REMOVED***)
- **Validation**: Zod v4 schema validation on all API inputs

### Machine Learning & Data Science
- **Environment**: Python 3.11***REMOVED*** (3.13 in Docker runtime)
- **Libraries**: Scikit-Learn (***REMOVED***1.9.0***REMOVED***), NumPy (***REMOVED***2.5.1***REMOVED***), Pandas (***REMOVED***3.0.5***REMOVED***), Pillow (***REMOVED***13.0.0***REMOVED***), Joblib (***REMOVED***1.5.3***REMOVED***), CPU-only PyTorch (***REMOVED***2.15.0***REMOVED***cpu***REMOVED***) & torchvision
- **Models**:
  - ***REMOVED***ml/anomaly_model.pkl***REMOVED*** & ***REMOVED***ml/coastal_anomaly_model.pkl***REMOVED***: Isolation Forest anomaly screening with domain/station applicability guards.
  - ***REMOVED***ml/species_classifier.pt***REMOVED*** & ***REMOVED***ml/species_classifier.pkl***REMOVED***: MobileNetV3-Small (23 classes) with Random Forest fallback and uncertainty gating.

---

## 🚀 Getting Started & Demo Guide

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

2. **Install Dependencies**:
   ***REMOVED******REMOVED******REMOVED***bash
   npm install
   npm --prefix backend install
   npm --prefix frontend install
   
   # Python ML dependencies
   pip install numpy pandas scikit-learn pillow joblib torch torchvision
   ***REMOVED******REMOVED******REMOVED***

3. **Setup Environment Variables**:
   ***REMOVED******REMOVED******REMOVED***bash
   cp .env.example .env
   ***REMOVED******REMOVED******REMOVED***

### Running the Development Environment

Start the frontend and backend servers in **separate terminals**:

***REMOVED******REMOVED******REMOVED***bash
npm run dev:frontend   # Next.js dashboard  → http://localhost:3000
npm run dev:backend    # Express API ***REMOVED*** SSE → http://localhost:5000
***REMOVED******REMOVED******REMOVED***

### Docker (Recommended 6-Service Stack)

***REMOVED******REMOVED******REMOVED***bash
docker compose --profile monitoring --profile proxy up -d --wait
***REMOVED******REMOVED******REMOVED***
Starts PostgreSQL 16, Backend, Frontend, Nginx reverse proxy (***REMOVED***127.0.0.1:8080***REMOVED***), Prometheus (***REMOVED***127.0.0.1:9090***REMOVED***), and Grafana (***REMOVED***127.0.0.1:3001***REMOVED***) using non-root containers (***REMOVED***uid=1000***REMOVED***).

### How to Demo
1. **Open Mission Control**: Go to ***REMOVED***http://localhost:3000***REMOVED***.
2. **Test Chemical Spill**: Scroll down to the AI Anomaly Detector and click *****REMOVED***⚠️ Trigger Chemical Spill Scenario***REMOVED*****. Watch the AI flag the anomaly.
3. **Dispatch Drone**: Click *****REMOVED***🚁 Dispatch Nearest Drone for Emergency Inspection***REMOVED***** to send the drone to the spill site.
4. **Forecast Spread**: Use the AI Spread Forecast tool, set severity, and click *****REMOVED***Generate 6h Forecast***REMOVED*****.
5. **Species Scanner**: Go to the Biodiversity tab, select a test sample or upload a photo, and see the AI classification.

---

## 🛡️ Security & Reliability
- **Authentication**: HMAC-SHA256 session tokens (***REMOVED***exp***REMOVED*** enforced, constant-time verification) in ***REMOVED***HttpOnly***REMOVED***, ***REMOVED***SameSite=Lax***REMOVED*** cookies (***REMOVED***Secure***REMOVED*** over HTTPS).
- **Signed Telemetry (Protocol v2)**: HMAC-SHA256 ***REMOVED*** timestamp freshness (***REMOVED***±120s***REMOVED***) ***REMOVED*** atomic ***REMOVED***device_nonces***REMOVED*** replay protection ***REMOVED*** DB-backed ***REMOVED***device_credentials***REMOVED*** rotation/revocation.
- **Input Validation & Audit**: Zod schemas validate request bodies; persistent audit logs record auth, device, mission, and admin actions.
- **Layered Rate Limiting**: Pre-auth IP burst guard ***REMOVED*** post-auth per-device rate limiting.
- **Secrets & Scans**: Fail-closed ***REMOVED***AUTH_SECRET***REMOVED*** and PostgreSQL requirement in production; ***REMOVED***secret-scan.js***REMOVED*** & Trivy container scanning.
- **Non-Operational Manual Screening**: ***REMOVED***POST /api/sensors/predict***REMOVED*** runs experimental screening only (***REMOVED***operational: false***REMOVED***) without dispatching drones.
- **Not implemented**: MFA, SSO.

---

## 📄 API Quick Reference

- ***REMOVED***POST /api/sensors/predict***REMOVED***: Check telemetry for water quality anomalies.
- ***REMOVED***POST /api/pollution/forecast***REMOVED***: Generate a 6-hour pollution spread trajectory.
- ***REMOVED***POST /api/species/classify***REMOVED***: Base64 image to marine species classification.
- ***REMOVED***GET /api/dashboard/overview***REMOVED***: Fetch real-time dashboard stats.

---

## 📜 License
Distributed under the **MIT License**. See ***REMOVED***LICENSE***REMOVED*** for more information.
