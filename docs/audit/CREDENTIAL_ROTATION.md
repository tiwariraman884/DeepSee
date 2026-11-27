# Credential Rotation Requirements

**Status:** open — rotation is an operator action, not a code change.
**History rewrite:** NOT performed. Requires explicit owner approval (see §4).

---

## 1. What was exposed

| Fact | Evidence |
|---|---|
| A **plaintext administrator password** was committed in source. | ***REMOVED***frontend/scripts/seed.ts***REMOVED*** at commit ***REMOVED***4bad035***REMOVED*** contained ***REMOVED***bcrypt.hashSync("***REDACTED-HISTORICAL-CREDENTIAL***", 12)***REMOVED*** and logged the credential to stdout. |
| It was **removed** by a later commit. | ***REMOVED***df549a2***REMOVED*** ("security: harden authentication and remove insecure fallbacks") replaced the literal with a required ***REMOVED***ADMIN_PASSWORD***REMOVED*** env var and now throws when it is unset. |
| It remains reachable in **history**, not in the working tree. | ***REMOVED***git show df549a2 -- frontend/scripts/seed.ts***REMOVED***; the credential line exists in ***REMOVED***4bad035***REMOVED*** and is absent from ***REMOVED***HEAD***REMOVED***. |
| The value is **not reproduced in this document** by design. | It is recoverable by anyone with clone access. |

**Scope of exposure:** the account it seeds is ***REMOVED***admin@deepsea.io***REMOVED*** with ***REMOVED***role = 'admin'***REMOVED***
(***REMOVED***frontend/scripts/seed.ts:144-147***REMOVED***). That is the highest-privilege account in the
application — it satisfies ***REMOVED***requireAdmin***REMOVED***, which gates all ***REMOVED***PATCH***REMOVED***/***REMOVED***PUT***REMOVED***/***REMOVED***reset***REMOVED***
operations on ***REMOVED***/api/settings***REMOVED***.

**What was *not* exposed (verified, do not treat as compromised):**

- Repository-root ***REMOVED***.env***REMOVED*** is **not tracked** and is covered by ***REMOVED***.gitignore:8-11***REMOVED***
  (***REMOVED***git ls-files --error-unmatch .env***REMOVED*** → not tracked; ***REMOVED***git check-ignore -v .env***REMOVED*** → ***REMOVED***.gitignore:11***REMOVED***).
- ***REMOVED***.tok.txt***REMOVED*** (session token used by ad-hoc QA scripts) is not tracked.
- ***REMOVED***AUTH_SECRET***REMOVED*** values are not committed; ***REMOVED***.env.example***REMOVED*** contains only the
  documented placeholder ***REMOVED***"***REDACTED-HISTORICAL-CREDENTIAL***"***REMOVED***.

---

## 2. Why rotation is mandatory even though the line was deleted

Deleting a line does not un-publish it. Anyone who cloned, forked, or fetched the
repository between ***REMOVED***4bad035***REMOVED*** and ***REMOVED***df549a2***REMOVED*** holds the value. Removing the commit
from history is **cosmetic**; the only control that actually restores security is
changing the credential.

Treat the credential as **permanently compromised** from ***REMOVED***4bad035***REMOVED*** onward.

---

## 3. Rotation procedure

1. **Rotate the admin password** in every environment that ever ran this code
   (local ***REMOVED***.env***REMOVED***, Docker, any deployment). Set a new value for ***REMOVED***ADMIN_PASSWORD***REMOVED***
   and complete the long-password requirement described in ***REMOVED***.env.example:10-13***REMOVED***.
2. **Re-seed or reset the admin row.** ***REMOVED***frontend/scripts/seed.ts***REMOVED*** only creates the
   admin when it does not already exist (***REMOVED***seed.ts:134-149***REMOVED***), so changing the env
   var alone does **not** update an existing account. Either re-seed into a clean
   database, or update the row directly:
   ***REMOVED***UPDATE users SET password = <new bcrypt hash> WHERE email = 'admin@deepsea.io';***REMOVED***
3. **Rotate ***REMOVED***AUTH_SECRET***REMOVED*** if you have any reason to believe it was also exposed.**
   Rotating it invalidates all outstanding session cookies (7-day lifetime,
   ***REMOVED***backend/src/routes/auth.ts:38-51***REMOVED***). Note it must be configured **identically**
   on the ***REMOVED***frontend***REMOVED*** and ***REMOVED***backend***REMOVED*** services, or ***REMOVED***/api/assistant***REMOVED*** returns 401.
4. **Rotate device keys** (***REMOVED***ESP32_DEVICE_KEYS***REMOVED*** / ***REMOVED***ESP32_DEVICE_KEY***REMOVED***) if any device
   credential beyond the admin password was ever shared through this repository.
   See ***REMOVED***backend/src/lib/deviceAuth.ts***REMOVED*** for the expected format.
5. **Verify** no further plaintext secrets exist in the working tree:
   ***REMOVED***git grep -nE "(password|secret|api[_-]?key)\s*[:=]\s*['\"][^'\"]{8,}" -- ':!*.example' ':!*.md'***REMOVED***

---

## 4. Git history rewrite — requires explicit approval

Not performed during this stabilization pass, and deliberately so.

Rewriting history to purge the credential would:

- rewrite every commit from ***REMOVED***4bad035***REMOVED*** forward and change all descendant SHAs,
- require a ***REMOVED***--force***REMOVED*** push that invalidates every existing clone and fork,
- break any open pull request, and
- still not un-expose the value to anyone who already fetched it.

Because it is irreversible and does not substitute for rotation, it needs a
deliberate, separate decision from the repository owner — ideally executed on a
fresh repository rather than by force-pushing this one.

**Recommended order: rotate first (mandatory), purge later (optional, approval required).**

If approval is given, the safe sequence is
***REMOVED***git filter-repo --path frontend/scripts/seed.ts --invert-paths***REMOVED*** (or a targeted
***REMOVED***--replace-text***REMOVED***), followed by re-adding the current, cleaned file, then a
force-push and remote GC. Coordinate all clones beforehand.

---

## 5. Prevented at the source (code state at time of writing)

***REMOVED***frontend/scripts/seed.ts:139-142***REMOVED*** now fails loudly rather than minting a
privileged account with a default password:

***REMOVED******REMOVED******REMOVED***ts
const adminPass = process.env.ADMIN_PASSWORD;
if (!adminPass) {
  throw new Error("ADMIN_PASSWORD must be set before seeding an admin account.");
}
***REMOVED******REMOVED******REMOVED***

***REMOVED***backend/jest.setup.ts***REMOVED*** supplies a **test-only** ***REMOVED***ADMIN_PASSWORD***REMOVED*** fallback so
suites never need a hardcoded credential; it is loaded by Jest alone and never by
the production server.
