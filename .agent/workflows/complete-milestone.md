---
description: Mark current milestone as complete and archive
---

# /complete-milestone Workflow

<objective>
Finalize the current milestone, archive documentation, and prepare for next milestone.
</objective>

<process>

## 1. Verify All Phases Complete

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# Check ROADMAP.md for incomplete phases
Select-String -Path ".gsd/ROADMAP.md" -Pattern "Status.*Not Started|Status.*In Progress"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# Check ROADMAP.md for incomplete phases
grep -E "Status.*Not Started|Status.*In Progress" ".gsd/ROADMAP.md"
***REMOVED******REMOVED******REMOVED***

**If incomplete phases found:**
***REMOVED******REMOVED******REMOVED***
⚠️ Cannot complete milestone — {N} phases incomplete

Run /progress to see status.
***REMOVED******REMOVED******REMOVED***

---

## 2. Run Final Verification

Verify all must-haves from ROADMAP.md:
- Run verification commands
- Capture evidence
- Create VERIFICATION.md if not exists

---

## 3. Generate Milestone Summary

Create ***REMOVED***.gsd/milestones/{name}-SUMMARY.md***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
# Milestone: {name}

## Completed: {date}

## Deliverables
- ✅ {must-have 1}
- ✅ {must-have 2}

## Phases Completed
1. Phase 1: {name} — {date}
2. Phase 2: {name} — {date}
...

## Metrics
- Total commits: {N}
- Files changed: {M}
- Duration: {days}

## Lessons Learned
{Auto-extract from DECISIONS.md and JOURNAL.md}
***REMOVED******REMOVED******REMOVED***

---

## 4. Archive Current State

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# Create milestone archive
New-Item -ItemType Directory -Force ".gsd/milestones/{name}"

# Move phase-specific files
Move-Item ".gsd/phases/*" ".gsd/milestones/{name}/"

# Archive decisions and journal (prevent monolithic growth across milestones)
if (Test-Path ".gsd/DECISIONS.md") {
    Copy-Item ".gsd/DECISIONS.md" ".gsd/milestones/{name}/DECISIONS.md"
}
if (Test-Path ".gsd/JOURNAL.md") {
    Copy-Item ".gsd/JOURNAL.md" ".gsd/milestones/{name}/JOURNAL.md"
}
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# Create milestone archive
mkdir -p ".gsd/milestones/{name}"

# Move phase-specific files
mv .gsd/phases/* ".gsd/milestones/{name}/"

# Archive decisions and journal (prevent monolithic growth across milestones)
[ -f ".gsd/DECISIONS.md" ] && cp ".gsd/DECISIONS.md" ".gsd/milestones/{name}/DECISIONS.md"
[ -f ".gsd/JOURNAL.md" ] && cp ".gsd/JOURNAL.md" ".gsd/milestones/{name}/JOURNAL.md"
***REMOVED******REMOVED******REMOVED***

---

## 5. Reset for Next Milestone

Clear ROADMAP.md phases section (keep header).
Update STATE.md to show milestone complete.

**Reset DECISIONS.md** — replace contents with a fresh header referencing the archive:

***REMOVED******REMOVED******REMOVED***markdown
# Decisions

> Previous milestone decisions archived in ***REMOVED***.gsd/milestones/{name}/DECISIONS.md***REMOVED***

---
***REMOVED******REMOVED******REMOVED***

**Reset JOURNAL.md** — replace contents with a fresh header:

***REMOVED******REMOVED******REMOVED***markdown
# Journal

> Previous milestone journal archived in ***REMOVED***.gsd/milestones/{name}/JOURNAL.md***REMOVED***

---
***REMOVED******REMOVED******REMOVED***

---

## 5c. Refresh Architecture

Update ***REMOVED***.gsd/ARCHITECTURE.md***REMOVED*** to reflect the current state of the codebase after the milestone:

1. **Scan the project** — identify new components, removed modules, changed dependencies
2. **Update the architecture diagram** — reflect structural changes from this milestone
3. **Update STACK.md** — refresh technology and dependency information
4. **Keep it lean** — remove details about components that no longer exist; summarize, don't accumulate

> This prevents ARCHITECTURE.md from becoming stale or bloated across milestones (addresses the issue where architecture only updates via ***REMOVED***/map***REMOVED***).

---

## 5d. Update Requirements

If ***REMOVED***.gsd/REQUIREMENTS.md***REMOVED*** exists, mark completed requirements:

1. Read each requirement's status
2. Cross-reference with milestone deliverables and verification results
3. Mark satisfied requirements as ***REMOVED***Complete***REMOVED***
4. Mark deferred items as ***REMOVED***Deferred***REMOVED*** with reason
5. Archive the requirements snapshot into ***REMOVED***.gsd/milestones/{name}/REQUIREMENTS.md***REMOVED***

---

## 6. Commit and Tag

***REMOVED******REMOVED******REMOVED***bash
git add -A
git commit -m "docs: complete milestone {name}"
git tag -a "{name}" -m "Milestone {name} complete"
***REMOVED******REMOVED******REMOVED***

---

## 7. Celebrate

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► MILESTONE COMPLETE 🎉
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{name}

Phases: {N} completed
Tag: {name}

───────────────────────────────────────────────────────

▶ NEXT

/new-milestone — Start next milestone
/audit-milestone {name} — Review this milestone

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

</process>
