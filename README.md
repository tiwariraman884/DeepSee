# DeepSea Guardian (DeepSee) 🌊🤖

> **AI-Powered Autonomous Ocean Ecosystem Monitoring & Mission Control Platform**

DeepSea Guardian is an end-to-end intelligent marine intelligence platform designed to monitor deep-sea water quality, detect pollution anomalies with machine learning, forecast 6-hour pollution drift trajectories, classify marine biodiversity using computer vision, and orchestrate autonomous drone response fleets.

---

## 🌟 Key Features

### 1. 🧠 Live ML-Powered Water Quality Anomaly Detection
- **Model**: Scikit-learn **Isolation Forest** trained on marine physical-chemical telemetry (pH, Turbidity, Dissolved Oxygen, Salinity, Temperature).
- **Interactive Scenarios**: Instant Clean Ocean baseline testing & 1-click **Chemical Spill Simulation**.
- **Real-Time Alerting**: Dispatches automated critical alerts across the system mesh upon detecting anomalous water states.

### 2. 🚁 Autonomous Drone Fleet Dispatch
- **Live Response Dispatch**: Automatically activates nearest available autonomous underwater drone (e.g., ***REMOVED***AquaDrone-Alpha***REMOVED***) with real-time ETA calculations and telemetry streaming upon anomaly verification.

### 3. 📈 AI Pollution Spread & Trajectory Forecast
- **Model**: Polynomial & dynamic non-linear trend model for projecting next 6 hours of pollution drift and severity progression (***REMOVED***1h to ***REMOVED***6h).

### 4. 🐟 Computer Vision Marine Species Classifier
- **Model**: Multi-channel color histogram ***REMOVED*** spatial pixel feature classifier for identifying vulnerable marine species (e.g., Hawksbill Turtle, Blue Whale, Clownfish, Hammerhead Shark, Dolphins).
- **Interactive Vision**: Drag-and-drop fish photo upload ***REMOVED*** 1-click test marine sample feeds with real-time confidence scores.

### 5. 🗺️ Real-Time Ocean Monitoring Map & Mission Control Dashboard
- Interactive geospatial map tracking pollution hotspots, drone telemetry, and sensor clusters.
- Real-time KPI telemetry (Ocean Health Index, Active Drones, Hotspot counters).
- Time Machine projection engine for modeling ocean health across 1-month to 5-year horizons.

---

## 🛠️ Architecture & Tech Stack

***REMOVED******REMOVED******REMOVED***
DeepSea/
├── frontend/       # Next.js 15 (App Router), React 19, Tailwind CSS, Leaflet, Framer Motion, Zustand
├── backend/        # Node.js, Express, TypeScript, SQLite / Better-SQLite3, WebSocket / Polling Mesh
└── ml/             # Python (Scikit-Learn, Pandas, NumPy, Pillow, Joblib)
***REMOVED******REMOVED******REMOVED***

- **Frontend**: Next.js 15 (App Router), TypeScript, Tailwind CSS, Framer Motion, Lucide Icons, Leaflet Maps.
- **Backend**: Node.js, Express, TypeScript, SQLite (***REMOVED***better-sqlite3***REMOVED***), Child Process ML pipeline integration.
- **Machine Learning**: Python 3, Scikit-Learn (Isolation Forest, Logistic Regression, Feature Extractors), NumPy, Pandas, Pillow.

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js**: v18***REMOVED*** (v20***REMOVED*** recommended)
- **Python**: v3.9***REMOVED*** with ***REMOVED***pip***REMOVED***
- **npm** or **yarn** / **pnpm**

### 2. Installation

1. **Clone the Repository**:
   ***REMOVED******REMOVED******REMOVED***bash
   git clone https://github.com/tiwariraman884/DeepSee.git
   cd DeepSee
   ***REMOVED******REMOVED******REMOVED***

2. **Install Root, Frontend & Backend Dependencies**:
   ***REMOVED******REMOVED******REMOVED***bash
   npm install
   npm --prefix backend install
   npm --prefix frontend install
   ***REMOVED******REMOVED******REMOVED***

3. **Install Python ML Dependencies**:
   ***REMOVED******REMOVED******REMOVED***bash
   pip install numpy pandas scikit-learn pillow joblib
   ***REMOVED******REMOVED******REMOVED***

### 3. Running the Platform

To start both the Frontend, Backend, and Live Telemetry simultaneously:

***REMOVED******REMOVED******REMOVED***bash
npm run dev
***REMOVED******REMOVED******REMOVED***

- **Frontend Dashboard**: [http://localhost:3000](http://localhost:3000)
- **Backend API**: [http://localhost:5000](http://localhost:5000)

---

## 🔒 Confidentiality & Security
Sensitive credentials and local database storage (***REMOVED***.env***REMOVED***, ***REMOVED***.env.local***REMOVED***, ***REMOVED***.data/***REMOVED***, SQLite databases) are excluded from the repository. Use ***REMOVED***.env.example***REMOVED*** to configure custom environment variables.

---

## 📄 License
MIT License. Developed for Marine Ecosystem Conservation and Advanced Deep-Sea Autonomous Intelligence.
