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

### 3. 📈 AI Pollution Spread & 6-Hour Trajectory Forecast
- **Model**: Polynomial non-linear drift model factoring in initial severity and environmental trends (***REMOVED***increasing***REMOVED***, ***REMOVED***stable***REMOVED***, ***REMOVED***decreasing***REMOVED***).
- **Visual Trajectory**: Renders hour-by-hour (***REMOVED***1h to ***REMOVED***6h) predictive severity progression curves.

### 4. 🐟 Marine Species Computer Vision Classifier
- **Model**: Multi-channel color histogram and spatial pixel feature classifier for marine biodiversity.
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
        SpreadModel["Spread Regressor (forecast_spread.py)"]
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
- **Libraries**: Scikit-Learn, NumPy, Pandas, Pillow (PIL), Joblib
- **Pre-trained Models**:
  - ***REMOVED***ml/anomaly_model.pkl***REMOVED***: Isolation Forest for multi-dimensional water quality telemetry
  - ***REMOVED***ml/species_classifier.pkl***REMOVED***: Multi-class marine life visual classifier

---

## 🤖 Machine Learning Pipelines

| Task | Model | Input Features | Output |
|---|---|---|---|
| **Water Anomaly Detection** | Isolation Forest (***REMOVED***anomaly_model.pkl***REMOVED***) | Temperature (°C), pH Level, Salinity (PSU), Dissolved Oxygen (mg/L), Turbidity (NTU) | ***REMOVED***isAnomaly: boolean***REMOVED***, ***REMOVED***status: string***REMOVED*** |
| **Pollution Spread Forecast** | Polynomial Spread Regressor (***REMOVED***forecast_spread.py***REMOVED***) | Current Severity (1-10), Trend (***REMOVED***increasing***REMOVED***, ***REMOVED***stable***REMOVED***, ***REMOVED***decreasing***REMOVED***) | 6-hour hourly projection array ***REMOVED***[{hour, label, severity}]***REMOVED*** |
| **Species Vision Classifier** | Feature Extractor ***REMOVED*** Classifier (***REMOVED***species_classifier.pkl***REMOVED***) | Base64-encoded RGB Image (32x32 normalized) | ***REMOVED***species: string***REMOVED***, ***REMOVED***confidence: float (0.0 - 1.0)***REMOVED*** |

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
  "species": "Hawksbill Turtle",
  "confidence": 0.942
}
***REMOVED******REMOVED******REMOVED***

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
│   ├── src/
│   │   ├── app/              # Next.js App Router (dashboard, species, map, drones, alerts, etc.)
│   │   ├── components/       # UI design system & AI capability cards
│   │   │   ├── ai/           # AnomalyDetector, PollutionForecast, SpeciesClassifier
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
│   ├── species_classifier.pkl        # Trained Marine Vision model
│   ├── ocean_sensor_data.csv         # Physical-chemical training dataset
│   ├── predict.py                    # Anomaly detector execution script
│   ├── forecast_spread.py            # Spread trajectory regressor
│   ├── classify_species.py           # Species computer vision classification script
│   ├── train_anomaly_detector.py     # Training script for anomaly model
│   └── train_species_classifier.py   # Training script for vision classifier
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

Start both frontend and backend dev servers concurrently:
***REMOVED******REMOVED******REMOVED***bash
npm run dev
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
