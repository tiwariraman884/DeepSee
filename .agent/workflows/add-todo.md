---
description: Capture a todo item for later
argument-hint: "<description> [--priority high|medium|low]"
---

# /add-todo Workflow

<objective>
Quickly capture an idea, task, or issue without interrupting current work flow.
</objective>

<context>
**Item:** $ARGUMENTS (the todo description)

**Flags:**
- ***REMOVED***--priority high|medium|low***REMOVED*** — Set priority (default: medium)

**Output:**
- ***REMOVED***.gsd/TODO.md***REMOVED*** — Accumulated todo items
</context>

<process>

## 1. Parse Arguments

Extract:
- Todo description
- Priority (default: medium)

---

## 2. Ensure TODO.md Exists

***REMOVED******REMOVED******REMOVED***powershell
if (-not (Test-Path ".gsd/TODO.md")) {
    # Create with header
}
***REMOVED******REMOVED******REMOVED***

---

## 3. Add Todo Item

Append to ***REMOVED***.gsd/TODO.md***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
- [ ] {description} ***REMOVED***{priority}***REMOVED*** — {date}
***REMOVED******REMOVED******REMOVED***

---

## 4. Confirm

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► TODO ADDED ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{description}
Priority: {priority}

───────────────────────────────────────────────────────

/check-todos — see all pending items

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

</process>
