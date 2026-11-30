# Regression Verification (B1)

| Component | Command | Result | Scope / Notes |
|---|---|---|---|
| Backend Typecheck | ***REMOVED***cd backend; npx tsc --noEmit -p tsconfig.json***REMOVED*** | ***REMOVED***PASS***REMOVED*** (exit ***REMOVED***0***REMOVED***) | Full backend TS project |
| Backend Jest (non-E2E) | ***REMOVED***cd backend; npx jest --config jest.config.json --maxWorkers 1 --no-color***REMOVED*** | ***REMOVED***19/19***REMOVED*** suites, ***REMOVED***169/169***REMOVED*** tests | Ran prior to removing leftover ***REMOVED***fixtures/__probe.test.ts***REMOVED*** (which caused the 1 empty-file failure); ***REMOVED***secretScan.test.ts***REMOVED*** (1/1), ***REMOVED***testIsolation.test.ts***REMOVED*** (2/2), ***REMOVED***dbMaintenance.test.ts***REMOVED*** (3/3) all passed |
| Backend E2E | ***REMOVED***cd backend; npx jest --config jest.config.json --runTestsByPath src/__tests__/e2e.test.ts --maxWorkers 1 --no-color***REMOVED*** | ***REMOVED***PASS***REMOVED*** (***REMOVED***1/1***REMOVED*** in ***REMOVED***57.7s***REMOVED***) | Full ingestion -> ML -> alert -> dispatch -> inspection -> report |
| Frontend Typecheck | ***REMOVED***cd frontend; npx tsc --noEmit***REMOVED*** | ***REMOVED***PASS***REMOVED*** (exit ***REMOVED***0***REMOVED***) | Full frontend TS project |
| Frontend Tests | ***REMOVED***cd frontend; npm test***REMOVED*** | ***REMOVED***PASS***REMOVED*** (***REMOVED***36/36***REMOVED***) | ***REMOVED***tests/ai-assistant.test.mjs***REMOVED*** |
| Frontend Lint | ***REMOVED***cd frontend; npx next lint***REMOVED*** | ***REMOVED***PASS***REMOVED*** (exit ***REMOVED***0***REMOVED***) | 0 warnings, 0 errors |
| Frontend Build | ***REMOVED***cd frontend; npx next build***REMOVED*** | ***REMOVED***PASS***REMOVED*** (exit ***REMOVED***0***REMOVED***) | Production bundle compiled |
| ML Artifacts | ***REMOVED***python ml/verify_artifacts.py***REMOVED*** | ***REMOVED***PASS***REMOVED*** (exit ***REMOVED***0***REMOVED***) | ***REMOVED***IsolationForest***REMOVED*** (***REMOVED***n_estimators=150***REMOVED***), synthetic metrics ***REMOVED***P=0.811 R=0.702 F1=0.752***REMOVED*** |
| ML HTTP Adapter | ***REMOVED***python -m unittest discover -s ml -p "test_http.py" -v***REMOVED*** | ***REMOVED***PASS***REMOVED*** (***REMOVED***6/6***REMOVED*** in ***REMOVED***5.87s***REMOVED***) | FastAPI inference, forecast, health, validation |
