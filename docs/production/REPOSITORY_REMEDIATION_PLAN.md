# Repository History Remediation & Integration Plan (***REMOVED***FPC-002***REMOVED*** & ***REMOVED***FPC-003***REMOVED***)

## 1. Current Remote & Local State (***REMOVED***git ls-remote origin***REMOVED***, ***REMOVED***2026-11-30***REMOVED***)
- **Remote (***REMOVED***origin***REMOVED***):** ***REMOVED***https://github.com/tiwariraman884/DeepSee.git***REMOVED***
- **Local active branch:** ***REMOVED***fix/critical-stabilization***REMOVED*** (***REMOVED***d0a8306***REMOVED***, ***REMOVED***56***REMOVED*** commits on ***REMOVED***HEAD***REMOVED***, ***REMOVED***113***REMOVED*** total refs).
- **Current ***REMOVED***origin***REMOVED*** references (read-only verified):**
  - ***REMOVED***refs/heads/main***REMOVED***: ***REMOVED***a572ea343ead9d0089e60e06a695353d98fc8a65***REMOVED*** *(changed from historical ***REMOVED***18ddf83...***REMOVED***)*
  - ***REMOVED***refs/heads/chore/vercel-services-deepsea-review***REMOVED***: ***REMOVED***8db07b5188d27dad2840b511ddb025b***REMOVED***
  - ***REMOVED***refs/heads/copilot/fix-github-actions-job-failure***REMOVED***: ***REMOVED***f10c26a0c08d039b2a916600c10b47ffc4d32f22***REMOVED***
  - ***REMOVED***refs/heads/fix/vercel-services-node-middleware***REMOVED***: ***REMOVED***6cb8e509a0728d430b4a820abba343921a6a0f3c***REMOVED***
  - ***REMOVED***refs/pull/1..4/head***REMOVED***: ***REMOVED***c5c5002e...***REMOVED***, ***REMOVED***8db07b51...***REMOVED***, ***REMOVED***6cb8e509...***REMOVED***, ***REMOVED***f10c26a0...***REMOVED***
  - ***REMOVED***refs/heads/fix/critical-stabilization***REMOVED***: **not present on ***REMOVED***origin***REMOVED*****.

## 2. Git History Scan Results (***REMOVED***scripts/secret-scan.js --history***REMOVED***)
- **Active repository (***REMOVED***d0a8306***REMOVED***):** ***REMOVED***exit 1***REMOVED*** — **9 findings** (***REMOVED***d0a8306:docs/audit/critical-resolution/CIRM_01_GIT_REVIEW.md:75-76***REMOVED***, ***REMOVED***CIRM_03_CREDENTIAL_ROTATION.md:46,101-102***REMOVED***, ***REMOVED***FINAL_RESOLUTION_REPORT.md:27-28***REMOVED***, and ***REMOVED***c143bd6:frontend/scripts/seed.ts:136***REMOVED***). Historical commits ***REMOVED***4bad035***REMOVED***, ***REMOVED***8ca2d32***REMOVED***, ***REMOVED***1d84505***REMOVED***, ***REMOVED***df549a2***REMOVED***, ***REMOVED***82b4c49***REMOVED*** are reachable on ***REMOVED***main***REMOVED*** / ***REMOVED***fix/critical-stabilization***REMOVED***.
- **Isolated sanitized copy (***REMOVED***deepsea-sanitized***REMOVED***, revision ***REMOVED***f28b69f***REMOVED***, ***REMOVED***56***REMOVED*** commits):**
  - Rewritten with ***REMOVED***python -m git_filter_repo --force --replace-text <temp-rules>***REMOVED*** (5 extracted unique literal rules replaced with ***REMOVED******REDACTED-HISTORICAL-CREDENTIAL******REMOVED***; rules file deleted immediately).
  - ***REMOVED***node scripts/secret-scan.js --history --repo <sanitized>***REMOVED*** → *****REMOVED***exit 0***REMOVED***, ***REMOVED***0***REMOVED*** findings**.
  - ***REMOVED***node scripts/secret-scan.js --working-tree --repo <sanitized>***REMOVED*** → *****REMOVED***exit 0***REMOVED***, ***REMOVED***0***REMOVED*** findings**.
  - **Source preservation (***REMOVED***d0a8306***REMOVED*** vs ***REMOVED***f28b69f***REMOVED***):** ***REMOVED***704/704***REMOVED*** tracked files present; only ***REMOVED***5***REMOVED*** files differ by redaction (***REMOVED***CIRM_01_GIT_REVIEW.md***REMOVED***, ***REMOVED***CIRM_03_CREDENTIAL_ROTATION.md***REMOVED***, ***REMOVED***FINAL_RESOLUTION_REPORT.md***REMOVED***, ***REMOVED***GATE_A_FINAL_VERIFICATION.md***REMOVED***, ***REMOVED***backend/src/lib/deviceAuth.ts***REMOVED*** JSDoc comment).

## 3. Safe Remote Replacement & Integration Plan (***REMOVED***AWAITING_OPERATOR_APPROVAL***REMOVED***)
1. **Pre-rewrite backup:** Create an offline bundle (***REMOVED***git bundle create deepsea-pre-rewrite.bundle --all***REMOVED***) outside the repo.
2. **Mirror & rewrite ***REMOVED***origin***REMOVED***:** Clone ***REMOVED***--mirror***REMOVED***, run ***REMOVED***git-filter-repo***REMOVED*** with the exact literal rules ***REMOVED*** commit latest T02 docs, verify ***REMOVED***secret-scan.js --history***REMOVED*** = ***REMOVED***0***REMOVED*** findings.
3. **Narrowly scoped ***REMOVED***--force-with-lease***REMOVED*** (NEVER ***REMOVED***--force --all***REMOVED*** or ***REMOVED***--force --tags***REMOVED***):**
   - Temporarily allow force-push on ***REMOVED***main***REMOVED*** in GitHub Branch Protection (if enabled), push ***REMOVED***refs/heads/main***REMOVED*** with ***REMOVED***--force-with-lease=refs/heads/main:a572ea343ead9d0089e60e06a695353d98fc8a65***REMOVED***, then immediately re-enable branch protection.
   - Push sanitized ***REMOVED***fix/critical-stabilization***REMOVED*** as a new branch (***REMOVED***git push -u origin fix/critical-stabilization***REMOVED***) and open a PR into the cleaned ***REMOVED***main***REMOVED***, OR fast-forward/merge after CI (***REMOVED***FPC-040***REMOVED***) passes. Close/delete stale PR branches (***REMOVED***chore/vercel-services-****REMOVED***, ***REMOVED***copilot/****REMOVED***, ***REMOVED***fix/vercel-services-****REMOVED***) if no longer needed.
4. **Post-publication & residual risk:** Re-run ***REMOVED***secret-scan.js --history***REMOVED*** and Gitleaks in CI; request GitHub Support cache/PR-ref GC if required. **Rewriting history does NOT purge existing forks, collaborator clones, or hosting caches — external credential rotation (***REMOVED***FPC-001***REMOVED***) remains mandatory.**
