# Git History Remediation & Remote Pre-Push Safety Checkpoint

## 1. Isolated History Remediation Status (***REMOVED***isolated.clone/***REMOVED***)
- Rewritten with ***REMOVED***python -m git_filter_repo --source isolated.clone --target isolated.clone --force --replace-text <temp-rules-file>***REMOVED*** (UTF-8 without BOM; temp rules file deleted immediately after).
- Purged all confirmed historical exposures (***REMOVED***4bad035***REMOVED***, ***REMOVED***8ca2d32***REMOVED***, ***REMOVED***1d84505***REMOVED***, ***REMOVED***df549a2***REMOVED***) and ***REMOVED***82b4c49***REMOVED*** audit-doc credential leaks.
- Verified with BOTH ***REMOVED***git -C isolated.clone log --all --oneline -S***REMOVED*** (***REMOVED***0***REMOVED*** commits) AND ***REMOVED***node scripts/secret-scan.js --history --repo isolated.clone***REMOVED*** (exit ***REMOVED***0***REMOVED***, ***REMOVED***0***REMOVED*** findings).

## 2. Rejected Broad Commands
The following broad commands are **REJECTED** and **MUST NOT** be executed:
- ***REMOVED***git push --force --all***REMOVED***
- ***REMOVED***git push --force --tags***REMOVED***

## 3. Narrowly Scoped Remote Reference Replacement Plan (***REMOVED***AWAITING_USER_APPROVAL***REMOVED***)
> Note: A ***REMOVED***--mirror***REMOVED*** clone of ***REMOVED***origin***REMOVED*** does NOT contain unpublished local commits on ***REMOVED***fix/critical-stabilization***REMOVED*** (***REMOVED***4cc1186***REMOVED***, ***REMOVED***82b4c49***REMOVED***, and current uncommitted fixes). Do not confuse ***REMOVED***origin/main***REMOVED*** history cleanup with pushing ***REMOVED***fix/critical-stabilization***REMOVED***.

| Reference | Current Verified ***REMOVED***origin***REMOVED*** SHA | Proposed Action | Concurrency Protection |
|---|---|---|---|
| ***REMOVED***refs/heads/main***REMOVED*** | ***REMOVED***18ddf83a7c8b0705a937eeafd96c9cf62f5ca3d2***REMOVED*** | Rewrite mirror from ***REMOVED***origin***REMOVED*** with ***REMOVED***git-filter-repo***REMOVED***, verify ***REMOVED***secret-scan.js --history***REMOVED***, then push ***REMOVED***main***REMOVED*** | ***REMOVED***--force-with-lease=refs/heads/main:18ddf83a7c8b0705a937eeafd96c9cf62f5ca3d2***REMOVED*** |
| ***REMOVED***refs/heads/fix/critical-stabilization***REMOVED*** | *(not yet pushed or check ***REMOVED***git ls-remote origin***REMOVED***)* | Commit redacted/stabilized working tree on ***REMOVED***fix/critical-stabilization***REMOVED*** (or squash/rebase onto cleaned ***REMOVED***main***REMOVED***), verify ***REMOVED***secret-scan.js --history***REMOVED***, then push normally | Standard push (or ***REMOVED***--force-with-lease***REMOVED*** if branch exists on ***REMOVED***origin***REMOVED***) |
| Other remote branches (***REMOVED***chore/vercel-services-deepsea-review***REMOVED***, ***REMOVED***copilot/fix-github-actions-job-failure***REMOVED***, ***REMOVED***fix/vercel-services-node-middleware***REMOVED***) | Inspect via ***REMOVED***git ls-remote origin***REMOVED*** before any rewrite | Only rewrite if they contain ***REMOVED***4bad035***REMOVED***..***REMOVED***df549a2***REMOVED*** and remain active; otherwise close/delete stale PR branches via GitHub UI | ***REMOVED***--force-with-lease=<ref>:<expected-sha>***REMOVED*** |

### Exact Pre-Approved Commands (DO NOT RUN WITHOUT OWNER APPROVAL)
***REMOVED******REMOVED******REMOVED***powershell
# 1. Mirror origin and rewrite in isolated mirror
git clone --mirror https://github.com/tiwariraman884/DeepSee.git deepsea-mirror.git
python -m git_filter_repo --source deepsea-mirror.git --target deepsea-mirror.git --force --replace-text <bom-free-rules-file>
node scripts/secret-scan.js --history --repo deepsea-mirror.git

# 2. Narrowly scoped force-with-lease push for main only (after unlocking branch protection if enabled)
git -C deepsea-mirror.git push --force-with-lease=refs/heads/main:18ddf83a7c8b0705a937eeafd96c9cf62f5ca3d2 origin refs/heads/main:refs/heads/main
***REMOVED******REMOVED******REMOVED***

### Residual Exposure & Rollback
- **Residual exposure**: Existing clones, forks, CI caches, and GitHub PR commit caches retain historical commits until re-cloned / GC'd by GitHub Support. External credential rotation remains mandatory.
- **Rollback**: Keep a pre-rewrite bundle (***REMOVED***git -C deepsea-mirror.git bundle create pre-rewrite.bundle --all***REMOVED***) outside the repo before pushing.
