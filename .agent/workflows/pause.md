---
description: Context hygiene — dump state for clean session handoff
---

# /pause Workflow

<objective>
Safely pause work with complete state preservation for session handoff.
</objective>

<when_to_use>
- Ending a work session
- Context getting heavy (many failed attempts)
- Switching to a different task
- Before taking a break
- After 3***REMOVED*** debugging failures (Context Hygiene rule)
</when_to_use>

<process>

## 1. Capture Current State

Update ***REMOVED***.gsd/STATE.md***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
## Current Position
- **Phase**: {current phase number and name}
- **Task**: {specific task in progress, if any}
- **Status**: Paused at {timestamp}

## Last Session Summary
{What was accomplished this session}

## In-Progress Work
{Any uncommitted changes or partial work}
- Files modified: {list}
- Tests status: {passing/failing/not run}

## Blockers
{What was preventing progress, if anything}

## Context Dump
{Critical context that would be lost}:

### Decisions Made
- {Decision 1}: {rationale}
- {Decision 2}: {rationale}

### Approaches Tried
- {Approach 1}: {outcome}
- {Approach 2}: {outcome}

### Current Hypothesis
{Best guess at solution/issue}

### Files of Interest
- ***REMOVED***{file1}***REMOVED***: {what's relevant}
- ***REMOVED***{file2}***REMOVED***: {what's relevant}

## Next Steps
1. {Specific first action for next session}
2. {Second priority}
3. {Third priority}
***REMOVED******REMOVED******REMOVED***

---

## 2. Add Journal Entry

Create entry in ***REMOVED***.gsd/JOURNAL.md***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
## Session: {YYYY-MM-DD HH:MM}

### Objective
{What this session was trying to accomplish}

### Accomplished
- {Item 1}
- {Item 2}

### Verification
- [x] {What was verified}
- [ ] {What still needs verification}

### Paused Because
{Reason for pausing}

### Handoff Notes
{Critical info for resuming}
***REMOVED******REMOVED******REMOVED***

---

## 3. Commit State

***REMOVED******REMOVED******REMOVED***bash
git add .gsd/STATE.md .gsd/JOURNAL.md
git commit -m "docs: pause session - {brief reason}"
***REMOVED******REMOVED******REMOVED***

---

## 4. Display Handoff

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► SESSION PAUSED ⏸
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

State saved to:
• .gsd/STATE.md
• .gsd/JOURNAL.md

───────────────────────────────────────────────────────

To resume later:

/resume

───────────────────────────────────────────────────────

💡 Fresh context = fresh perspective
   The struggles end here. Next session starts clean.

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

</process>

<context_hygiene>
If pausing due to debugging failures:

1. Be explicit about what failed
2. Document exact error messages
3. List files that were touched
4. State your hypothesis clearly
5. Suggest what to try next (different approach)

A fresh context often immediately sees solutions that a polluted context missed.
</context_hygiene>

<proactive_state_save>
## Proactive Auto-Save (Session Limit Protection)

**Problem:** If a session hard-terminates (usage/context limit), ***REMOVED***/pause***REMOVED*** becomes unreachable.

**Solution:** The agent should auto-save state BEFORE limits are hit.

### When to Auto-Save

| Trigger | Action |
|---------|--------|
| Context usage reaches ~50-70% | Write lightweight state snapshot to ***REMOVED***.gsd/STATE.md***REMOVED*** |
| 3-strike debugging rule fires | Save state dump BEFORE recommending ***REMOVED***/pause***REMOVED*** |
| Extended session detected | Periodic state checkpoints to ***REMOVED***.gsd/STATE.md***REMOVED*** |

### Auto-Save Protocol

1. **Detect** context health warning signals (see context-health-monitor skill)
2. **Write** current state to ***REMOVED***.gsd/STATE.md***REMOVED*** immediately
3. **Then** inform the user and recommend ***REMOVED***/pause***REMOVED***
4. If session terminates unexpectedly, state is already saved

### Minimum Auto-Save Content

***REMOVED******REMOVED******REMOVED***markdown
## Auto-Save: {timestamp}
- **Phase**: {current phase}
- **Task**: {current task or "between tasks"}
- **Last Action**: {what was just completed}
- **Next Step**: {what should happen next}
***REMOVED******REMOVED******REMOVED***

**Key principle:** Save first, recommend second. Never rely on the user being able to issue ***REMOVED***/pause***REMOVED***.
</proactive_state_save>
