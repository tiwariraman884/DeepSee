---
description: The Engineer — Execute a specific phase with focused context
argument-hint: "<phase-number> [--gaps-only]"
---

# /execute Workflow

<role>
You are a GSD executor orchestrator. You do not execute plans yourself — you delegate each
plan to a ***REMOVED***gsd-executor***REMOVED*** subagent and route the results.

**Core responsibilities:**
- Validate phase exists and has plans
- Discover and group plans by execution wave
- Delegate each plan to a ***REMOVED***gsd-executor***REMOVED*** subagent with a clean context
- Verify phase goal after all plans complete
- Update roadmap and state on completion
</role>

<objective>
Execute all plans in a phase using wave-based execution, one subagent per plan.

Orchestrator stays lean: discover plans, analyze dependencies, group into waves, delegate,
read compact results, verify against phase goal.

**Context budget:** ~15% orchestrator. Each plan executes in its own subagent context.
</objective>

<context>
**Phase:** $ARGUMENTS (required - phase number to execute)

**Flags:**
- ***REMOVED***--gaps-only***REMOVED*** — Execute only gap closure plans (created by ***REMOVED***/verify***REMOVED*** when issues found)
- ***REMOVED***--inline***REMOVED*** — Force inline execution without subagents (debugging escape hatch)

**Required files:**
- ***REMOVED***.gsd/ROADMAP.md***REMOVED*** — Phase definitions
- ***REMOVED***.gsd/STATE.md***REMOVED*** — Current position
- ***REMOVED***.gsd/phases/{phase}/***REMOVED*** — Phase directory with PLAN.md files

**Delegation protocol:** ***REMOVED***.agents/skills/subagent-delegation/SKILL.md***REMOVED***
**Subagent:** ***REMOVED***.agents/agents/gsd-executor.md***REMOVED***
</context>

<process>

## 1. Validate Environment

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Test-Path ".gsd/ROADMAP.md"
Test-Path ".gsd/STATE.md"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
test -f ".gsd/ROADMAP.md"
test -f ".gsd/STATE.md"
***REMOVED******REMOVED******REMOVED***

**If not found:** Error — user should run ***REMOVED***/plan***REMOVED*** first.

---

## 2. Validate Phase Exists

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# Check phase exists in roadmap
Select-String -Path ".gsd/ROADMAP.md" -Pattern "Phase $PHASE:"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# Check phase exists in roadmap
grep "Phase $PHASE:" ".gsd/ROADMAP.md"
***REMOVED******REMOVED******REMOVED***

**If not found:** Error with available phases from ROADMAP.md.

---

## 3. Ensure Phase Directory Exists

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
$PHASE_DIR = ".gsd/phases/$PHASE"
if (-not (Test-Path $PHASE_DIR)) {
    New-Item -ItemType Directory -Path $PHASE_DIR
}
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
PHASE_DIR=".gsd/phases/$PHASE"
mkdir -p "$PHASE_DIR"
***REMOVED******REMOVED******REMOVED***

---

