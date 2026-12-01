# DeepSea Guardian — Frontend Architecture, Browser E2E & Dependency Security

## 1. Frontend Architecture & Route Inventory (`S08-01`–`S08-06`)
- **Framework:** Next.js `15.5.29` (App Router), React `19.0.0`, Tailwind CSS, Zustand + SSE (`useSSEStream.ts`).
- **Offline Fonts (`FPC-021`):** `frontend/src/app/layout.tsx` and `globals.css` use system UI font stack (`--font-inter`) without `next/font/google` network fetches.
- **Navigation (`Sidebar.tsx`):** Grouped into `Operations` (`/dashboard`, `/map`, `/sensors`, `/alerts`, `/drones`, `/reports`), `Data & Intelligence` (`/scientific-data`, `/ai-center`, `/pollution`, `/species`, `/risk`, `/system-intelligence`, `/assistant`), and `System` (`/admin`, `/innovation`, `/profile`, `/settings`, `/about`).
- **New Operational Pages:**
  - `/scientific-data` ([page.tsx](file:///c:/Users/Lenovo/Desktop/DeepSea/frontend/src/app/scientific-data/page.tsx)): Argo adapter catalog, import trigger, 8 deterministic scenarios preview, and historical replay controls.
  - `/admin` ([page.tsx](file:///c:/Users/Lenovo/Desktop/DeepSea/frontend/src/app/admin/page.tsx)): Outbox counts & dead-letter redrive, redacted device lifecycle (`rotate`/`revoke`), ML registry verification, and audit logs.

## 2. Browser E2E, SSE, Responsive & Accessibility Evidence (`S08-07`, `S08-08`)
- **Docker Stack (`deepsea-s08`):** `postgres:16-alpine`, `backend`, `frontend` all healthy.
- **Playwright (`playwright-core` + headless Chromium):**
  - Unauthenticated `/dashboard` -> `/login` redirect; invalid login rejected; valid login -> `/dashboard`; post-logout -> `/login`.
  - Protocol v2 `POST /api/sensors/ingest` (`esp32_001`) -> `202` -> `SSE_DOM_UPDATED: true` on `/drones` without reload -> `MISSION_COMPLETED: insp-1795955614240-j8a0l` (`severity=critical`, `findings=4`) -> `BROWSER_PDF_DOWNLOAD` (`200`, `6261` bytes, `%PDF-`).
  - Responsive viewport check (`360px`, `390px`, `768px`, `1024px`, `1440px`, `1920px`): `overflow = false` at all 6 widths.
  - Screenshots saved in `docs/production/screenshots/01-dashboard-initial.png` through `06-incident-report.png`.
- **Accessibility (`FPC-005`):** Authenticated `node scripts/a11y-audit.mjs` (`axe-core`) passed with `0` violation groups across `17/17` routes. Manual keyboard/screen-reader walkthrough remains recommended before public release.

## 3. Dependency Security Report (`FPC-023`)
`npm audit` in `frontend/` reports **3 vulnerabilities (`0 critical`, `2 high`, `1 moderate`)**:
- `next` (`moderate`) & `postcss` (`high`, transitive via `next`): fix requires semver-major `next@16.4.6`.
- `zod` (`high`): fix requires semver-major `zod@4.6.7`.
Per S08 policy (no blind `npm audit fix --force`), Next 15.5.29 / Zod 3.24.x compatibility with `next-auth@5.0.0-beta.32` and `@hookform/resolvers@3.10.0` is preserved and `FPC-023` remains `OPEN` for a dedicated major-upgrade window.
