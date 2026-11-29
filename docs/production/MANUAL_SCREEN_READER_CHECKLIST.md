# DeepSea Guardian — Manual Screen-Reader Verification Checklist (***REMOVED***FPC-033***REMOVED***)

- **Current Status:** *****REMOVED***NOT_RUN***REMOVED***** (Operator Action Required before closing ***REMOVED***FPC-033***REMOVED***)
- **Recommended Tooling:** NVDA (Windows) with Chrome/Edge, JAWS, or macOS VoiceOver with Safari.

| # | Route / Workflow | Operator Steps (Keyboard ***REMOVED*** Screen Reader) | Expected Announcement / Behavior | Status (***REMOVED***PASS***REMOVED*** / ***REMOVED***FAIL***REMOVED*** / ***REMOVED***NOT_RUN***REMOVED***) |
|---|---|---|---|---|
| 1 | *****REMOVED***/login***REMOVED*** Validation & Sign-In** | Submit empty form with ***REMOVED***Enter***REMOVED***; inspect error; enter credentials with ***REMOVED***Tab***REMOVED*** and submit. | Error message announced (***REMOVED***role="alert"***REMOVED*** / ***REMOVED***aria-live***REMOVED***); focus order logical; redirect to ***REMOVED***/dashboard***REMOVED*** announced. | ***REMOVED***NOT_RUN***REMOVED*** |
| 2 | *****REMOVED***/dashboard***REMOVED*** Landmarks & KPIs** | Navigate by landmarks (***REMOVED***D***REMOVED*** in NVDA) and headings (***REMOVED***H***REMOVED***). | ***REMOVED***main***REMOVED*** landmark and ***REMOVED***h1***REMOVED*** present; KPI values and chart summaries readable without mouse hover. | ***REMOVED***NOT_RUN***REMOVED*** |
| 3 | *****REMOVED***/map***REMOVED*** Interactive Ocean Map** | Tab into the map region and adjacent controls/tables. | Map container announced as region with monitoring point/route count (***REMOVED***Interactive ocean map showing...***REMOVED***); tabular/control alternatives accessible. | ***REMOVED***NOT_RUN***REMOVED*** |
| 4 | *****REMOVED***/drones***REMOVED*** Live SSE Updates** | Trigger/observe simulated telemetry or mission dispatch while listening. | Live status updates and mission dispatch buttons have clear accessible names and do not steal focus. | ***REMOVED***NOT_RUN***REMOVED*** |
| 5 | *****REMOVED***/alerts***REMOVED*** Incident Triage** | Navigate alert list, severity badges, and acknowledge/resolve buttons. | Severity level and alert title clearly spoken; action buttons confirm state change. | ***REMOVED***NOT_RUN***REMOVED*** |
| 6 | *****REMOVED***/reports***REMOVED*** PDF Export** | Tab to incident report download/export action and press ***REMOVED***Enter***REMOVED***. | Button name and download/status feedback clearly announced. | ***REMOVED***NOT_RUN***REMOVED*** |
| 7 | *****REMOVED***/settings***REMOVED*** Unsaved Cancel Dialog** | Modify a setting, trigger Cancel to open modal, press ***REMOVED***Tab***REMOVED***, then press ***REMOVED***Escape***REMOVED***. | Focus moves into dialog ("Keep Editing" focused); ***REMOVED***role="dialog"***REMOVED*** title announced; ***REMOVED***Escape***REMOVED*** closes dialog cleanly. | ***REMOVED***NOT_RUN***REMOVED*** |
| 8 | *****REMOVED***/admin***REMOVED*** Tables & Device Controls** | Navigate device credential table, forms, and action buttons. | Table headers associated with cells; form labels and destructive confirmation prompts announced. | ***REMOVED***NOT_RUN***REMOVED*** |

## Operator Sign-Off
- **Tester / Role:** ______________________
- **Screen Reader & Browser Version:** ______________________
- **Date:** ______________________
- **Outcome (***REMOVED***PASS***REMOVED*** / ***REMOVED***FAIL***REMOVED*** ***REMOVED*** Defect Notes):** ______________________
