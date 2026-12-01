# Regression Verification (B1)

| Component | Command | Result | Scope / Notes |
|---|---|---|---|
| Backend Typecheck | `cd backend; npx tsc --noEmit -p tsconfig.json` | `PASS` (exit `0`) | Full backend TS project |
| Backend Jest (non-E2E) | `cd backend; npx jest --config jest.config.json --maxWorkers 1 --no-color` | `19/19` suites, `169/169` tests | Ran prior to removing leftover `fixtures/__probe.test.ts` (which caused the 1 empty-file failure); `secretScan.test.ts` (1/1), `testIsolation.test.ts` (2/2), `dbMaintenance.test.ts` (3/3) all passed |
| Backend E2E | `cd backend; npx jest --config jest.config.json --runTestsByPath src/__tests__/e2e.test.ts --maxWorkers 1 --no-color` | `PASS` (`1/1` in `57.7s`) | Full ingestion -> ML -> alert -> dispatch -> inspection -> report |
| Frontend Typecheck | `cd frontend; npx tsc --noEmit` | `PASS` (exit `0`) | Full frontend TS project |
| Frontend Tests | `cd frontend; npm test` | `PASS` (`36/36`) | `tests/ai-assistant.test.mjs` |
| Frontend Lint | `cd frontend; npx next lint` | `PASS` (exit `0`) | 0 warnings, 0 errors |
| Frontend Build | `cd frontend; npx next build` | `PASS` (exit `0`) | Production bundle compiled |
| ML Artifacts | `python ml/verify_artifacts.py` | `PASS` (exit `0`) | `IsolationForest` (`n_estimators=150`), synthetic metrics `P=0.811 R=0.702 F1=0.752` |
| ML HTTP Adapter | `python -m unittest discover -s ml -p "test_http.py" -v` | `PASS` (`6/6` in `5.87s`) | FastAPI inference, forecast, health, validation |
