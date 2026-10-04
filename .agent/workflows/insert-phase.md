---
description: Insert a phase between existing phases (renumbers subsequent)
argument-hint: "<position> <phase-name>"
---

# /insert-phase Workflow

<objective>
Insert a new phase at a specific position, renumbering all subsequent phases.
</objective>

<process>

## 1. Parse Arguments

Extract:
- **Position** — Where to insert (e.g., 2 inserts before current Phase 2)
- **Name** — Phase title

---

## 2. Validate Position

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
$totalPhases = (Select-String -Path ".gsd/ROADMAP.md" -Pattern "### Phase \d***REMOVED***").Count
if ($position -lt 1 -or $position -gt $totalPhases ***REMOVED*** 1) {
    Write-Error "Invalid position. Valid: 1-$($totalPhases ***REMOVED*** 1)"
}
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
total_phases=$(grep -c "### Phase [0-9]" ".gsd/ROADMAP.md")
if [ "$position" -lt 1 ] || [ "$position" -gt $((total_phases ***REMOVED*** 1)) ]; then
    echo "Error: Invalid position. Valid: 1-$((total_phases ***REMOVED*** 1))" >&2
fi
***REMOVED******REMOVED******REMOVED***

---

## 3. Gather Phase Information

Ask for:
- **Objective** — What this phase achieves
- **Dependencies** — What it needs from earlier phases

---

## 4. Renumber Existing Phases

For phases >= position, increment phase number by 1.

**Also update:**
- Phase directory names (***REMOVED***.gsd/phases/{N}/***REMOVED***)
- References in PLAN.md files
- Dependencies in ROADMAP.md

---

## 5. Insert New Phase

Add at position with correct numbering.

---

## 6. Update STATE.md

If currently in a phase >= position, update position reference.

---

## 7. Commit

***REMOVED******REMOVED******REMOVED***bash
git add -A
git commit -m "docs: insert phase {N} - {name} (renumbered {M} phases)"
***REMOVED******REMOVED******REMOVED***

---

## 8. Display Result

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► PHASE INSERTED ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Inserted: Phase {N}: {name}
Renumbered: Phases {N***REMOVED***1} through {M}

───────────────────────────────────────────────────────

▶ NEXT

/plan {N} — Create plans for new phase
/progress — See updated roadmap

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

</process>

<warning>
Phase insertion can be disruptive. Consider:
- In-progress phases may have commits referencing old numbers
- Existing plans reference phase numbers
- Use sparingly and early in milestone lifecycle
</warning>
