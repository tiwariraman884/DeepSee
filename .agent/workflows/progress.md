---
description: Show current position in roadmap and next steps
---

# /progress Workflow

<objective>
Quick status check — where are we and what's next?
</objective>

<process>

## 1. Load Current State

Read:
- ***REMOVED***.gsd/STATE.md***REMOVED*** — Current position
- ***REMOVED***.gsd/ROADMAP.md***REMOVED*** — Phase statuses

---

## 2. Calculate Progress

Count phases:
- Total phases
- Completed phases (✅)
- In progress (🔄)
- Blocked (⏸️)
- Not started (⬜)

---

## 3. Display Status

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► PROGRESS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Project: {project name from SPEC.md}
Milestone: {milestone from ROADMAP.md}

───────────────────────────────────────────────────────

PHASES

✅ Phase 1: {Name}
✅ Phase 2: {Name}
🔄 Phase 3: {Name} ← CURRENT
⬜ Phase 4: {Name}
⬜ Phase 5: {Name}

Progress: {completed}/{total} ({percentage}%)

───────────────────────────────────────────────────────

CURRENT TASK

{Current task from STATE.md, or "None"}

───────────────────────────────────────────────────────

BLOCKERS

{Blockers from STATE.md, or "None"}

───────────────────────────────────────────────────────

▶ NEXT UP

{Recommended next action based on state}

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

---

## 4. Suggest Action

Based on status, recommend:

| State | Recommendation |
|-------|----------------|
| Phase in progress | ***REMOVED***/execute {N}***REMOVED*** to continue |
| Phase done, not verified | ***REMOVED***/verify {N}***REMOVED*** |
| Verification failed | ***REMOVED***/execute {N} --gaps-only***REMOVED*** |
| All phases complete | Celebrate! 🎉 |
| No phases started | ***REMOVED***/plan 1***REMOVED*** to begin |
| SPEC not finalized | Complete SPEC.md first |

</process>
