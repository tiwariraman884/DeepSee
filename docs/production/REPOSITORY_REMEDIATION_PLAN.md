# Repository History Remediation & Integration Plan (`FPC-002` & `FPC-003`)

## 1. Current Remote & Local State (`git ls-remote origin`, `2026-11-30`)
- **Remote (`origin`):** `https://github.com/tiwariraman884/DeepSee.git`
- **Local active branch:** `fix/critical-stabilization` (updated through `T08` `e534b1e` + `RFPC-A`).
- **Current `origin` references (read-only verified):**
  - `refs/heads/main`: `a572ea343ead9d0089e60e06a695353d98fc8a65` *(changed from historical `18ddf83...`)*
  - `refs/heads/chore/vercel-services-deepsea-review`: `8db07b5188d27dad2840b511ddb025b`
  - `refs/heads/copilot/fix-github-actions-job-failure`: `f10c26a0c08d039b2a916600c10b47ffc4d32f22`
  - `refs/heads/fix/vercel-services-node-middleware`: `6cb8e509a0728d430b4a820abba343921a6a0f3c`
  - `refs/pull/1..4/head`: `c5c5002e...`, `8db07b51...`, `6cb8e509...`, `f10c26a0...`
  - `refs/heads/fix/critical-stabilization`: **not present on `origin`**.

## 2. Git History Scan Results (`scripts/secret-scan.js --history`)
- **Active repository (`d0a8306`):** `exit 1` — **9 findings** (`d0a8306:docs/audit/critical-resolution/CIRM_01_GIT_REVIEW.md:75-76`, `CIRM_03_CREDENTIAL_ROTATION.md:46,101-102`, `FINAL_RESOLUTION_REPORT.md:27-28`, and `c143bd6:frontend/scripts/seed.ts:136`). Historical commits `4bad035`, `8ca2d32`, `1d84505`, `df549a2`, `82b4c49` are reachable on `main` / `fix/critical-stabilization`.
- **Isolated sanitized copy (`deepsea-sanitized`, revision `f28b69f`, `56` commits):**
  - Rewritten with `python -m git_filter_repo --force --replace-text <temp-rules>` (5 extracted unique literal rules replaced with `***REDACTED-HISTORICAL-CREDENTIAL***`; rules file deleted immediately).
  - `node scripts/secret-scan.js --history --repo <sanitized>` → **`exit 0`, `0` findings**.
  - `node scripts/secret-scan.js --working-tree --repo <sanitized>` → **`exit 0`, `0` findings**.
  - **Source preservation (`d0a8306` vs `f28b69f`):** `704/704` tracked files present; only `5` files differ by redaction (`CIRM_01_GIT_REVIEW.md`, `CIRM_03_CREDENTIAL_ROTATION.md`, `FINAL_RESOLUTION_REPORT.md`, `GATE_A_FINAL_VERIFICATION.md`, `backend/src/lib/deviceAuth.ts` JSDoc comment).

## 3. Safe Remote Replacement & Integration Plan (`AWAITING_OPERATOR_APPROVAL`)
1. **Pre-rewrite backup:** Create an offline bundle (`git bundle create deepsea-pre-rewrite.bundle --all`) outside the repo.
2. **Mirror & rewrite `origin`:** Clone `--mirror`, run `git-filter-repo` with the exact literal rules + commit latest T02 docs, verify `secret-scan.js --history` = `0` findings.
3. **Narrowly scoped `--force-with-lease` (NEVER `--force --all` or `--force --tags`):**
   - Temporarily allow force-push on `main` in GitHub Branch Protection (if enabled), push `refs/heads/main` with `--force-with-lease=refs/heads/main:a572ea343ead9d0089e60e06a695353d98fc8a65`, then immediately re-enable branch protection.
   - Push sanitized `fix/critical-stabilization` as a new branch (`git push -u origin fix/critical-stabilization`) and open a PR into the cleaned `main`, OR fast-forward/merge after CI (`FPC-040`) passes. Close/delete stale PR branches (`chore/vercel-services-*`, `copilot/*`, `fix/vercel-services-*`) if no longer needed.
4. **Post-publication & residual risk:** Re-run `secret-scan.js --history` and Gitleaks in CI; request GitHub Support cache/PR-ref GC if required. **Rewriting history does NOT purge existing forks, collaborator clones, or hosting caches — external credential rotation (`FPC-001`) remains mandatory.**
