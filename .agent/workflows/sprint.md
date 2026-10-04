---
description: Create and manage a time-boxed sprint for quick focused work
argument-hint: "[new|status|close] [sprint-name]"
---

# /sprint Workflow

<objective>
Manage time-boxed sprints for quick, focused work outside the full milestone/phase cycle.
Sprints are ideal for bug fixes, small features, or exploratory work that doesn't warrant a full planning cycle.
</objective>

<process>

## 1. Parse Arguments

Extract from $ARGUMENTS:
- **Action**: ***REMOVED***new***REMOVED*** (default), ***REMOVED***status***REMOVED***, or ***REMOVED***close***REMOVED***
- **Sprint name**: identifier for the sprint

**If no arguments:** Default to ***REMOVED***new***REMOVED*** and ask for sprint details.

---

## 2a. Action: New Sprint

### Gather Sprint Information

Ask for:
- **Name** — Sprint identifier (e.g., "bugfix-auth", "spike-caching")
- **Goal** — One sentence describing the sprint goal
- **Duration** — Timeframe (e.g., "2 days", "1 week")
- **Scope** — Tasks included and explicitly excluded

### Create Sprint File

Create ***REMOVED***.gsd/SPRINT.md***REMOVED*** using the template from ***REMOVED***.gsd/templates/sprint.md***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
# Sprint {N} — {Sprint Name}

> **Duration**: {start-date} to {end-date}
> **Status**: In Progress

## Goal
{One sentence goal}

## Scope

### Included
- {Task 1}
- {Task 2}

### Explicitly Excluded
- {Out of scope item}

## Tasks

| Task | Assignee | Status | Est. Hours |
|------|----------|--------|------------|
| {Task 1} | Claude | ⬜ Todo | — |
| {Task 2} | Claude | ⬜ Todo | — |

## Daily Log

### {today's date}
- Sprint created
***REMOVED******REMOVED******REMOVED***

### Update STATE.md

***REMOVED******REMOVED******REMOVED***markdown
## Current Position
- **Sprint**: {name}
- **Status**: Sprint in progress
- **Milestone**: (paused if active)
***REMOVED******REMOVED******REMOVED***

### Commit

***REMOVED******REMOVED******REMOVED***bash
git add .gsd/SPRINT.md .gsd/STATE.md
git commit -m "docs: create sprint {name}"
***REMOVED******REMOVED******REMOVED***

---

## 2b. Action: Status

Read ***REMOVED***.gsd/SPRINT.md***REMOVED*** and display:

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► SPRINT STATUS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Sprint: {name}
Duration: {start} to {end}
Tasks: {done}/{total} complete

{task table}

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

---

## 2c. Action: Close

### Verify Sprint Complete

Check all tasks are done or explicitly deferred.

### Generate Retrospective

Append to ***REMOVED***.gsd/SPRINT.md***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
## Retrospective ({date})

### What Went Well
- {auto-extract from daily log}

### What Could Improve
- {identify blockers or friction}

### Action Items
- [ ] {carry-forward items}
***REMOVED******REMOVED******REMOVED***

### Archive Sprint

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
New-Item -ItemType Directory -Force ".gsd/sprints"
Move-Item ".gsd/SPRINT.md" ".gsd/sprints/{name}-SPRINT.md"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
mkdir -p .gsd/sprints
mv .gsd/SPRINT.md ".gsd/sprints/{name}-SPRINT.md"
***REMOVED******REMOVED******REMOVED***

### Update STATE.md

Restore previous milestone position or mark as idle.

### Commit

***REMOVED******REMOVED******REMOVED***bash
git add .gsd/sprints/ .gsd/STATE.md
git commit -m "docs: close sprint {name}"
***REMOVED******REMOVED******REMOVED***

### Display Result

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► SPRINT CLOSED ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Sprint: {name}
Tasks completed: {N}/{total}

───────────────────────────────────────────────────────

▶ NEXT

/resume — Return to milestone work
/sprint new — Start another sprint

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

</process>

<related>
## Related

### Workflows
| Command | Relationship |
|---------|--------------|
| ***REMOVED***/plan***REMOVED*** | Full planning cycle (use for milestone work) |
| ***REMOVED***/execute***REMOVED*** | Full execution cycle (use for milestone work) |
| ***REMOVED***/pause***REMOVED*** | Pause current work for handoff |

### Templates
| Template | Purpose |
|----------|---------|
| ***REMOVED***sprint.md***REMOVED*** | Sprint document structure |
</related>
