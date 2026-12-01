# Team Repository Migration Guide

1. **Why rotation & rewrite were required:** Historical commits (`4bad035`–`df549a2`, `c143bd6`, `82b4c49`) contained hardcoded dev/seed credentials. Even after removal from `HEAD`, Git history and clones retain them.
2. **Save local uncommitted work first:** Run `git status` and `git diff > ~/deepsea-wip.patch` (or `git stash push -u`) before touching your clone.
3. **Fresh clone (recommended):** Once the operator publishes the sanitized history, move your old folder aside and run `git clone https://github.com/tiwariraman884/DeepSee.git`.
4. **Avoid reintroducing old commits:** Do **not** merge, cherry-pick, or push from pre-remediation local branches or old clones. Reapply only your clean diff (`git apply ~/deepsea-wip.patch`).
5. **Reconfigure local secrets:** Copy `.env.example` / `.env.staging.example` to `.env` and `frontend/.env.local`, generate new 64-char `ADMIN_PASSWORD` and `AUTH_SECRET` values, and re-seed your local database. Never commit `.env` or share secrets in Git/chat.
6. **Verify:** Run `node scripts/secret-scan.js --working-tree` and `npm test` before committing; report any unexpected `401`/`403` access errors to the platform operator.
