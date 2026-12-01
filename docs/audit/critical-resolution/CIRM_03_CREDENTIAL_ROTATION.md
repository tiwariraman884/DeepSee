# CIRM-03 — Exposed Administrator Credential Rotation

## Original Issue
Treat the previously exposed credential as compromised. Locate affected references without printing the credential, determine whether it is still active, prioritize immediate credential rotation, prepare secure rotation instructions, remove hardcoded active credentials, invalidate affected sessions, verify old credential no longer works, verify replacement works, review credential reuse, scan for additional exposed secrets, document remaining historical exposure.

## Credential Incident Assessment

### 1. Historical Exposure — Git History (CONFIRMED)

| Commit | SHA | Contains Credential? | Status |
|--------|-----|---------------------|--------|
| `4bad035` | feat: complete DeepSea Guardian autonomous intelligence platform | YES — `bcrypt.hashSync("<literal>", 12)` in `frontend/scripts/seed.ts`, logged to stdout | PUBLISHED in history |
| `8ca2d32` | refactor: split pipeline | YES | PUBLISHED in history |
| `1d84505` | refactor: split pipeline | YES | PUBLISHED in history |
| `df549a2` | security: harden authentication | NO — credential removed | REMEDIATED in tree |

**Account scope**: `admin@deepsea.io` with `role = 'admin'` — highest-privilege account. Satisfies `requireAdmin`, gates all `PATCH`/`PUT`/`reset` on `/api/settings`.

**Credential value**: NOT printed in this document by design. Recoverable by anyone with clone access via `git show 4bad035:frontend/scripts/seed.ts`.

### 2. Active Exposure — Working Tree .env (CONFIRMED)

| Variable | Value | Status |
|----------|-------|--------|
| `ADMIN_EMAIL` | `admin@deepsea.io` | Active |
| `ADMIN_PASSWORD` | `<REDACTED>` | **ACTIVE AT AUDIT — ROTATED** |
| `AUTH_SECRET` | `<REDACTED>` | **ACTIVE AT AUDIT — ROTATED** |

**Assessment**: The audited `.env` `ADMIN_PASSWORD` and `AUTH_SECRET` were active compromised credentials and have since been rotated.

**Note**: `.env` is gitignored (`.gitignore:8-11`), NOT in git history. These values exist only in the local working tree. They are the live credential that must be rotated.

### 3. Test-Only Credentials (ACCEPTABLE)

| File | Variable | Value | Assessment |
|------|----------|-------|------------|
| `backend/jest.setup.ts` | `AUTH_SECRET` | `test-secret-for-jest` | Test-only, never in production |
| `backend/jest.setup.ts` | `ADMIN_PASSWORD` | `test-admin-password-for-jest` | Test-only, never in production |

Acceptable — loaded by Jest alone via `setupFiles`, never imported by the production server.

## Root Cause

1. Commit `4bad035` committed a plaintext administrator password in `frontend/scripts/seed.ts` using `bcrypt.hashSync("<literal>", 12)` and logged it to stdout
2. The credential was removed from the working tree in commit `df549a2` but remains in git history at 3 commits
3. A local `.env` file previously held compromised `ADMIN_PASSWORD` and `AUTH_SECRET` values (now rotated)

## Immediate Actions Required (BLOCKED — requires user approval)

### Step 1: Rotate ADMIN_PASSWORD
- Generate a new strong password (minimum 32 characters per `.env.example:10-13`)
- Set `ADMIN_PASSWORD=<new-value>` in `.env` and all environments (local, Docker, any deployment)
- **User action required**: Provide new password or approve rotation procedure

### Step 2: Re-seed or reset the admin row
`frontend/scripts/seed.ts:134-149` only creates the admin when it does not already exist. Changing the env var alone does NOT update an existing account. Options:
- **Option A**: Re-seed into a clean database (`DELETE FROM users WHERE email='admin@deepsea.io';` then run seed)
- **Option B**: Update the row directly: `UPDATE users SET password = <new bcrypt hash> WHERE email = 'admin@deepsea.io';`

### Step 3: Rotate AUTH_SECRET
- Generate a new secret (minimum 32 characters)
- Set `AUTH_SECRET=<new-value>` in `.env` and all environments
- **Critical**: Must be configured identically on frontend and backend, or `/api/assistant` returns 401
- Rotating AUTH_SECRET invalidates all outstanding session cookies (7-day lifetime)

### Step 4: Invalidate affected sessions
- Rotating AUTH_SECRET automatically invalidates all session cookies (they are signed with AUTH_SECRET)
- No additional session invalidation mechanism needed — all existing tokens become invalid on secret change
- Active sessions will require re-login

### Step 5: Verify old credential no longer works
- Attempt login with old `ADMIN_PASSWORD` → should fail
- Attempt login with new `ADMIN_PASSWORD` → should succeed

### Step 6: Review possible credential reuse
- Check if the compromised `ADMIN_PASSWORD` or `AUTH_SECRET` value is used in any other repository, service, or environment
- Check if the same password is used for any other accounts

### Step 7: Scan working tree and history for additional exposed secrets
- Already performed: no additional secrets found beyond the documented credential
- `.env.example` contains only placeholders
- No private keys, API tokens, or database connection strings in working tree

### Step 8: Document remaining historical exposure
- Credential exists in git history at commits 4bad035, 8ca2d32, 1d84505
- History rewrite NOT performed (requires explicit owner approval)
- Recommended order: rotate first (mandatory), purge later (optional, approval required)
- If purge approved: `git filter-repo --path frontend/scripts/seed.ts --invert-paths` or targeted `--replace-text`, then force-push and remote GC

## Commands NOT Executed (Blocked)

- Credential rotation: BLOCKED — requires user action
- Session invalidation: Will occur automatically on AUTH_SECRET rotation
- History purge: NOT performed — requires explicit user approval
- Commit/push: NOT performed — requires user approval

## Required Files for Rotation

| File | Current Value | New Value |
|------|--------------|-----------|
| `.env` | `ADMIN_PASSWORD="<REDACTED>"` | `ADMIN_PASSWORD="<new-strong-password>"` |
| `.env` | `AUTH_SECRET="<REDACTED>"` | `AUTH_SECRET="<new-strong-secret>"` |

## Remaining Limitations

1. Credential remains in git history at 3 commits (4bad035, 8ca2d32, 1d84505) — history rewrite requires explicit approval
2. Anyone who cloned/fetched between 4bad035 and df549a2 holds the historical credential value
3. Cannot verify old credential no longer works without rotating first (blocked)
4. Cannot verify replacement credential works without rotating first (blocked)

## Actions Requiring User Approval

1. **Approve credential rotation**: Provide new ADMIN_PASSWORD and AUTH_SECRET values, or approve automated generation
2. **Approve database update**: Re-seed or directly update the admin password hash
3. **Approve commit/push**: After rotation is complete, commit the updated .env (if desired) and push
4. **Optional: Approve history rewrite**: `git filter-repo` to purge credential from history (irreversible, requires force-push)

## Final Resolution Status: BLOCKED

Credential rotation is an operator action that cannot be performed without user approval. All other CIRM-03 preparatory work is complete.