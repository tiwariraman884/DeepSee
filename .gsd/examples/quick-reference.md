# GSD Quick Reference Card

## Workflow Lifecycle

***REMOVED******REMOVED******REMOVED***
┌─────────┐    ┌─────────┐    ┌──────────┐    ┌─────────┐
│  /map   │ →  │  /plan  │ →  │ /execute │ →  │ /verify │
│         │    │         │    │          │    │         │
│ Analyze │    │ Create  │    │   Run    │    │  Check  │
│codebase │    │ phases  │    │  tasks   │    │  work   │
└─────────┘    └─────────┘    └──────────┘    └─────────┘
                                   ↑              │
                                   └──────────────┘
                                   (if gaps found)
***REMOVED******REMOVED******REMOVED***

## All Commands

| Command | Args | Purpose |
|---------|------|---------|
| ***REMOVED***/map***REMOVED*** | - | Analyze codebase → ARCHITECTURE.md |
| ***REMOVED***/plan***REMOVED*** | ***REMOVED***[phase]***REMOVED*** | Create PLAN.md files for phase |
| ***REMOVED***/execute***REMOVED*** | ***REMOVED***phase [--gaps-only]***REMOVED*** | Run plans with wave execution |
| ***REMOVED***/verify***REMOVED*** | ***REMOVED***phase***REMOVED*** | Validate with empirical proof |
| ***REMOVED***/debug***REMOVED*** | ***REMOVED***description***REMOVED*** | Systematic debugging |
| ***REMOVED***/progress***REMOVED*** | - | Show current position |
| ***REMOVED***/pause***REMOVED*** | - | Save state, end session |
| ***REMOVED***/resume***REMOVED*** | - | Load state, start session |
| ***REMOVED***/add-todo***REMOVED*** | ***REMOVED***item [--priority]***REMOVED*** | Quick capture |
| ***REMOVED***/check-todos***REMOVED*** | ***REMOVED***[--all]***REMOVED*** | List pending items |

## Core Rules

| Rule | Enforcement |
|------|-------------|
| 🔒 Planning Lock | No code until SPEC finalized |
| 💾 State Persistence | Update STATE.md after tasks |
| 🧹 Context Hygiene | 3 failures → fresh session |
| ✅ Empirical Validation | Proof required for "done" |

## Key Files

| File | Purpose | Updated By |
|------|---------|------------|
| SPEC.md | Vision (finalize first!) | User |
| ROADMAP.md | Phase definitions | /plan |
| STATE.md | Session memory | All |
| ARCHITECTURE.md | System design | /map |
| TODO.md | Quick capture | /add-todo |

## XML Task Structure

***REMOVED******REMOVED******REMOVED***xml
<task type="auto">
  <name>Clear name</name>
  <files>exact/path.ts</files>
  <action>Specific instructions</action>
  <verify>Executable command</verify>
  <done>Measurable criteria</done>
</task>
***REMOVED******REMOVED******REMOVED***

## Priority Indicators

| Priority | Icon |
|----------|------|
| High | 🔴 |
| Medium | 🟡 |
| Low | 🟢 |

---

*Print this for quick reference!*
