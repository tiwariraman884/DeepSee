# DeepSea Guardian (DeepSee) 🌊📘

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com/tiwariraman884/DeepSee/actions)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![Python](https://img.shields.io/badge/Python-3.9***REMOVED***-blue.svg)](https://www.python.org/)

> ## ⚠️ Status: stabilised prototype — not production-ready
>
> This repository is an **engineering prototype**. Please read this before
> relying on anything it displays:
>
> - **No real ocean data.** The anomaly model was trained on a dataset produced
>   by ***REMOVED***ml/generate_dataset.py***REMOVED*** (***REMOVED***random.uniform***REMOVED*** over hand-picked ranges). Its
>   published metrics (P 0.811 / R 0.702 / F1 0.752) are **synthetic-validation**
>   results, not field performance.
> - **No satellite pipeline.** Despite older copy, nothing ingests Sentinel-2,
>   Landsat or MODIS.
> - **No hardware validation.** There is no evidence in this repository of a
>   sustained physical deployment.
> - **Drone inspections and camera feeds are SIMULATED**, and are labelled as such
>   in the UI.
> - **The pollution "forecast" is an illustrative severity projection** from a
>   synthetic-data model. It has no currents/wind/bathymetry input and cannot
>   predict spill movement.
> - **The reference deployment is Docker Compose** (single backend process).
>   Vercel cannot run the ingestion pipeline; ***REMOVED***/api/sensors/ingest***REMOVED*** returns
>   ***REMOVED***503 INGEST_UNAVAILABLE***REMOVED*** there rather than pretending to queue.
> - **A leaked admin credential remains in Git history.** Rotate it — see
>   [***REMOVED***docs/audit/CREDENTIAL_ROTATION.md***REMOVED***](docs/audit/CREDENTIAL_ROTATION.md).
>
> Full evidence, executed commands and remaining limitations:
> [***REMOVED***docs/audit/FINAL_RELEASE_REPORT.md***REMOVED***](docs/audit/FINAL_RELEASE_REPORT.md).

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
│                        FRONTEND (Next.js 15 ***REMOVED*** React 19)             │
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
│  │  │ SQLite (WAL) │                                     │          │
│  │  │ Telemetry DB │                                     │          │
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
- **Framework**: Next.js 15.1 (App Router), React 19
- **Styling**: Tailwind CSS, Vanilla CSS animations, Glassmorphism design tokens
- **State Management**: Zustand (App Store, Auth Store, Alerts Store)
- **Maps**: Leaflet, React-Leaflet, CartoDB Dark Matter basemaps

### Backend
- **Runtime**: Node.js v20***REMOVED***, Express (TypeScript)
- **Database**: SQLite (***REMOVED***better-sqlite3***REMOVED***) for persistent missions, telemetry, and alerts
- **Inter-Process Communication**: Node.js ***REMOVED***child_process***REMOVED*** execution of Python ML subroutines
- **Validation**: Zod schema validation on all API inputs

### Machine Learning & Data Science
- **Environment**: Python 3.9***REMOVED***
- **Libraries**: Scikit-Learn, NumPy, Pandas, Pillow (PIL), Joblib, PyTorch, torchvision
- **Models**:
  - ***REMOVED***ml/anomaly_model.pkl***REMOVED***: Isolation Forest for water quality telemetry.
  - ***REMOVED***ml/species_classifier.pt***REMOVED***: Transfer-learned MobileNetV3-Small classifier.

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

### Docker (One-Command Setup)

***REMOVED******REMOVED******REMOVED***bash
docker-compose up --build
***REMOVED******REMOVED******REMOVED***
This starts both the backend (port 5000) and frontend (port 3000) in containers.

### How to Demo
1. **Open Mission Control**: Go to ***REMOVED***http://localhost:3000***REMOVED***.
2. **Test Chemical Spill**: Scroll down to the AI Anomaly Detector and click *****REMOVED***⚠️ Trigger Chemical Spill Scenario***REMOVED*****. Watch the AI flag the anomaly.
3. **Dispatch Drone**: Click *****REMOVED***🚁 Dispatch Nearest Drone for Emergency Inspection***REMOVED***** to send the drone to the spill site.
4. **Forecast Spread**: Use the AI Spread Forecast tool, set severity, and click *****REMOVED***Generate 6h Forecast***REMOVED*****.
5. **Species Scanner**: Go to the Biodiversity tab, select a test sample or upload a photo, and see the AI classification.

---

## 🛡️ Security & Best Practices
- **Authentication**: HMAC-SHA256 session tokens (mandatory ***REMOVED***exp***REMOVED***, constant-time
  verification) in httpOnly, SameSite=Lax cookies; ***REMOVED***Secure***REMOVED*** in production.
- **Input Validation**: Zod schemas validate API request bodies; the PyTorch/
  sklearn scripts receive structured JSON, not interpolated strings.
- **Authorisation**: two roles (***REMOVED***user***REMOVED***, ***REMOVED***admin***REMOVED***); admin-only routes enforced
  server-side; device credentials bound to a single sensor id.
- **Rate Limiting**: 100 req/min per IP, 5 req/min for auth attempts.
- **Secrets**: ***REMOVED***.env***REMOVED*** and database files are git-ignored; the server refuses to
  start without ***REMOVED***AUTH_SECRET***REMOVED***.
- **Graceful Degradation**: a failed ML inference stores telemetry and reports
  ***REMOVED***modelStatus: "unavailable"***REMOVED*** — it never reports "normal".
- **Not implemented**: MFA, SSO, audit logging, replay protection, ingestion
  idempotency. Do not assume them.

---

## 📄 API Quick Reference

- ***REMOVED***POST /api/sensors/predict***REMOVED***: Check telemetry for water quality anomalies.
- ***REMOVED***POST /api/pollution/forecast***REMOVED***: Generate a 6-hour pollution spread trajectory.
- ***REMOVED***POST /api/species/classify***REMOVED***: Base64 image to marine species classification.
- ***REMOVED***GET /api/dashboard/overview***REMOVED***: Fetch real-time dashboard stats.

---

## 📜 License
Distributed under the **MIT License**. See ***REMOVED***LICENSE***REMOVED*** for more information.