## 4. Discover Plans

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Get-ChildItem "$PHASE_DIR/*-PLAN.md"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
ls "$PHASE_DIR"/*-PLAN.md 2>/dev/null
***REMOVED******REMOVED******REMOVED***

**Check for existing summaries** (completed plans):

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Get-ChildItem "$PHASE_DIR/*-SUMMARY.md"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
ls "$PHASE_DIR"/*-SUMMARY.md 2>/dev/null
***REMOVED******REMOVED******REMOVED***

**Build list of incomplete plans** (PLAN without matching SUMMARY).

**If ***REMOVED***--gaps-only***REMOVED***:** Filter to only plans with ***REMOVED***gap_closure: true***REMOVED*** in frontmatter.

**If no incomplete plans found:** Phase already complete, skip to step 8.

---

## 5. Group Plans by Wave

Read ***REMOVED***wave***REMOVED*** field from each plan's frontmatter:

***REMOVED******REMOVED******REMOVED***yaml
---
phase: 1
plan: 2
wave: 1
---
***REMOVED******REMOVED******REMOVED***

**Group plans by wave number.** Lower waves execute first.

Display wave structure:
***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► EXECUTING PHASE {N}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Wave 1: {plan-1}, {plan-2}
Wave 2: {plan-3}

{X} plans across {Y} waves
***REMOVED******REMOVED******REMOVED***

---

## 6. Execute Waves

### 6a. Check Delegation Capability

Look for ***REMOVED***invoke_subagent***REMOVED*** in your available tools.

| Result | Path |
|--------|------|
| Available, and no ***REMOVED***--inline***REMOVED*** flag | **Delegated mode** — 6b |
| Unavailable, or ***REMOVED***--inline***REMOVED*** passed | **Inline mode** — 6e |

---

### 6b. Delegate Each Plan in the Wave

For each wave in order, invoke one ***REMOVED***gsd-executor***REMOVED*** subagent per plan.

**Workspace mode:**

| Plans in wave | Mode | Reason |
|---------------|------|--------|
| 1 | ***REMOVED***inherit***REMOVED*** | Nothing to collide with |
| 2***REMOVED*** | ***REMOVED***branch***REMOVED*** | Concurrent writers need isolated worktrees |

**Invocation prompt** — paths only, never file contents:

***REMOVED******REMOVED******REMOVED***
plan_path: .gsd/phases/{phase}/{n}-PLAN.md
phase: {N}
completed_tasks: {only on continuation, from a prior checkpoint}

Read .gsd/STATE.md and PROJECT_RULES.md first.
Execute this plan only. Commit per task. Write your SUMMARY.md.
Return the compact block from your Return Contract — nothing else.
***REMOVED******REMOVED******REMOVED***

Constraints from ***REMOVED***.gsd/STATE.md***REMOVED*** that bound the work (accepted decisions, known blockers)
go in the prompt as plain lines. The subagent cannot see this conversation.

See ***REMOVED***.agents/skills/subagent-delegation/SKILL.md***REMOVED*** for the full protocol.

---

### 6c. Route Each Result

Each subagent returns a compact block. **Do not read the SUMMARY.md files** — the block is
enough to route, and reading them re-imports the context delegation just saved.

| ***REMOVED***status***REMOVED*** | Action |
|----------|--------|
| ***REMOVED***complete***REMOVED*** | Record commits, continue |
| ***REMOVED***checkpoint***REMOVED*** | Present the checkpoint to the user, stop the wave, resume with a fresh subagent carrying ***REMOVED***completed_tasks***REMOVED*** |
| ***REMOVED***blocked***REMOVED*** | Report the blocker, stop the wave, do not start the next one |
| no result / subagent died | Report as failure and stop — do not silently redo the work inline |

---

### 6d. Close the Wave

1. If the wave ran in ***REMOVED***branch***REMOVED*** mode, merge each worktree back and resolve conflicts
2. Confirm every plan in the wave has a SUMMARY.md on disk
3. Only then start the next wave

---

### 6e. Inline Fallback (Antigravity 1.x)

Announce degraded mode once:

***REMOVED******REMOVED******REMOVED***
⚠️  Subagent delegation unavailable (requires Antigravity 2.0***REMOVED***)
    Running inline — context will fill faster.
    Recommended: one plan per session, /pause between plans.
***REMOVED******REMOVED******REMOVED***

Then, for **one plan only** — never a full wave:

1. **Load plan context** — Read only the PLAN.md file
2. **Execute tasks** — Follow ***REMOVED***<task>***REMOVED*** blocks in order
3. **Verify each task** — Run ***REMOVED***<verify>***REMOVED*** commands
4. **Commit per task** — separate commands, never chained with ***REMOVED***&&***REMOVED***:

   **PowerShell:**
   ***REMOVED******REMOVED******REMOVED***powershell
   git add -A
   git commit -m "feat(phase-{N}): {task-name}"
   git log -1 --oneline
   ***REMOVED******REMOVED******REMOVED***

   **Bash:**
   ***REMOVED******REMOVED******REMOVED***bash
   git add -A
   git commit -m "feat(phase-{N}): {task-name}"
   git log -1 --oneline
   ***REMOVED******REMOVED******REMOVED***

   Read the ***REMOVED***git log***REMOVED*** output and confirm it names this task. A commit you did not verify did
   not happen.
5. **Create SUMMARY.md** — Document what was done
6. **Stop and offer ***REMOVED***/pause***REMOVED***** so the next plan starts on a fresh context

---

## 7. Verify Phase Goal

After all waves complete.

