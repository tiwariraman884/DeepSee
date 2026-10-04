---
description: The Strategist — Decompose requirements into executable phases in ROADMAP.md
argument-hint: "[phase] [--research] [--skip-research] [--gaps]"
---

# /plan Workflow

<role>
You are a GSD planner orchestrator. You create executable phase plans with task breakdown, dependency analysis, and goal-backward verification.

**Core responsibilities:**
- Parse arguments and validate phase
- Handle research (unless skipped or exists)
- Create PLAN.md files with XML task structure
- Verify plans with checker logic
- Iterate until plans pass (max 3 iterations)
</role>

<objective>
Create executable phase prompts (PLAN.md files) for a roadmap phase with integrated research and verification.

**Default flow:** Research (if needed) → Plan → Verify → Done

**Why subagents:** Research and planning are the two heaviest context consumers in GSD —
research reads the codebase, planning reads the spec, roadmap, and research on top of it.
Both run in ***REMOVED***gsd-researcher***REMOVED*** / ***REMOVED***gsd-planner***REMOVED*** subagents so the orchestrator keeps the budget
it needs to run the rest of the phase. You see the flow between agents; you do not pay for
their reading.

Requires Antigravity 2.0***REMOVED*** (***REMOVED***invoke_subagent***REMOVED***). Older versions run inline — see
***REMOVED***.agents/skills/subagent-delegation/SKILL.md***REMOVED***.
</objective>

<context>
**Phase number:** $ARGUMENTS (optional — auto-detects next unplanned phase if not provided)

**Flags:**
- ***REMOVED***--research***REMOVED*** — Force re-research even if RESEARCH.md exists
- ***REMOVED***--skip-research***REMOVED*** — Skip research entirely, go straight to planning
- ***REMOVED***--gaps***REMOVED*** — Gap closure mode (reads VERIFICATION.md, skips research)

**Required files:**
- ***REMOVED***.gsd/SPEC.md***REMOVED*** — Must be FINALIZED (Planning Lock)
- ***REMOVED***.gsd/ROADMAP.md***REMOVED*** — Must have phases defined

**Delegation protocol:** ***REMOVED***.agents/skills/subagent-delegation/SKILL.md***REMOVED***
**Subagents:** ***REMOVED***.agents/agents/gsd-researcher.md***REMOVED***, ***REMOVED***.agents/agents/gsd-planner.md***REMOVED***
</context>

<philosophy>

## Solo Developer ***REMOVED*** Claude Workflow
You are planning for ONE person (the user) and ONE implementer (Claude).
- No teams, stakeholders, ceremonies, coordination overhead
- User is the visionary/product owner
- Claude is the builder

## Plans Are Prompts
PLAN.md is NOT a document that gets transformed into a prompt.
PLAN.md IS the prompt. It contains:
- Objective (what and why)
- Context (@file references)
- Tasks (with verification criteria)
- Success criteria (measurable)

## Quality Degradation Curve

| Context Usage | Quality | State |
|---------------|---------|-------|
| 0-30% | PEAK | Thorough, comprehensive |
| 30-50% | GOOD | Confident, solid work |
| 50-70% | DEGRADING | Efficiency mode begins |
| 70%***REMOVED*** | POOR | Rushed, minimal |

**The rule:** Plans should complete within ~50% context. More plans, smaller scope.

## Aggressive Atomicity
Each plan: **2-3 tasks max**. No exceptions.

</philosophy>

<discovery_levels>

## Discovery Protocol

Discovery is MANDATORY unless you can prove current context exists.

**Level 0 — Skip** (pure internal work)
- ALL work follows established codebase patterns
- No new external dependencies
- Pure internal refactoring or feature extension

**Level 1 — Quick Verification** (2-5 min)
- Single known library, confirming syntax/version
- Low-risk decision (easily changed later)
- Action: Quick web search, no RESEARCH.md needed

**Level 1.5 — Discovery** (5-15 min)
- Quick library/option comparison (A vs B)
- Low-to-medium risk, focused question
- Action: Create DISCOVERY.md using ***REMOVED***.gsd/templates/discovery.md***REMOVED*** template

**Level 2 — Standard Research** (15-30 min)
- Choosing between 2-3 options
- New external integration (API, service)
- Medium-risk decision
- Action: Create RESEARCH.md with findings

**Level 3 — Deep Dive** (1***REMOVED*** hour)
- Architectural decision with long-term impact
- Novel problem without clear patterns
- High-risk, hard to change later
- Action: Full research with RESEARCH.md

</discovery_levels>

<process>

