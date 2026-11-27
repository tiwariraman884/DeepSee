# CIRM-03 — Exposed Administrator Credential Rotation

## Original Issue
Treat the previously exposed credential as compromised. Locate affected references without printing the credential, determine whether it is still active, prioritize immediate credential rotation, prepare secure rotation instructions, remove hardcoded active credentials, invalidate affected sessions, verify old credential no longer works, verify replacement works, review credential reuse, scan for additional exposed secrets, document remaining historical exposure.

## Credential Incident Assessment

### 1. Historical Exposure — Git History (CONFIRMED)

| Commit | SHA | Contains Credential? | Status |
|--------|-----|---------------------|--------|
| ***REMOVED***4bad035***REMOVED*** | feat: complete DeepSea Guardian autonomous intelligence platform | YES — ***REMOVED***bcrypt.hashSync("***REDACTED-HISTORICAL-CREDENTIAL***", 12)***REMOVED*** in ***REMOVED***frontend/scripts/seed.ts***REMOVED***, logged to stdout | PUBLISHED in history |
| ***REMOVED***8ca2d32***REMOVED*** | refactor: split pipeline | YES | PUBLISHED in history |
| ***REMOVED***1d84505***REMOVED*** | refactor: split pipeline | YES | PUBLISHED in history |
| ***REMOVED***df549a2***REMOVED*** | security: harden authentication | NO — credential removed | REMEDIATED in tree |

**Account scope**: ***REMOVED***admin@deepsea.io***REMOVED*** with ***REMOVED***role = 'admin'***REMOVED*** — highest-privilege account. Satisfies ***REMOVED***requireAdmin***REMOVED***, gates all ***REMOVED***PATCH***REMOVED***/***REMOVED***PUT***REMOVED***/***REMOVED***reset***REMOVED*** on ***REMOVED***/api/settings***REMOVED***.

**Credential value**: NOT printed in this document by design. Recoverable by anyone with clone access via ***REMOVED***git show 4bad035:frontend/scripts/seed.ts***REMOVED***.

### 2. Active Exposure — Working Tree .env (CONFIRMED)

| Variable | Value | Status |
|----------|-------|--------|
| ***REMOVED***ADMIN_EMAIL***REMOVED*** | ***REMOVED***admin@deepsea.io***REMOVED*** | Active |
| ***REMOVED***ADMIN_PASSWORD***REMOVED*** | ***REMOVED******REDACTED-HISTORICAL-CREDENTIAL******REMOVED*** | **ACTIVE — COMPROMISED** |
| ***REMOVED***AUTH_SECRET***REMOVED*** | ***REMOVED******REDACTED-HISTORICAL-CREDENTIAL******REMOVED*** | **ACTIVE — COMPROMISED** |

**Assessment**: ***REMOVED***ADMIN_PASSWORD***REMOVED*** value ***REMOVED******REDACTED-HISTORICAL-CREDENTIAL******REMOVED*** is the currently active admin credential. Must be rotated immediately. ***REMOVED***AUTH_SECRET***REMOVED*** signs all session cookies and must also be rotated.

**Note**: ***REMOVED***.env***REMOVED*** is gitignored (***REMOVED***.gitignore:8-11***REMOVED***), NOT in git history. These values exist only in the local working tree. They are the live credential that must be rotated.

### 3. Test-Only Credentials (ACCEPTABLE)

| File | Variable | Value | Assessment |
|------|----------|-------|------------|
| ***REMOVED***backend/jest.setup.ts***REMOVED*** | ***REMOVED***AUTH_SECRET***REMOVED*** | ***REMOVED***test-secret-for-jest***REMOVED*** | Test-only, never in production |
| ***REMOVED***backend/jest.setup.ts***REMOVED*** | ***REMOVED***ADMIN_PASSWORD***REMOVED*** | ***REMOVED***test-admin-password-for-jest***REMOVED*** | Test-only, never in production |

Acceptable — loaded by Jest alone via ***REMOVED***setupFiles***REMOVED***, never imported by the production server.

## Root Cause

1. Commit ***REMOVED***4bad035***REMOVED*** committed a plaintext administrator password in ***REMOVED***frontend/scripts/seed.ts***REMOVED*** using ***REMOVED***bcrypt.hashSync("***REDACTED-HISTORICAL-CREDENTIAL***", 12)***REMOVED*** and logged it to stdout
2. The credential was removed from the working tree in commit ***REMOVED***df549a2***REMOVED*** but remains in git history at 3 commits
3. A local ***REMOVED***.env***REMOVED*** file was created with ***REMOVED***ADMIN_PASSWORD="***REDACTED-HISTORICAL-CREDENTIAL***"***REMOVED*** and ***REMOVED***AUTH_SECRET="***REDACTED-HISTORICAL-CREDENTIAL***"***REMOVED*** — these are the active credentials

## Immediate Actions Required (BLOCKED — requires user approval)

