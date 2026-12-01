# Dependency Security Report (FPC-023)

## Summary
- **Backend (`backend/`)**: `npm audit --omit=dev` = **0 vulnerabilities** (`critical: 0`, `high: 0`, `moderate: 0`, `low: 0`). Full `npm audit` = **26 dev-only advisories** (`4 high`, `22 moderate`, `0 critical`) confined to `jest` / `esbuild-jest` (`@jest/*`, `braces`, `micromatch`, `glob`, `minimatch`, `decode-uri-component`, `source-map-resolve`). DevDependencies are excluded from the production runtime image (`npm ci --omit=dev`).
- **Frontend (`frontend/`)**:
  - **Before (`FPC` baseline):** `3` production vulnerabilities (`0 critical`, `2 high` in `postcss` & `zod`, `1 moderate` in `next`).
  - **Remediation applied:** Deliberately upgraded `next` (`^15.5.27` → `16.4.6`), `eslint-config-next` (`15.1.6` → `16.4.6`), `@next/bundle-analyzer` (`^15.0.8` → `16.4.6`), `zod` (`^3.24.1` → `4.6.7`), `@hookform/resolvers` (`^3.10.0` → `7.0.9`), `react-hook-form` (`^7.54.2` → latest), and `postcss` (`^8.5.1` → latest). Migrated `src/middleware.ts` → `src/proxy.ts` (`proxy` export), switched `npm run lint` to `eslint .` (`eslint.config.mjs`), and made `@next/bundle-analyzer` lazy-loaded only when `ANALYZE=true`.
  - **After (`npm audit --omit=dev` & `npm audit`):** **0 vulnerabilities** (`critical: 0`, `high: 0`, `moderate: 0`, `low: 0`) across both production and full dependency trees.
  - **Compatibility verified:** React `19.0.0`, `next-auth@5.0.0-beta.32`, `tsc --noEmit`, `eslint .`, `npm test` (`36/36`), `next build` (`96` routes), `deepsea-fpc-frontend:v2` Docker build, and Playwright Nginx E2E (`proxy.ts` auth redirect, Zod form validation, SSE, PDF).

**Status:** `FPC-023` **`RESOLVED`**.