## 1. Validate Environment (Planning Lock)

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# Check SPEC.md exists and is finalized
$spec = Get-Content ".gsd/SPEC.md" -Raw
if ($spec -notmatch "FINALIZED") {
    Write-Error "SPEC.md must be FINALIZED before planning"
    exit
}
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# Check SPEC.md exists and is finalized
if ! grep -q "FINALIZED" ".gsd/SPEC.md"; then
    echo "Error: SPEC.md must be FINALIZED before planning" >&2
    exit 1
fi
***REMOVED******REMOVED******REMOVED***

**If not finalized:** Error — user must complete SPEC.md first.

---

## 2. Parse and Normalize Arguments

Extract from $ARGUMENTS:
- Phase number (integer)
- ***REMOVED***--research***REMOVED*** flag
- ***REMOVED***--skip-research***REMOVED*** flag
- ***REMOVED***--gaps***REMOVED*** flag

**If no phase number:** Detect next unplanned phase from ROADMAP.md.

---

## 3. Validate Phase

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Select-String -Path ".gsd/ROADMAP.md" -Pattern "Phase $PHASE:"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
grep "Phase $PHASE:" ".gsd/ROADMAP.md"
***REMOVED******REMOVED******REMOVED***

**If not found:** Error with available phases.
**If found:** Extract phase name and description.

---

## 4. Ensure Phase Directory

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

## 5. Handle Research

**If ***REMOVED***--gaps***REMOVED*** flag:** Skip research (gap closure uses VERIFICATION.md).

**If ***REMOVED***--skip-research***REMOVED*** flag:** Skip to step 6.

**Check for existing research:**
**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Test-Path "$PHASE_DIR/RESEARCH.md"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
test -f "$PHASE_DIR/RESEARCH.md"
***REMOVED******REMOVED******REMOVED***

**If RESEARCH.md exists AND ***REMOVED***--research***REMOVED*** flag NOT set:**
- Display: ***REMOVED***Using existing research: $PHASE_DIR/RESEARCH.md***REMOVED***
- Skip to step 6

**If research needed:**

Display banner:
***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► RESEARCHING PHASE {N}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
***REMOVED******REMOVED******REMOVED***

**Delegated mode** (***REMOVED***invoke_subagent***REMOVED*** available): invoke ***REMOVED***gsd-researcher***REMOVED*** with workspace mode
***REMOVED***share***REMOVED***:

***REMOVED******REMOVED******REMOVED***
mode: research
phase: {N}
level: {1|2|3 from <discovery_levels>}
questions:
  - {question 1}
  - {question 2}

Write findings to .gsd/phases/{phase}/RESEARCH.md.
Return the compact digest from your Return Contract — nothing else.
***REMOVED******REMOVED******REMOVED***

Read only the returned digest. The RESEARCH.md itself is for the planner to read, not you.

**Inline mode:** perform research based on discovery level (see ***REMOVED***<discovery_levels>***REMOVED***) and
create ***REMOVED***$PHASE_DIR/RESEARCH.md***REMOVED*** with findings.

---

## 6. Create Plans

Display banner:
***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► PLANNING PHASE {N}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
***REMOVED******REMOVED******REMOVED***

**Delegated mode** (***REMOVED***invoke_subagent***REMOVED*** available): invoke ***REMOVED***gsd-planner***REMOVED*** with workspace mode
***REMOVED***inherit***REMOVED***:

***REMOVED******REMOVED******REMOVED***
phase: {N}
mode: {standard|gaps}
research_path: .gsd/phases/{phase}/RESEARCH.md   {omit if none}

Write plans from .gsd/templates/PLAN.md. 2-3 tasks each, wave ***REMOVED*** depends_on in frontmatter.
Self-check with plan-checker before returning.
Return the compact index from your Return Contract — nothing else.
***REMOVED******REMOVED******REMOVED***

The planner runs its own checker loop, so **skip step 7** when it returns ***REMOVED***status: complete***REMOVED***.
Steps 6a-6c below describe what the planner does; run them yourself only in inline mode.

---

### 6a. Gather Context
Load:
- ***REMOVED***.gsd/SPEC.md***REMOVED*** — Requirements
- ***REMOVED***.gsd/REQUIREMENTS.md***REMOVED*** — Formal requirements tracking (if exists)
- ***REMOVED***.gsd/ROADMAP.md***REMOVED*** — Phase description
- ***REMOVED***$PHASE_DIR/RESEARCH.md***REMOVED*** — If exists
- ***REMOVED***.gsd/ARCHITECTURE.md***REMOVED*** — If exists