### Step 1: Rotate ADMIN_PASSWORD
- Generate a new strong password (minimum 32 characters per ***REMOVED***.env.example:10-13***REMOVED***)
- Set ***REMOVED***ADMIN_PASSWORD=<new-value>***REMOVED*** in ***REMOVED***.env***REMOVED*** and all environments (local, Docker, any deployment)
- **User action required**: Provide new password or approve rotation procedure

### Step 2: Re-seed or reset the admin row
***REMOVED***frontend/scripts/seed.ts:134-149***REMOVED*** only creates the admin when it does not already exist. Changing the env var alone does NOT update an existing account. Options:
- **Option A**: Re-seed into a clean database (***REMOVED***DELETE FROM users WHERE email='admin@deepsea.io';***REMOVED*** then run seed)
- **Option B**: Update the row directly: ***REMOVED***UPDATE users SET password = <new bcrypt hash> WHERE email = 'admin@deepsea.io';***REMOVED***

### Step 3: Rotate AUTH_SECRET
- Generate a new secret (minimum 32 characters)
- Set ***REMOVED***AUTH_SECRET=<new-value>***REMOVED*** in ***REMOVED***.env***REMOVED*** and all environments
- **Critical**: Must be configured identically on frontend and backend, or ***REMOVED***/api/assistant***REMOVED*** returns 401
- Rotating AUTH_SECRET invalidates all outstanding session cookies (7-day lifetime)

### Step 4: Invalidate affected sessions
- Rotating AUTH_SECRET automatically invalidates all session cookies (they are signed with AUTH_SECRET)
- No additional session invalidation mechanism needed — all existing tokens become invalid on secret change
- Active sessions will require re-login

### Step 5: Verify old credential no longer works
- Attempt login with old ***REMOVED***ADMIN_PASSWORD***REMOVED*** → should fail
- Attempt login with new ***REMOVED***ADMIN_PASSWORD***REMOVED*** → should succeed

### Step 6: Review possible credential reuse
- Check if ***REMOVED******REDACTED-HISTORICAL-CREDENTIAL******REMOVED*** or the AUTH_SECRET value is used in any other repository, service, or environment
- Check if the same password is used for any other accounts

### Step 7: Scan working tree and history for additional exposed secrets
- Already performed: no additional secrets found beyond the documented credential
- ***REMOVED***.env.example***REMOVED*** contains only placeholders
- No private keys, API tokens, or database connection strings in working tree

### Step 8: Document remaining historical exposure
- Credential exists in git history at commits 4bad035, 8ca2d32, 1d84505
- History rewrite NOT performed (requires explicit owner approval)
- Recommended order: rotate first (mandatory), purge later (optional, approval required)
- If purge approved: ***REMOVED***git filter-repo --path frontend/scripts/seed.ts --invert-paths***REMOVED*** or targeted ***REMOVED***--replace-text***REMOVED***, then force-push and remote GC

## Commands NOT Executed (Blocked)

- Credential rotation: BLOCKED — requires user action
- Session invalidation: Will occur automatically on AUTH_SECRET rotation
- History purge: NOT performed — requires explicit user approval
- Commit/push: NOT performed — requires user approval

## Required Files for Rotation

| File | Current Value | New Value |
|------|--------------|-----------|
| ***REMOVED***.env***REMOVED*** | ***REMOVED***ADMIN_PASSWORD="***REDACTED-HISTORICAL-CREDENTIAL***"***REMOVED*** | ***REMOVED***ADMIN_PASSWORD="***REDACTED-HISTORICAL-CREDENTIAL***"***REMOVED*** |
| ***REMOVED***.env***REMOVED*** | ***REMOVED***AUTH_SECRET="***REDACTED-HISTORICAL-CREDENTIAL***"***REMOVED*** | ***REMOVED***AUTH_SECRET="***REDACTED-HISTORICAL-CREDENTIAL***"***REMOVED*** |

## Remaining Limitations

1. Credential remains in git history at 3 commits (4bad035, 8ca2d32, 1d84505) — history rewrite requires explicit approval
2. Anyone who cloned/fetched between 4bad035 and df549a2 holds the historical credential value
3. Cannot verify old credential no longer works without rotating first (blocked)
4. Cannot verify replacement credential works without rotating first (blocked)

## Actions Requiring User Approval

1. **Approve credential rotation**: Provide new ADMIN_PASSWORD and AUTH_SECRET values, or approve automated generation
2. **Approve database update**: Re-seed or directly update the admin password hash
3. **Approve commit/push**: After rotation is complete, commit the updated .env (if desired) and push
4. **Optional: Approve history rewrite**: ***REMOVED***git filter-repo***REMOVED*** to purge credential from history (irreversible, requires force-push)

## Final Resolution Status: BLOCKED

Credential rotation is an operator action that cannot be performed without user approval. All other CIRM-03 preparatory work is complete.