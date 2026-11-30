# Secret Leak Prevention

## Controls Implemented
- **Repository scanner**: ***REMOVED***scripts/secret-scan.js***REMOVED*** (***REMOVED***--working-tree***REMOVED***, ***REMOVED***--staged***REMOVED***, ***REMOVED***--history***REMOVED***, ***REMOVED***--repo <path>***REMOVED***). Scans code, config, and Markdown files; redacts all matched samples (***REMOVED***first4***last2***REMOVED***); verifies ***REMOVED***.env***REMOVED***, ***REMOVED***frontend/.env.local***REMOVED***, ***REMOVED***.data/***REMOVED***, and ***REMOVED***backups/***REMOVED*** are untracked.
- **Gitleaks configuration**: ***REMOVED***.gitleaks.toml***REMOVED*** with narrowly scoped allowlist for ***REMOVED***.env.example***REMOVED*** and Jest/test-only placeholders (***REMOVED***test-secret-for-jest***REMOVED***, ***REMOVED***test-admin-password-for-jest***REMOVED***, ***REMOVED******REDACTED-HISTORICAL-CREDENTIAL******REMOVED***, ***REMOVED***esp32_001:test-device-secret***REMOVED***, ***REMOVED******REDACTED-HISTORICAL-CREDENTIAL******REMOVED***).
- **Pre-commit hook**: ***REMOVED***.githooks/pre-commit***REMOVED*** runs ***REMOVED***node scripts/secret-scan.js --staged***REMOVED*** (***REMOVED***git config core.hooksPath .githooks***REMOVED*** enabled locally).
- **CI gate**: ***REMOVED***.github/workflows/ci.yml***REMOVED*** ***REMOVED***secret-scan***REMOVED*** job runs ***REMOVED***node scripts/secret-scan.js --working-tree***REMOVED*** and ***REMOVED***gitleaks/gitleaks-action@v2***REMOVED*** (***REMOVED***fetch-depth: 0***REMOVED***).
- **Verification test**: ***REMOVED***backend/src/__tests__/secretScan.test.ts***REMOVED*** constructs a synthetic token at runtime in ***REMOVED***os.tmpdir()***REMOVED*** (never committed), stages it in a temp repo, and verifies ***REMOVED***secret-scan.js --staged***REMOVED*** exits ***REMOVED***1***REMOVED*** with redacted output.

## Verification Evidence
- ***REMOVED***npx jest --config jest.config.json --runTestsByPath src/__tests__/secretScan.test.ts --maxWorkers 1 --no-color***REMOVED***: **PASS (1/1)**.
- ***REMOVED***node scripts/secret-scan.js --working-tree***REMOVED***: **exit 0** (***REMOVED***✓ Secret scan (working-tree) clean — 0 findings***REMOVED***).
- ***REMOVED***node scripts/secret-scan.js --history --repo isolated.clone***REMOVED***: **exit 0** (***REMOVED***✓ Secret scan (history) clean — 0 findings***REMOVED***).
