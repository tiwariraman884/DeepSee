# DeepSea Guardian — Manual Screen-Reader Verification Checklist (`FPC-033`)

- **Current Status:** **`NOT_RUN`** (Operator Action Required before closing `FPC-033`)
- **Recommended Tooling:** NVDA (Windows) with Chrome/Edge, JAWS, or macOS VoiceOver with Safari.

| # | Route / Workflow | Operator Steps (Keyboard + Screen Reader) | Expected Announcement / Behavior | Status (`PASS` / `FAIL` / `NOT_RUN`) |
|---|---|---|---|---|
| 1 | **`/login` Validation & Sign-In** | Submit empty form with `Enter`; inspect error; enter credentials with `Tab` and submit. | Error message announced (`role="alert"` / `aria-live`); focus order logical; redirect to `/dashboard` announced. | `NOT_RUN` |
| 2 | **`/dashboard` Landmarks & KPIs** | Navigate by landmarks (`D` in NVDA) and headings (`H`). | `main` landmark and `h1` present; KPI values and chart summaries readable without mouse hover. | `NOT_RUN` |
| 3 | **`/map` Interactive Ocean Map** | Tab into the map region and adjacent controls/tables. | Map container announced as region with monitoring point/route count (`Interactive ocean map showing...`); tabular/control alternatives accessible. | `NOT_RUN` |
| 4 | **`/drones` Live SSE Updates** | Trigger/observe simulated telemetry or mission dispatch while listening. | Live status updates and mission dispatch buttons have clear accessible names and do not steal focus. | `NOT_RUN` |
| 5 | **`/alerts` Incident Triage** | Navigate alert list, severity badges, and acknowledge/resolve buttons. | Severity level and alert title clearly spoken; action buttons confirm state change. | `NOT_RUN` |
| 6 | **`/reports` PDF Export** | Tab to incident report download/export action and press `Enter`. | Button name and download/status feedback clearly announced. | `NOT_RUN` |
| 7 | **`/settings` Unsaved Cancel Dialog** | Modify a setting, trigger Cancel to open modal, press `Tab`, then press `Escape`. | Focus moves into dialog ("Keep Editing" focused); `role="dialog"` title announced; `Escape` closes dialog cleanly. | `NOT_RUN` |
| 8 | **`/admin` Tables & Device Controls** | Navigate device credential table, forms, and action buttons. | Table headers associated with cells; form labels and destructive confirmation prompts announced. | `NOT_RUN` |

## Operator Sign-Off
- **Tester / Role:** ______________________
- **Screen Reader & Browser Version:** ______________________
- **Date:** ______________________
- **Outcome (`PASS` / `FAIL` + Defect Notes):** ______________________
