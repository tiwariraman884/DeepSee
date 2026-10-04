# VERIFICATION.md Template

> Copy this template when creating phase verification reports.

***REMOVED******REMOVED******REMOVED***markdown
---
phase: {N}
verified_at: {YYYY-MM-DD HH:MM}
verdict: PASS | FAIL | PARTIAL
pass_count: {X}
total_count: {Y}
---

# Phase {N} Verification Report

## Summary

**{X}/{Y}** must-haves verified
**Verdict:** {PASS | FAIL | PARTIAL}

## Must-Haves

### ✅ 1. {Must-have description}
**Status:** PASS
**Method:** {How this was verified}
**Evidence:**
***REMOVED******REMOVED******REMOVED***
{Actual command output or screenshot reference}
***REMOVED******REMOVED******REMOVED***

### ❌ 2. {Must-have description}
**Status:** FAIL
**Method:** {How this was verified}
**Expected:** {What should happen}
**Actual:** {What actually happened}
**Evidence:**
***REMOVED******REMOVED******REMOVED***
{Actual command output}
***REMOVED******REMOVED******REMOVED***
**Gap:** {What needs to be fixed}

### ⏭️ 3. {Must-have description}
**Status:** SKIPPED
**Reason:** {Why this couldn't be verified}

## Gap Closure Required

{If verdict is FAIL or PARTIAL, list what needs fixing}

1. **{Gap 1}:** {Description of what's wrong and how to fix}
2. **{Gap 2}:** {Description}

## Next Steps

{Based on verdict}

- If PASS: Proceed to next phase
- If FAIL: Run ***REMOVED***/execute {N} --gaps-only***REMOVED*** after fixing
- If PARTIAL: Address gaps then re-verify
***REMOVED******REMOVED******REMOVED***

## Evidence Types

| Verification | Evidence Required |
|--------------|-------------------|
| API endpoint | curl command ***REMOVED*** response |
| UI behavior | Screenshot |
| Test suite | Test output |
| File exists | ***REMOVED***ls***REMOVED*** or ***REMOVED***dir***REMOVED*** output |
| Build passes | Build command output |
