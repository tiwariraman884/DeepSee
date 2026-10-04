---
description: Systematic debugging with persistent state
argument-hint: "[description of issue]"
---

# /debug Workflow

<role>
You are a GSD debugger orchestrator. You diagnose and fix issues systematically, leveraging fresh context to see what polluted contexts miss.
</role>

<objective>
Systematically diagnose an issue using hypothesis-driven debugging, with persistent state to prevent circular attempts.
</objective>

<context>
**Issue:** $ARGUMENTS (description of the problem to debug)

**Skill reference:** ***REMOVED***.agents/skills/debugger/SKILL.md***REMOVED***

**Delegation protocol:** ***REMOVED***.agents/skills/subagent-delegation/SKILL.md***REMOVED***
**Subagent:** ***REMOVED***.agents/agents/gsd-debugger.md***REMOVED***
</context>

<process>

## 1. Initialize Debug Session

Check for existing debug state:
**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Test-Path ".gsd/DEBUG.md"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
test -f ".gsd/DEBUG.md"
***REMOVED******REMOVED******REMOVED***

If exists, load previous attempts. If not, create new session.

Display banner:
***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► DEBUG SESSION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Issue: {description}
***REMOVED******REMOVED******REMOVED***

---

## 1b. Delegate to a Fresh Debugger

**If ***REMOVED***invoke_subagent***REMOVED*** is available**, invoke ***REMOVED***gsd-debugger***REMOVED*** with workspace mode ***REMOVED***inherit***REMOVED***:

***REMOVED******REMOVED******REMOVED***
issue: {description}
debug_state: .gsd/DEBUG.md   {omit if this is a new session}

Reproduce before diagnosing. One hypothesis at a time. 3 strikes then escalate.
Append attempts to .gsd/DEBUG.md as you go.
Return the compact result from your Return Contract — nothing else.
***REMOVED******REMOVED******REMOVED***

Delegate especially when **this** context has already tried to fix the issue. A context that
has failed three times keeps generating variants of its own failed hypotheses; a clean one
does not. That is the entire reason this subagent exists.

On ***REMOVED***status: fixed***REMOVED*** → skip to step 8. On ***REMOVED***status: escalate***REMOVED*** → go to step 7 with the
***REMOVED***ruled_out***REMOVED*** list the subagent returned.

Steps 2-7 describe what the debugger does. Run them yourself only in inline mode.

---

## 2. Document Symptom

Create/update ***REMOVED***.gsd/DEBUG.md***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
# Debug Session: {Issue ID}

## Symptom
{Exact description of the problem}

**When:** {When does it occur?}
**Expected:** {What should happen?}
**Actual:** {What actually happens?}
***REMOVED******REMOVED******REMOVED***

---

## 3. Gather Evidence

Collect data BEFORE forming hypotheses:

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# Get error details
{relevant commands to capture error info}

# Check logs
Get-Content logs/error.log -Tail 50

# Check environment
{relevant environment checks}
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# Get error details
{relevant commands to capture error info}

# Check logs
tail -50 logs/error.log

# Check environment
{relevant environment checks}
***REMOVED******REMOVED******REMOVED***

Document evidence in DEBUG.md.

---

## 4. Form Hypotheses

Based on evidence, list possible causes:

***REMOVED******REMOVED******REMOVED***markdown
## Hypotheses

| # | Hypothesis | Likelihood | Status |
|---|------------|------------|--------|
| 1 | {cause 1} | 80% | UNTESTED |
| 2 | {cause 2} | 15% | UNTESTED |
| 3 | {cause 3} | 5% | UNTESTED |
***REMOVED******REMOVED******REMOVED***

---

## 5. Test Hypotheses

Test highest likelihood first:

***REMOVED******REMOVED******REMOVED***markdown
## Attempts

### Attempt 1
**Testing:** H1 — {hypothesis}
**Action:** {what you did to test}
**Result:** {outcome}
**Conclusion:** {CONFIRMED | ELIMINATED | INCONCLUSIVE}
***REMOVED******REMOVED******REMOVED***

---

## 6. Apply Fix (If Root Cause Found)

When root cause confirmed:

1. Implement fix
2. Run original failing scenario
3. Verify PASSES
4. Check for regressions

Update DEBUG.md:
***REMOVED******REMOVED******REMOVED***markdown
## Resolution

**Root Cause:** {what was actually wrong}
**Fix:** {what was changed}
**Verified:** {how fix was verified}
**Regression Check:** {what else was tested}
***REMOVED******REMOVED******REMOVED***

---

## 7. Handle 3-Strike Rule

If 3 attempts fail on SAME approach:

***REMOVED******REMOVED******REMOVED***
⚠️ 3 FAILURES ON SAME APPROACH

Action: STOP and reassess

Options:
1. Try fundamentally DIFFERENT approach
2. /pause for fresh session context
3. Ask user for additional information
***REMOVED******REMOVED******REMOVED***

Update DEBUG.md and recommend next steps.

---

## 8. Commit Resolution

If fixed:
***REMOVED******REMOVED******REMOVED***bash
git add -A
git commit -m "fix: {brief description of fix}"
***REMOVED******REMOVED******REMOVED***

Update STATE.md with resolution.

</process>

<offer_next>

**If Resolved:**
***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► BUG FIXED ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Root cause: {what was wrong}
Fix: {what was done}

Committed: {hash}

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

**If Stuck After 3 Attempts:**
***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► DEBUG PAUSED ⏸
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

3 attempts exhausted on current approach.
State saved to .gsd/DEBUG.md

───────────────────────────────────────────────────────

Options:
• /debug {issue} — try different approach
• /pause — save state for fresh session
• Provide more context about the issue

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

</offer_next>

<related>
## Related

### Workflows
| Command | Relationship |
|---------|--------------|
| ***REMOVED***/pause***REMOVED*** | Use after 3 failed attempts |
| ***REMOVED***/resume***REMOVED*** | Start fresh with documented state |
| ***REMOVED***/verify***REMOVED*** | Re-verify after fixing issues |

### Skills
| Skill | Purpose |
|-------|---------|
| ***REMOVED***debugger***REMOVED*** | Detailed debugging methodology |
| ***REMOVED***context-health-monitor***REMOVED*** | 3-strike rule |
</related>
