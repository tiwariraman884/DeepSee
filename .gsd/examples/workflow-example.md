# GSD Workflow Example

> A complete walkthrough of using GSD from start to finish.

## Scenario: Building a Simple Todo API

### Step 1: Define the Spec

First, fill out ***REMOVED***.gsd/SPEC.md***REMOVED***:

***REMOVED******REMOVED******REMOVED***markdown
# SPEC.md

> **Status**: ***REMOVED***FINALIZED***REMOVED***

## Vision
A simple RESTful API for managing todo items.

## Goals
1. CRUD operations for todos
2. Persistence to SQLite
3. Input validation

## Success Criteria
- [ ] POST /todos creates a todo
- [ ] GET /todos returns list
- [ ] DELETE /todos/:id removes item
***REMOVED******REMOVED******REMOVED***

---

### Step 2: Map the Codebase (if existing)

***REMOVED******REMOVED******REMOVED***
/map
***REMOVED******REMOVED******REMOVED***

This creates:
- ***REMOVED***.gsd/ARCHITECTURE.md***REMOVED*** — Current structure
- ***REMOVED***.gsd/STACK.md***REMOVED*** — Technologies in use

---

### Step 3: Plan the Phases

***REMOVED******REMOVED******REMOVED***
/plan 1
***REMOVED******REMOVED******REMOVED***

GSD analyzes the SPEC and creates ***REMOVED***.gsd/phases/1/***REMOVED*** with PLAN.md files:

***REMOVED******REMOVED******REMOVED***markdown
# Plan 1.1: Database Setup

## Objective
Create SQLite database with todos table.

## Tasks

<task type="auto">
  <name>Initialize SQLite database</name>
  <files>src/db.ts</files>
  <action>
    Create SQLite connection using better-sqlite3.
    Create todos table with: id, title, completed, created_at.
  </action>
  <verify>node -e "require('./src/db')" exits without error</verify>
  <done>Database file exists, table created</done>
</task>
***REMOVED******REMOVED******REMOVED***

---

### Step 4: Execute the Phase

***REMOVED******REMOVED******REMOVED***
/execute 1
***REMOVED******REMOVED******REMOVED***

GSD:
1. Loads Plan 1.1
2. Executes tasks in order
3. Runs verify commands
4. Creates atomic commits
5. Creates SUMMARY.md
6. Proceeds to Plan 1.2
7. Verifies phase goal

---

### Step 5: Verify the Work

***REMOVED******REMOVED******REMOVED***
/verify 1
***REMOVED******REMOVED******REMOVED***

GSD:
1. Extracts must-haves from phase
2. Runs verification commands
3. Captures evidence
4. Creates VERIFICATION.md
5. Reports pass/fail

---

### Step 6: Continue or Debug

**If verified:**
***REMOVED******REMOVED******REMOVED***
/plan 2      → Plan next phase
/execute 2   → Execute next phase
***REMOVED******REMOVED******REMOVED***

**If issues found:**
***REMOVED******REMOVED******REMOVED***
/execute 1 --gaps-only   → Run fix plans
/debug "API returns 500" → Debug the issue
***REMOVED******REMOVED******REMOVED***

---

## Quick Commands Reference

| Command | When to Use |
|---------|-------------|
| ***REMOVED***/map***REMOVED*** | Analyze existing codebase |
| ***REMOVED***/plan [N]***REMOVED*** | Create plans for phase N |
| ***REMOVED***/execute [N]***REMOVED*** | Run all plans in phase N |
| ***REMOVED***/verify [N]***REMOVED*** | Confirm phase N works |
| ***REMOVED***/debug [issue]***REMOVED*** | Fix a problem |
| ***REMOVED***/progress***REMOVED*** | See current status |
| ***REMOVED***/pause***REMOVED*** | End session, save state |
| ***REMOVED***/resume***REMOVED*** | Start new session |
| ***REMOVED***/add-todo***REMOVED*** | Capture quick idea |
| ***REMOVED***/check-todos***REMOVED*** | See pending items |

---

*This example demonstrates the GSD methodology flow.*