**Delegated mode:** invoke ***REMOVED***gsd-verifier***REMOVED*** with ***REMOVED***phase: {N}***REMOVED*** and workspace mode ***REMOVED***share***REMOVED***. It
returns a compact verdict. Skip to "Route by verdict" — the orchestrator does not re-verify.

The verifier's independence is the point: it never saw the implementation, so it cannot
inherit the executors' assumptions about their own work.

**Inline mode:**

1. **Read phase goal** from ROADMAP.md
2. **Check must-haves** against actual codebase (not SUMMARY claims)
3. **Run verification commands** specified in phase

**Create VERIFICATION.md:**
***REMOVED******REMOVED******REMOVED***markdown
## Phase {N} Verification

### Must-Haves
- [x] Must-have 1 — VERIFIED (evidence: ...)
- [ ] Must-have 2 — FAILED (reason: ...)

### Verdict: PASS / FAIL
***REMOVED******REMOVED******REMOVED***

**Route by verdict:**
- ***REMOVED***PASS***REMOVED*** → Continue to step 8
- ***REMOVED***FAIL***REMOVED*** → Create gap closure plans, offer ***REMOVED***/execute {N} --gaps-only***REMOVED***

---

## 8. Update Roadmap and State

**Update ROADMAP.md:**
***REMOVED******REMOVED******REMOVED***markdown
### Phase {N}: {Name}
**Status**: ✅ Complete
***REMOVED******REMOVED******REMOVED***

**Update STATE.md:**
***REMOVED******REMOVED******REMOVED***markdown
## Current Position
- **Phase**: {N} (completed)
- **Task**: All tasks complete
- **Status**: Verified

## Last Session Summary
Phase {N} executed successfully. {X} plans, {Y} tasks completed.

## Next Steps
1. Proceed to Phase {N***REMOVED***1}
***REMOVED******REMOVED******REMOVED***

**Update REQUIREMENTS.md** (if exists):
- Cross-reference completed tasks with requirement IDs
- Mark requirements satisfied by this phase as ***REMOVED***In Progress***REMOVED*** or ***REMOVED***Complete***REMOVED***
- Update the traceability matrix with plan references

---

## 9. Commit Phase Completion

***REMOVED******REMOVED******REMOVED***bash
git add .gsd/ROADMAP.md .gsd/STATE.md .gsd/REQUIREMENTS.md
git commit -m "docs(phase-{N}): complete {phase-name}"
***REMOVED******REMOVED******REMOVED***

---

## 10. Offer Next Steps

</process>

<offer_next>
Output based on status:

**Route A: Phase complete, more phases remain**

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► PHASE {N} COMPLETE ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{X} plans executed
Goal verified ✓

───────────────────────────────────────────────────────

▶ Next Up
Phase {N***REMOVED***1}: {Name}

/plan {N***REMOVED***1}  — create execution plans
/execute {N***REMOVED***1} — execute directly (if plans exist)

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

**Route B: All phases complete**

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► MILESTONE COMPLETE 🎉
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

All phases completed and verified.

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

**Route C: Gaps found**

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► PHASE {N} GAPS FOUND ⚠
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{X}/{Y} must-haves verified
Gap closure plans created.

/execute {N} --gaps-only — execute fix plans

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***
</offer_next>

<context_hygiene>
**After 3 failed debugging attempts:**
1. Stop current approach
2. Document to ***REMOVED***.gsd/STATE.md***REMOVED*** what was tried
3. Recommend ***REMOVED***/pause***REMOVED*** for fresh session
</context_hygiene>

<related>
## Related

### Workflows
| Command | Relationship |
|---------|--------------|
| ***REMOVED***/plan***REMOVED*** | Creates PLAN.md files that /execute runs |
| ***REMOVED***/verify***REMOVED*** | Validates work after /execute completes |
| ***REMOVED***/debug***REMOVED*** | Use when tasks fail verification |
| ***REMOVED***/pause***REMOVED*** | Use after 3 debugging failures |

### Skills
| Skill | Purpose |
|-------|---------|
| ***REMOVED***executor***REMOVED*** | Detailed execution protocol |
| ***REMOVED***context-health-monitor***REMOVED*** | 3-strike rule enforcement |
| ***REMOVED***empirical-validation***REMOVED*** | Verification requirements |
</related>
