# Git History Remediation & Remote Pre-Push Safety Checkpoint

## 1. Isolated History Remediation Status (`isolated.clone/`)
- Rewritten with `python -m git_filter_repo --source isolated.clone --target isolated.clone --force --replace-text <temp-rules-file>` (UTF-8 without BOM; temp rules file deleted immediately after).
- Purged all confirmed historical exposures (`4bad035`, `8ca2d32`, `1d84505`, `df549a2`) and `82b4c49` audit-doc credential leaks.
- Verified with BOTH `git -C isolated.clone log --all --oneline -S` (`0` commits) AND `node scripts/secret-scan.js --history --repo isolated.clone` (exit `0`, `0` findings).

## 2. Rejected Broad Commands
The following broad commands are **REJECTED** and **MUST NOT** be executed:
- `git push --force --all`
- `git push --force --tags`

## 3. Narrowly Scoped Remote Reference Replacement Plan (`AWAITING_USER_APPROVAL`)
> Note: A `--mirror` clone of `origin` does NOT contain unpublished local commits on `fix/critical-stabilization` (`4cc1186`, `82b4c49`, and current uncommitted fixes). Do not confuse `origin/main` history cleanup with pushing `fix/critical-stabilization`.

| Reference | Current Verified `origin` SHA | Proposed Action | Concurrency Protection |
|---|---|---|---|
| `refs/heads/main` | `18ddf83a7c8b0705a937eeafd96c9cf62f5ca3d2` | Rewrite mirror from `origin` with `git-filter-repo`, verify `secret-scan.js --history`, then push `main` | `--force-with-lease=refs/heads/main:18ddf83a7c8b0705a937eeafd96c9cf62f5ca3d2` |
| `refs/heads/fix/critical-stabilization` | *(not yet pushed or check `git ls-remote origin`)* | Commit redacted/stabilized working tree on `fix/critical-stabilization` (or squash/rebase onto cleaned `main`), verify `secret-scan.js --history`, then push normally | Standard push (or `--force-with-lease` if branch exists on `origin`) |
| Other remote branches (`chore/vercel-services-deepsea-review`, `copilot/fix-github-actions-job-failure`, `fix/vercel-services-node-middleware`) | Inspect via `git ls-remote origin` before any rewrite | Only rewrite if they contain `4bad035`..`df549a2` and remain active; otherwise close/delete stale PR branches via GitHub UI | `--force-with-lease=<ref>:<expected-sha>` |

### Exact Pre-Approved Commands (DO NOT RUN WITHOUT OWNER APPROVAL)
```powershell
# 1. Mirror origin and rewrite in isolated mirror
git clone --mirror https://github.com/tiwariraman884/DeepSee.git deepsea-mirror.git
python -m git_filter_repo --source deepsea-mirror.git --target deepsea-mirror.git --force --replace-text <bom-free-rules-file>
node scripts/secret-scan.js --history --repo deepsea-mirror.git

# 2. Narrowly scoped force-with-lease push for main only (after unlocking branch protection if enabled)
git -C deepsea-mirror.git push --force-with-lease=refs/heads/main:18ddf83a7c8b0705a937eeafd96c9cf62f5ca3d2 origin refs/heads/main:refs/heads/main
```

### Residual Exposure & Rollback
- **Residual exposure**: Existing clones, forks, CI caches, and GitHub PR commit caches retain historical commits until re-cloned / GC'd by GitHub Support. External credential rotation remains mandatory.
- **Rollback**: Keep a pre-rewrite bundle (`git -C deepsea-mirror.git bundle create pre-rewrite.bundle --all`) outside the repo before pushing.
