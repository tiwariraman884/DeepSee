# Credential Rotation Requirements

**Status:** open — rotation is an operator action, not a code change.
**History rewrite:** NOT performed. Requires explicit owner approval (see §4).

---

## 1. What was exposed

| Fact | Evidence |
|---|---|
| A **plaintext administrator password** was committed in source. | `frontend/scripts/seed.ts` at commit `4bad035` contained `bcrypt.hashSync("<literal>", 12)` and logged the credential to stdout. |
| It was **removed** by a later commit. | `df549a2` ("security: harden authentication and remove insecure fallbacks") replaced the literal with a required `ADMIN_PASSWORD` env var and now throws when it is unset. |
| It remains reachable in **history**, not in the working tree. | `git show df549a2 -- frontend/scripts/seed.ts`; the credential line exists in `4bad035` and is absent from `HEAD`. |
| The value is **not reproduced in this document** by design. | It is recoverable by anyone with clone access. |

**Scope of exposure:** the account it seeds is `admin@deepsea.io` with `role = 'admin'`
(`frontend/scripts/seed.ts:144-147`). That is the highest-privilege account in the
application — it satisfies `requireAdmin`, which gates all `PATCH`/`PUT`/`reset`
operations on `/api/settings`.

**What was *not* exposed (verified, do not treat as compromised):**

- Repository-root `.env` is **not tracked** and is covered by `.gitignore:8-11`
  (`git ls-files --error-unmatch .env` → not tracked; `git check-ignore -v .env` → `.gitignore:11`).
- `.tok.txt` (session token used by ad-hoc QA scripts) is not tracked.
- `AUTH_SECRET` values are not committed; `.env.example` contains only the
  documented placeholder `"your-secret-key-at-least-32-characters-long"`.

---

## 2. Why rotation is mandatory even though the line was deleted

Deleting a line does not un-publish it. Anyone who cloned, forked, or fetched the
repository between `4bad035` and `df549a2` holds the value. Removing the commit
from history is **cosmetic**; the only control that actually restores security is
changing the credential.

Treat the credential as **permanently compromised** from `4bad035` onward.

---

## 3. Rotation procedure

1. **Rotate the admin password** in every environment that ever ran this code
   (local `.env`, Docker, any deployment). Set a new value for `ADMIN_PASSWORD`
   and complete the long-password requirement described in `.env.example:10-13`.
2. **Re-seed or reset the admin row.** `frontend/scripts/seed.ts` only creates the
   admin when it does not already exist (`seed.ts:134-149`), so changing the env
   var alone does **not** update an existing account. Either re-seed into a clean
   database, or update the row directly:
   `UPDATE users SET password = <new bcrypt hash> WHERE email = 'admin@deepsea.io';`
3. **Rotate `AUTH_SECRET` if you have any reason to believe it was also exposed.**
   Rotating it invalidates all outstanding session cookies (7-day lifetime,
   `backend/src/routes/auth.ts:38-51`). Note it must be configured **identically**
   on the `frontend` and `backend` services, or `/api/assistant` returns 401.
4. **Rotate device keys** (`ESP32_DEVICE_KEYS` / `ESP32_DEVICE_KEY`) if any device
   credential beyond the admin password was ever shared through this repository.
   See `backend/src/lib/deviceAuth.ts` for the expected format.
5. **Verify** no further plaintext secrets exist in the working tree:
   `git grep -nE "(password|secret|api[_-]?key)\s*[:=]\s*['\"][^'\"]{8,}" -- ':!*.example' ':!*.md'`

---

## 4. Git history rewrite — requires explicit approval

Not performed during this stabilization pass, and deliberately so.

Rewriting history to purge the credential would:

- rewrite every commit from `4bad035` forward and change all descendant SHAs,
- require a `--force` push that invalidates every existing clone and fork,
- break any open pull request, and
- still not un-expose the value to anyone who already fetched it.

Because it is irreversible and does not substitute for rotation, it needs a
deliberate, separate decision from the repository owner — ideally executed on a
fresh repository rather than by force-pushing this one.

**Recommended order: rotate first (mandatory), purge later (optional, approval required).**

If approval is given, the safe sequence is
`git filter-repo --path frontend/scripts/seed.ts --invert-paths` (or a targeted
`--replace-text`), followed by re-adding the current, cleaned file, then a
force-push and remote GC. Coordinate all clones beforehand.

---

## 5. Prevented at the source (code state at time of writing)

`frontend/scripts/seed.ts:139-142` now fails loudly rather than minting a
privileged account with a default password:

```ts
const adminPass = process.env.ADMIN_PASSWORD;
if (!adminPass) {
  throw new Error("ADMIN_PASSWORD must be set before seeding an admin account.");
}
```

`backend/jest.setup.ts` supplies a **test-only** `ADMIN_PASSWORD` fallback so
suites never need a hardcoded credential; it is loaded by Jest alone and never by
the production server.