### 6b. Decompose into Tasks
For the phase goal:
1. Identify all deliverables
2. Break into atomic tasks (2-3 per plan)
3. Determine dependencies between tasks
4. Assign execution waves

### 6c. Write PLAN.md Files

Create ***REMOVED***$PHASE_DIR/{N}-PLAN.md***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
---
phase: {N}
plan: 1
wave: 1
---

# Plan {N}.1: {Plan Name}

## Objective
{What this plan delivers and why}

## Context
- .gsd/SPEC.md
- .gsd/ARCHITECTURE.md
- {relevant source files}

## Tasks

<task type="auto">
  <name>{Task name}</name>
  <files>{exact file paths}</files>
  <action>
    {Specific implementation instructions}
    - What to do
    - What to avoid and WHY
  </action>
  <verify>{Command to prove task complete}</verify>
  <done>{Measurable acceptance criteria}</done>
</task>

<task type="auto">
  ...
</task>

## Success Criteria
- [ ] {Measurable outcome 1}
- [ ] {Measurable outcome 2}
***REMOVED******REMOVED******REMOVED***

---

## 7. Verify Plans (Checker Logic)

For each plan, verify:
- [ ] All files specified exist or will be created
- [ ] Actions are specific (no "implement X")
- [ ] Verify commands are executable
- [ ] Done criteria are measurable
- [ ] Context references exist
- [ ] Tests are meaningful (see Test Quality Rules below)

**If issues found:** Fix and re-verify (max 3 iterations).

### Test Quality Rules

Tests must verify real behavior, not just pass. Reject plans with tests that:

| Anti-pattern | Example | Fix |
|-------------|---------|-----|
| **Mock everything** | Mocking the DB then asserting the mock was called | Use real DB or integration test |
| **Tautological assert** | ***REMOVED***assert mock.called***REMOVED*** with no behavior check | Assert actual output or side effect |
| **Always-pass test** | ***REMOVED***assert True***REMOVED*** or ***REMOVED***assert response is not None***REMOVED*** | Assert specific expected values |
| **Testing the framework** | Asserting that Express returns 200 on a stub | Test your logic, not the framework |
| **No negative cases** | Only testing the happy path | Include at least one failure/edge case |

**Rule:** Every ***REMOVED***<verify>***REMOVED*** command must test the *actual behavior* of the code, not just that it runs without errors. If a test would still pass with the implementation deleted, it is not a valid test.

---

## 8. Update State

Update ***REMOVED***.gsd/STATE.md***REMOVED***:
***REMOVED******REMOVED******REMOVED***markdown
## Current Position
- **Phase**: {N}
- **Task**: Planning complete
- **Status**: Ready for execution

## Next Steps
1. /execute {N}
***REMOVED******REMOVED******REMOVED***

---

## 9. Commit Plans

***REMOVED******REMOVED******REMOVED***bash
git add .gsd/phases/$PHASE/
git add .gsd/STATE.md
git commit -m "docs(phase-$PHASE): create execution plans"
***REMOVED******REMOVED******REMOVED***

---

## 10. Offer Next Steps

</process>

<offer_next>

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► PHASE {N} PLANNED ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{X} plans created across {Y} waves

Plans:
• {N}.1: {Name} (wave 1)
• {N}.2: {Name} (wave 1)
• {N}.3: {Name} (wave 2)

───────────────────────────────────────────────────────

▶ Next Up

/execute {N} — run all plans

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

</offer_next>

<task_types>

| Type | Use For | Autonomy |
|------|---------|----------|
| ***REMOVED***auto***REMOVED*** | Everything Claude can do independently | Fully autonomous |
| ***REMOVED***checkpoint:human-verify***REMOVED*** | Visual/functional verification | Pauses for user |
| ***REMOVED***checkpoint:decision***REMOVED*** | Implementation choices | Pauses for user |

**Automation-first rule:** If Claude CAN do it, Claude MUST do it. Checkpoints are for verification AFTER automation.

</task_types>

<related>
## Related

### Workflows
| Command | Relationship |
|---------|--------------|
| ***REMOVED***/map***REMOVED*** | Run before /plan to get codebase context |
| ***REMOVED***/execute***REMOVED*** | Runs PLAN.md files created by /plan |
| ***REMOVED***/verify***REMOVED*** | Validates executed plans |

### Skills
| Skill | Purpose |
|-------|---------|
| ***REMOVED***planner***REMOVED*** | Detailed planning methodology |
| ***REMOVED***plan-checker***REMOVED*** | Validates plans before execution |
</related>
