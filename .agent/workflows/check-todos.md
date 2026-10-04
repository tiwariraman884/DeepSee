---
description: List all pending todo items
argument-hint: "[--all] [--priority high|medium|low]"
---

# /check-todos Workflow

<objective>
Display pending todo items, optionally filtered by priority or status.
</objective>

<context>
**Flags:**
- ***REMOVED***--all***REMOVED*** — Show completed items too
- ***REMOVED***--priority high|medium|low***REMOVED*** — Filter by priority

**Input:**
- ***REMOVED***.gsd/TODO.md***REMOVED*** — Todo items
</context>

<process>

## 1. Load TODO.md

***REMOVED******REMOVED******REMOVED***powershell
if (-not (Test-Path ".gsd/TODO.md")) {
    Write-Output "No todos found. Use /add-todo to create one."
    exit
}

Get-Content ".gsd/TODO.md"
***REMOVED******REMOVED******REMOVED***

---

## 2. Parse and Filter

Count items by status:
- ***REMOVED***- [ ]***REMOVED*** = pending
- ***REMOVED***- [x]***REMOVED*** = complete

Filter by priority if flag provided.

---

## 3. Display

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► TODOS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

PENDING ({N} items)
───────────────────
🔴 {high priority item}
🟡 {medium priority item}
🟢 {low priority item}

{If --all flag:}
COMPLETED ({M} items)
─────────────────────
✅ {completed item}

───────────────────────────────────────────────────────

/add-todo <item> — add new item

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

</process>

<priority_indicators>
| Priority | Indicator |
|----------|-----------|
| high | 🔴 |
| medium | 🟡 |
| low | 🟢 |
| done | ✅ |
</priority_indicators>
