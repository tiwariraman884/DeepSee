# DeepSea Guardian — Final Integrated Regression Report (T08-C)

**Branch:** `fix/critical-stabilization`  
**Post-Edit Verification Date:** `2026-11-30`

## 1. Backend Verification (PostgreSQL 16)

- **TypeScript (`cd backend && npx tsc --noEmit`):** `BE_TSC_EXIT=0` (`0` errors).
- **Jest Regression (`npx jest --config jest.config.json --maxWorkers 1` against PG16 `deepsea_test`):**
  - `Test Suites: 32 passed, 32 total`
  - `Tests: 240 passed, 240 total`
  - `Snapshots: 0 total`
  - `Time: 198.015 s`
  - `JEST_EXIT=0`
- **Production Dependencies (`npm audit --omit=dev`):** `found 0 vulnerabilities`.

## 2. Frontend Verification

- **TypeScript (`cd frontend && npx tsc --noEmit`):** `TSC_EXIT=0` (`0` errors).
- **ESLint (`cd frontend && npm run lint`):** `LINT_EXIT=0` (`0` errors/warnings).
- **Unit Tests (`cd frontend && npm test`):** `36/36` passing (`FE_TEST_EXIT=0`).
- **Docker Production Build (`deepsea-t08-frontend:candidate`):** `96/96` routes built (`Next.js 16.4.6` webpack), `0` vulnerabilities.
- **Accessibility (`axe-core` `frontend/scripts/a11y-audit.mjs`):** `17/17` routes audited, `0` violation groups (`A11Y_EXIT=0`).
- **Production Dependencies (`npm audit --omit=dev`):** `found 0 vulnerabilities`.

## 3. Python ML & Security Verification

- **`python ml/verify_artifacts.py`:** `VERIFY_EXIT=0` (`IsolationForest`, `n_estimators=150`, `contamination=0.05`, `sklearn 1.9.0`, `numpy 2.5.1`, `pandas 3.0.5`, `joblib 1.5.3`).
- **`python ml/evaluate_anomaly.py`:** `EVAL_EXIT=0` (synthetic validation `Precision=0.811`, `Recall=0.702`, `F1=0.752`, `FPR=0.041`, `FNR=0.298`).
- **`node scripts/secret-scan.js --working-tree`:** `0` findings (`SCAN_EXIT=0`).
