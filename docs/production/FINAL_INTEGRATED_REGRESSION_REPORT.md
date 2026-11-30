# DeepSea Guardian — Final Integrated Regression Report (T08-C)

**Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***  
**Post-Edit Verification Date:** ***REMOVED***2026-11-30***REMOVED***

## 1. Backend Verification (PostgreSQL 16)

- **TypeScript (***REMOVED***cd backend && npx tsc --noEmit***REMOVED***):** ***REMOVED***BE_TSC_EXIT=0***REMOVED*** (***REMOVED***0***REMOVED*** errors).
- **Jest Regression (***REMOVED***npx jest --config jest.config.json --maxWorkers 1***REMOVED*** against PG16 ***REMOVED***deepsea_test***REMOVED***):**
  - ***REMOVED***Test Suites: 32 passed, 32 total***REMOVED***
  - ***REMOVED***Tests: 240 passed, 240 total***REMOVED***
  - ***REMOVED***Snapshots: 0 total***REMOVED***
  - ***REMOVED***Time: 198.015 s***REMOVED***
  - ***REMOVED***JEST_EXIT=0***REMOVED***
- **Production Dependencies (***REMOVED***npm audit --omit=dev***REMOVED***):** ***REMOVED***found 0 vulnerabilities***REMOVED***.

## 2. Frontend Verification

- **TypeScript (***REMOVED***cd frontend && npx tsc --noEmit***REMOVED***):** ***REMOVED***TSC_EXIT=0***REMOVED*** (***REMOVED***0***REMOVED*** errors).
- **ESLint (***REMOVED***cd frontend && npm run lint***REMOVED***):** ***REMOVED***LINT_EXIT=0***REMOVED*** (***REMOVED***0***REMOVED*** errors/warnings).
- **Unit Tests (***REMOVED***cd frontend && npm test***REMOVED***):** ***REMOVED***36/36***REMOVED*** passing (***REMOVED***FE_TEST_EXIT=0***REMOVED***).
- **Docker Production Build (***REMOVED***deepsea-t08-frontend:candidate***REMOVED***):** ***REMOVED***96/96***REMOVED*** routes built (***REMOVED***Next.js 16.4.6***REMOVED*** webpack), ***REMOVED***0***REMOVED*** vulnerabilities.
- **Accessibility (***REMOVED***axe-core***REMOVED*** ***REMOVED***frontend/scripts/a11y-audit.mjs***REMOVED***):** ***REMOVED***17/17***REMOVED*** routes audited, ***REMOVED***0***REMOVED*** violation groups (***REMOVED***A11Y_EXIT=0***REMOVED***).
- **Production Dependencies (***REMOVED***npm audit --omit=dev***REMOVED***):** ***REMOVED***found 0 vulnerabilities***REMOVED***.

## 3. Python ML & Security Verification

- *****REMOVED***python ml/verify_artifacts.py***REMOVED***:** ***REMOVED***VERIFY_EXIT=0***REMOVED*** (***REMOVED***IsolationForest***REMOVED***, ***REMOVED***n_estimators=150***REMOVED***, ***REMOVED***contamination=0.05***REMOVED***, ***REMOVED***sklearn 1.9.0***REMOVED***, ***REMOVED***numpy 2.5.1***REMOVED***, ***REMOVED***pandas 3.0.5***REMOVED***, ***REMOVED***joblib 1.5.3***REMOVED***).
- *****REMOVED***python ml/evaluate_anomaly.py***REMOVED***:** ***REMOVED***EVAL_EXIT=0***REMOVED*** (synthetic validation ***REMOVED***Precision=0.811***REMOVED***, ***REMOVED***Recall=0.702***REMOVED***, ***REMOVED***F1=0.752***REMOVED***, ***REMOVED***FPR=0.041***REMOVED***, ***REMOVED***FNR=0.298***REMOVED***).
- *****REMOVED***node scripts/secret-scan.js --working-tree***REMOVED***:** ***REMOVED***0***REMOVED*** findings (***REMOVED***SCAN_EXIT=0***REMOVED***).
