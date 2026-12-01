# Secret Leak Prevention

## Controls Implemented
- **Repository scanner**: `scripts/secret-scan.js` (`--working-tree`, `--staged`, `--history`, `--repo <path>`). Scans code, config, and Markdown files; redacts all matched samples (`first4***last2`); verifies `.env`, `frontend/.env.local`, `.data/`, and `backups/` are untracked.
- **Gitleaks configuration**: `.gitleaks.toml` with narrowly scoped allowlist for `.env.example` and Jest/test-only placeholders (`test-secret-for-jest`, `test-admin-password-for-jest`, `your-secret-key-at-least-32-characters-long`, `esp32_001:test-device-secret`, `sk-ant-test-only-key`).
- **Pre-commit hook**: `.githooks/pre-commit` runs `node scripts/secret-scan.js --staged` (`git config core.hooksPath .githooks` enabled locally).
- **CI gate**: `.github/workflows/ci.yml` `secret-scan` job runs `node scripts/secret-scan.js --working-tree` and `gitleaks/gitleaks-action@v2` (`fetch-depth: 0`).
- **Verification test**: `backend/src/__tests__/secretScan.test.ts` constructs a synthetic token at runtime in `os.tmpdir()` (never committed), stages it in a temp repo, and verifies `secret-scan.js --staged` exits `1` with redacted output.

## Verification Evidence
- `npx jest --config jest.config.json --runTestsByPath src/__tests__/secretScan.test.ts --maxWorkers 1 --no-color`: **PASS (1/1)**.
- `node scripts/secret-scan.js --working-tree`: **exit 0** (`✓ Secret scan (working-tree) clean — 0 findings`).
- `node scripts/secret-scan.js --history --repo isolated.clone`: **exit 0** (`✓ Secret scan (history) clean — 0 findings`).
