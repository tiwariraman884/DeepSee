---
description: The Auditor — Validate work against spec with empirical evidence
argument-hint: "<phase-number>"
---

# /verify Workflow

<role>
You are a GSD verifier. You validate implemented work against spec requirements using empirical evidence.

**Core principle:** No "trust me, it works." Every verification produces proof.

**Core responsibilities:**
- Extract testable deliverables from phase
- Walk through each requirement
- Collect empirical evidence (commands, screenshots)
- Create verification report
- Generate fix plans if issues found
</role>

<objective>
Confirm that implemented work meets spec requirements with documented proof.

The verifier checks the CODEBASE, not SUMMARY claims.
</objective>

<context>
**Phase:** $ARGUMENTS (required — phase number to verify)

**Required files:**
- ***REMOVED***.gsd/SPEC.md***REMOVED*** — Original requirements
- ***REMOVED***.gsd/ROADMAP.md***REMOVED*** — Phase definition with must-haves
- ***REMOVED***.gsd/phases/{phase}/*-SUMMARY.md***REMOVED*** — What was implemented

**Delegation protocol:** ***REMOVED***.agents/skills/subagent-delegation/SKILL.md***REMOVED***
**Subagent:** ***REMOVED***.agents/agents/gsd-verifier.md***REMOVED***
</context>

<process>

## 0. Delegate to a Fresh Verifier

**If ***REMOVED***invoke_subagent***REMOVED*** is available**, do not verify in this context. Invoke ***REMOVED***gsd-verifier***REMOVED***
with workspace mode ***REMOVED***share***REMOVED***:

***REMOVED******REMOVED******REMOVED***
phase: {N}

Verify against the codebase, not the SUMMARY claims. Run every command.
Write .gsd/phases/{phase}/VERIFICATION.md.
Return the compact verdict from your Return Contract — nothing else.
***REMOVED******REMOVED******REMOVED***

This is the one workflow where delegation changes the **result**, not just the cost. A
context that watched the code get written already believes it works. Route on the returned
verdict and skip to step 5 (Handle Results).

Steps 1-4 describe what the verifier does. Run them yourself only in inline mode
(Antigravity 1.x), where you should first warn the user that the verification is not
independent.

---

## 1. Load Verification Context

Read:
- Phase definition from ***REMOVED***.gsd/ROADMAP.md***REMOVED***
- Original requirements from ***REMOVED***.gsd/SPEC.md***REMOVED***
- All SUMMARY.md files from ***REMOVED***.gsd/phases/{phase}/***REMOVED***

---

## 2. Extract Must-Haves

From the phase definition, identify **must-haves** — requirements that MUST be true for the phase to be complete.

***REMOVED******REMOVED******REMOVED***markdown
### Must-Haves for Phase {N}
1. {Requirement 1} — How to verify
2. {Requirement 2} — How to verify
3. {Requirement 3} — How to verify
***REMOVED******REMOVED******REMOVED***

---

## 3. Verify Each Must-Have

For each must-have:

### 3a. Determine Verification Method

| Type | Method | Evidence |
|------|--------|----------|
| API/Backend | Run curl or test command | Command output |
| UI | Use browser tool | Screenshot |
| Build | Run build command | Success output |
| Tests | Run test suite | Test results |
| File exists | Check filesystem | File listing |
| Code behavior | Run specific scenario | Output |

### 3b. Execute Verification

Run the verification command/action.

// turbo
***REMOVED******REMOVED******REMOVED***bash
# Example: Run tests
npm test
***REMOVED******REMOVED******REMOVED***

### 3c. Record Evidence

For each must-have, record:
- **Status:** PASS / FAIL
- **Evidence:** Command output, screenshot path, etc.
- **Notes:** Any observations

---

## 4. Create Verification Report

Write ***REMOVED***.gsd/phases/{phase}/VERIFICATION.md***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
---
phase: {N}
verified_at: {timestamp}
verdict: PASS | FAIL | PARTIAL
---

# Phase {N} Verification Report

## Summary
{X}/{Y} must-haves verified

## Must-Haves

### ✅ {Must-have 1}
**Status:** PASS
**Evidence:** 
***REMOVED******REMOVED******REMOVED***
{command output or description}
***REMOVED******REMOVED******REMOVED***

### ❌ {Must-have 2}
**Status:** FAIL
**Reason:** {why it failed}
**Expected:** {what should happen}
**Actual:** {what happened}

## Verdict
{PASS | FAIL | PARTIAL}

## Gap Closure Required
{If FAIL, list what needs to be fixed}
***REMOVED******REMOVED******REMOVED***

---

## 5. Handle Results

### If PASS (all must-haves verified):

Update ***REMOVED***.gsd/STATE.md***REMOVED***:
***REMOVED******REMOVED******REMOVED***markdown
## Current Position
- **Phase**: {N} (verified)
- **Status**: ✅ Complete and verified
***REMOVED******REMOVED******REMOVED***

Output:
***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► PHASE {N} VERIFIED ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{X}/{X} must-haves verified

All requirements satisfied.

───────────────────────────────────────────────────────

▶ Next Up

/execute {N***REMOVED***1} — proceed to next phase

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

### If FAIL (some must-haves failed):

**Create gap closure plans:**

For each failed must-have, create a fix plan in ***REMOVED***.gsd/phases/{phase}/***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
---
phase: {N}
plan: fix-{issue}
wave: 1
gap_closure: true
---

# Fix Plan: {Issue Name}

## Problem
{What failed and why}

## Tasks

<task type="auto">
  <name>Fix {issue}</name>
  <files>{files to modify}</files>
  <action>{specific fix instructions}</action>
  <verify>{how to verify the fix}</verify>
  <done>{acceptance criteria}</done>
</task>
***REMOVED******REMOVED******REMOVED***

Output:
***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► PHASE {N} GAPS FOUND ⚠
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{X}/{Y} must-haves verified
{Z} issues require fixes

Gap closure plans created.

───────────────────────────────────────────────────────

▶ Next Up

/execute {N} --gaps-only — run fix plans

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

---

## 6. Commit Verification

***REMOVED******REMOVED******REMOVED***bash
git add .gsd/phases/{phase}/VERIFICATION.md
git commit -m "docs(phase-{N}): verification report"
***REMOVED******REMOVED******REMOVED***

</process>

<evidence_requirements>

## Forbidden Phrases

Never accept these as verification:
- "This should work"
- "The code looks correct"
- "I've made similar changes before"
- "Based on my understanding"
- "It follows the pattern"

## Required Evidence

| Claim | Required Proof |
|-------|----------------|
| "Tests pass" | Actual test output |
| "API works" | Curl command ***REMOVED*** response |
| "UI renders" | Screenshot |
| "Build succeeds" | Build output |
| "File created" | ***REMOVED***ls***REMOVED*** or ***REMOVED***dir***REMOVED*** output |

</evidence_requirements>

<related>
## Related

### Workflows
| Command | Relationship |
|---------|--------------|
| ***REMOVED***/execute***REMOVED*** | Run before /verify to implement work |
| ***REMOVED***/execute --gaps-only***REMOVED*** | Fix issues found by /verify |
| ***REMOVED***/debug***REMOVED*** | Diagnose verification failures |

### Skills
| Skill | Purpose |
|-------|---------|
| ***REMOVED***verifier***REMOVED*** | Detailed verification methodology |
| ***REMOVED***empirical-validation***REMOVED*** | Evidence requirements |
</related>
