# DeepSea Guardian (DeepSee)

**AI-assisted marine environmental monitoring, scientific data analysis and simulated underwater mission coordination.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![CI](https://github.com/tiwariraman884/DeepSee/actions/workflows/ci.yml/badge.svg)](https://github.com/tiwariraman884/DeepSee/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Status](https://img.shields.io/badge/Status-Pre--production-orange)](#development-status)

<p align="center">
  <img src="https://raw.githubusercontent.com/tiwariraman884/DeepSee/main/docs/production/screenshots/01-dashboard-initial.png" alt="DeepSea Guardian monitoring dashboard (development screenshot)" width="900">
</p>

[Overview](#overview) · [Architecture](#architecture) · [Getting started](#getting-started) · [ML and scientific data](#ml-and-scientific-data) · [Testing](#testing) · [Development status](#development-status) · [Contributing](#contributing)

## Overview

DeepSea Guardian is a software-first marine monitoring research and engineering project. It combines water-quality telemetry, anomaly screening, geospatial visualization, scientific data replay and a simulated underwater drone inspection pipeline in a unified mission-control platform.

The project is being developed toward production-quality software. Physical sensors, underwater communications, vehicle control and field validation are separate future milestones. Current demonstrations must not be interpreted as live ocean surveillance or operational pollution-response services.

### What the system does

- Ingests water temperature, pH, salinity, dissolved oxygen and turbidity, with explicit units, timestamps, source provenance and quality flags.
- Screens eligible telemetry for statistical anomalies and distinguishes unsupported model domains from normal readings.
- Persists alerts and coordinates simulated drone inspections using mission lifecycle states, availability and routing logic.
- Processes inspection imagery with an uncertainty-aware marine species classifier and generates incident reports.
- Provides live application updates through server-sent events (SSE), interactive maps, historical replay and operator dashboards.
- Supports scientific dataset imports from NOAA NERRS and Argo, deterministic simulation and traceable model artifacts.

## Architecture

```mermaid
flowchart TD
    A[Simulated telemetry / signed devices / dataset replay] --> B[Express API: authentication and validation]
    B --> C[(PostgreSQL 16: readings and transactional outbox)]
    C --> D[Durable outbox consumer]
    D --> E[Resident Python ML workers]
    E --> F{Model applicability and screening}
    F -->|Not applicable| G[Record screening status]
    F -->|No anomaly| G
    F -->|Anomaly| H[Persist alert]
    H --> I[Simulated mission dispatch]
    I --> J[Simulated inspection and vision analysis]
    J --> K[Incident report]
    G --> L[SSE / REST API]
    H --> L
    K --> L
    L --> M[Next.js mission-control dashboard]
    N[Prometheus / Grafana] -. Monitoring .-> B
```

The reference deployment is a modular monolith with a long-lived Express process and persistent Python workers. The PostgreSQL transactional outbox provides durable processing; in-process events and SSE deliver application updates. A conventional stateless serverless deployment is not the verified runtime for the complete system.

### Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS, Zustand, Leaflet |
| Backend | Node.js 22, Express 5, TypeScript, Zod 4 |
| Database | PostgreSQL 16, `pg.Pool`, SQL migrations, transactional outbox; SQLite for limited local development/tests |
| ML | Python, scikit-learn, NumPy, pandas, Joblib, Pillow, CPU PyTorch / torchvision |
| Model serving | Persistent NDJSON subprocesses; optional FastAPI HTTP transport |
| Runtime | Docker Compose, Nginx reverse proxy |
| Observability | Structured logs, Prometheus, Grafana |
| Security and CI | Signed telemetry, role-based authorization, audit logs, Jest, Node test runner, GitHub Actions, secret scanning, Trivy |

### Repository layout

```text
DeepSee/
├── frontend/             Next.js dashboard and UI
├── backend/              API, database, outbox, mission and vision logic
├── ml/                   Model artifacts, inference workers and evaluation
├── data/scientific/      Scientific samples, manifests and benchmarks
├── hardware/             Hardware integration assets (not field-validated)
├── deploy/               Reverse proxy configuration
├── monitoring/           Prometheus and Grafana configuration
├── scripts/              Verification, data import and database utilities
├── docs/audit/           Security and stabilization evidence
├── docs/production/      Architecture, runbooks and release tracking
└── .github/workflows/    CI and controlled deployment workflows
```

## ML and scientific data

| Component | Implementation | Interpretation |
| --- | --- | --- |
| Deep-ocean anomaly screening | Isolation Forest, synthetic baseline | Experimental screening; not verified pollution detection |
| Coastal anomaly screening | Isolation Forest, NOAA NERRS-derived baseline and station applicability guards | Unvalidated stations return `MODEL_NOT_APPLICABLE` |
| Species classification | MobileNetV3-Small, 23 classes; Random Forest fallback | Confidence and uncertainty states; external accuracy and OOD rejection require improvement |
| Severity projection | Ridge regression, illustrative +1h to +6h trend | Not a physical dispersion or ocean-current forecast |
| Scientific replay | NOAA NERRS and Argo records with provenance | Historical observations, not live telemetry |

Model outputs must be interpreted alongside acquisition mode, units, missing features, timestamps and domain applicability. Synthetic anomalies are not independently labelled marine pollution events. Candidate models in the repository are evaluation artifacts, not automatically promoted production models.

See [model registry](ml/model_registry.json), [domain applicability](docs/production/MODEL_DOMAIN_APPLICABILITY.md), [data provenance policy](docs/production/DATA_PROVENANCE_POLICY.md) and [scientific data sources](docs/production/SCIENTIFIC_DATA_SOURCE_REGISTRY.md).

## Getting started

### Prerequisites

- Git and Docker with Docker Compose v2 for the recommended reference stack.
- Docker Desktop with a functioning Linux container runtime on Windows, or a compatible Linux Docker installation.
- Node.js 22 and Python for native development only. Use the runtime and pinned dependencies documented in the repository; Docker is preferred for ML compatibility.

### 1. Clone the repository

```bash
git clone https://github.com/tiwariraman884/DeepSee.git
cd DeepSee
```

**Team handoff (1 December 2026):** the updated integration snapshot was published on `team-update-20261201-160610`. If it has not yet been merged into `main`, use:

```bash
git fetch origin
git switch --track origin/team-update-20261201-160610
```

After the approved integration is merged, use the updated `main` as the development baseline. Do not merge old rewritten branches blindly or force-push shared history.

### 2. Configure local secrets

Windows PowerShell:

```powershell
Copy-Item .env.staging.example .env
notepad .env
```

Linux/macOS:

```bash
cp .env.staging.example .env
```

Replace all example credentials before starting the stack. Configure these values in the local, untracked `.env` file:

| Variable | Purpose |
| --- | --- |
| `AUTH_SECRET` | Unique shared authentication secret, at least 32 characters |
| `ADMIN_EMAIL` | Local administrator identity |
| `ADMIN_PASSWORD` | Unique local administrator password |
| `POSTGRES_PASSWORD` | Unique PostgreSQL password; use a URL-safe value for Compose's database URL |
| `GRAFANA_ADMIN_PASSWORD` | Required for the monitoring profile |
| `ESP32_DEVICE_KEYS` / `ESP32_DEVICE_KEY` | Optional provisioned device credentials; signed ingestion is enabled by default |

See the [environment configuration reference](docs/production/ENVIRONMENT_CONFIGURATION_REFERENCE.md). Do not commit `.env`, actual credentials, database backups or redaction rule files. Do not reuse any historical credential.

### 3. Start the reference stack

```bash
docker compose --profile proxy --profile monitoring up -d --build --wait
docker compose --profile proxy --profile monitoring ps
```

| Service | Local endpoint |
| --- | --- |
| Frontend | http://localhost:3000 |
| Backend readiness | http://localhost:5000/api/ready |
| Nginx staging proxy | http://127.0.0.1:8080 |
| Prometheus | http://127.0.0.1:9090 |
| Grafana | http://127.0.0.1:3001 |

This is a local development/staging configuration, not a public deployment. The frontend and backend ports are published by Compose; use a trusted network and follow the deployment runbook before exposing any service.

To stop without deleting persistent data:

```bash
docker compose --profile proxy --profile monitoring down
```

### 4. Explore the software demo

1. Open the frontend or local staging proxy and authenticate with your configured account.
2. Inspect the dashboard, sensor readings and source-provenance labels.
3. Run a supported simulation scenario or replay an imported scientific dataset.
4. Inspect alert, simulated mission and report states, and observe SSE updates.
5. Explore the AI and species-classification tools; review uncertainty and model-domain limitations.

The manual prediction endpoint is screening-only and does not authorize operational drone dispatch.

### Native development (optional)

See the [supported platform matrix](docs/production/SUPPORTED_PLATFORM_MATRIX.md) and [deployment guide](docs/production/PRODUCTION_DEPLOYMENT_GUIDE.md) before using native Windows/Python. Configure an isolated PostgreSQL database and the backend/frontend environment; do not connect development tests to a shared production database.

```bash
npm --prefix backend ci --legacy-peer-deps
npm --prefix frontend ci
python -m pip install -r ml/requirements.txt
```

The CPU PyTorch species runtime requires its additional compatible dependencies; the Compose image is the reference environment. Start the backend and frontend in separate terminals after configuration:

```bash
npm run dev:backend
```

```bash
npm run dev:frontend
```

## Testing

Use a dedicated test database and test credentials. Review CI configuration before running backend integration tests.

```bash
npm --prefix backend test
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run typecheck
python -m unittest discover -s ml -p 'test_http.py' -v
node scripts/secret-scan.js --working-tree
```

For CI evidence, see [GitHub Actions](https://github.com/tiwariraman884/DeepSee/actions) and the [CI workflow](.github/workflows/ci.yml). Earlier integrated test results are historical evidence, not a guarantee that every later commit passes. Hosted CI, deployment checks and the final continuous soak remain release gates.

## Security and reliability

- HTTP-only session cookies, token expiry, role-based access checks and input validation.
- HMAC-SHA256 telemetry signing (protocol v2), timestamp freshness and persisted nonce replay protection.
- Device credential lifecycle, audit logging, rate limiting and idempotent reading ingestion.
- PostgreSQL persistence, durable outbox leases/retries and recovery controls.
- Local secret scanning, container vulnerability scanning and backup/restore tooling.

A clean working-tree or new-commit scan does not prove historical credential removal. External credential rotation, coordinated Git history remediation and hosted verification are still pending. Do not use the repository as a public production deployment until the release blockers are addressed.

## Development status

**Pre-production software release candidate; public deployment blocked.**

The recorded FPC register contains 45 items: **32 resolved and 13 open**. This is issue closure, not a percentage of production readiness. Local evidence exists for S01–S11, T05–T08 and RFPC remediation, but full release acceptance has not been granted.

| Remaining gate | FPC items |
| --- | --- |
| External secrets and secure repository integration | 001, 002, 003 |
| Off-site backup and database/platform decisions | 012, 013, 014 |
| Independent environmental and species validation | 016, 029 |
| Manual accessibility verification | 033 |
| Container security and hosted CI/CD | 039, 040 |
| Continuous 72-hour soak and secure public deployment | 043, 015 |

Latest team handoff: forward-integration code was published as commit `869b262` on `team-update-20261201-160610` after local merge and new-commit secret checks. This does not close historical Git security findings, hosted CI/CD or field-validation gates. Consult the actual PR and workflow results for integration status.

Next priorities: finish RFPC remediation, verify the remaining production gates, complete T09 continuous soak, then pursue authorized S12 public deployment. Physical underwater hardware integration and field trials remain deferred.

Authoritative references:

- [Master phase tracker](docs/production/MASTER_PHASE_TRACKER.md)
- [Pending issues register](docs/production/PENDING_ISSUES_REGISTER.md)
- [Final production closure](docs/production/FINAL_PRODUCTION_CLOSURE.md)
- [Operator actions](docs/production/OPERATOR_ACTIONS.md)
- [Production deployment guide](docs/production/PRODUCTION_DEPLOYMENT_GUIDE.md)
- [Team repository migration guide](docs/production/TEAM_REPOSITORY_MIGRATION_GUIDE.md)

## Contributing

Start each task from the current approved baseline. Use a dedicated feature branch, commit focused changes, run affected tests and open a pull request. Review CI and secret checks before merging. Never force-push shared branches or publish sensitive data. Do not promote experimental models, mutate live infrastructure or enable physical vehicle commands without the relevant approvals.

```bash
git switch main
git pull --ff-only origin main
git switch -c feature/your-task
```

Use the above workflow once the team integration is merged; until then coordinate with the team lead on the published handoff branch. Do not discard unmerged local RFPC work when synchronizing.

## License

Released under the [MIT License](LICENSE). External scientific datasets, model-training material and third-party assets remain subject to their own attribution and licensing requirements.
