# GSD-STYLE.md

> **Comprehensive reference.** Core rules auto-load from ***REMOVED***.gemini/GEMINI.md***REMOVED***. This document provides deep explanations and examples for when you need the full picture.

This document explains how GSD is written so future AI instances can contribute consistently.

## Core Philosophy

GSD is a **meta-prompting system** where every file is both implementation and specification. Files teach the AI how to build software systematically. The system optimizes for:

- **Solo developer ***REMOVED*** AI workflow** (no enterprise patterns)
- **Context engineering** (manage the context window deliberately)
- **Plans as prompts** (PLAN.md files are executable, not documents to transform)

---

## File Structure Conventions

### Workflows (***REMOVED***.agent/workflows/*.md***REMOVED***)

Slash commands the user invokes. Each workflow:
- Has YAML frontmatter with ***REMOVED***description***REMOVED***
- Contains XML-structured process blocks
- Ends with "Next Steps" routing

### Skills (***REMOVED***.agents/skills/*/SKILL.md***REMOVED***)

Specialized agent behaviors. Each skill:
- Has YAML frontmatter with ***REMOVED***name***REMOVED*** and ***REMOVED***description***REMOVED***
- Contains detailed methodology
- Is referenced by parent workflows

### Templates (***REMOVED***.gsd/templates/*.md***REMOVED***)

Reusable document structures. Copy, don't reference.

### References (***REMOVED***.gsd/examples/*.md***REMOVED***)

Read-only documentation and examples.

---

## XML Tag Conventions

### Semantic Containers Only

Use XML tags for semantic meaning, not formatting:

***REMOVED******REMOVED******REMOVED***markdown
<role>
You are a GSD executor...
</role>

<objective>
Execute all plans in a phase...
</objective>

<process>
## 1. First Step
...
</process>
***REMOVED******REMOVED******REMOVED***

### Task Structure

***REMOVED******REMOVED******REMOVED***xml
<task type="auto" effort="medium">
  <name>Clear descriptive name</name>
  <files>exact/path/to/file.ts</files>
  <action>
    Specific implementation instructions.
    AVOID: common mistake (reason)
    USE: preferred approach (reason)
  </action>
  <verify>executable command that proves completion</verify>
  <done>measurable acceptance criteria</done>
</task>
***REMOVED******REMOVED******REMOVED***

### Effort Attribute (Optional)

The ***REMOVED***effort***REMOVED*** attribute hints at task complexity for model selection:

| Value | Use Case | Model Hint |
|-------|----------|------------|
| ***REMOVED***low***REMOVED*** | Simple edits, formatting | Fast models |
| ***REMOVED***medium***REMOVED*** | Standard implementation (default) | Standard models |
| ***REMOVED***high***REMOVED*** | Complex logic, refactoring | Reasoning models |
| ***REMOVED***max***REMOVED*** | Architecture, security-critical | Deep reasoning |

**Default:** ***REMOVED***medium***REMOVED*** if omitted. No workflow should fail if this attribute is absent.

See [docs/model-selection-playbook.md](docs/model-selection-playbook.md) for model selection guidance.


### Checkpoint Structure

***REMOVED******REMOVED******REMOVED***xml
<task type="checkpoint:human-verify">
  <name>Verify UI renders correctly</name>
  <action>User reviews the rendered component</action>
  <verify>User confirms visual correctness</verify>
</task>
***REMOVED******REMOVED******REMOVED***

---

## Language & Tone

### Imperative Voice
- ✅ "Create the file"
- ❌ "You should create the file"
- ❌ "We will create the file"

### No Filler
- ✅ "Run ***REMOVED***npm test***REMOVED***"
- ❌ "Now let's go ahead and run ***REMOVED***npm test***REMOVED***"

### No Sycophancy
- ✅ "Phase complete."
- ❌ "Great job! Phase complete!"

### Brevity with Substance
Every sentence should convey information. Remove words that don't add meaning.

---

## Context Engineering

### Size Constraints

| Context Usage | Quality |
|---------------|---------|
| 0-30% | PEAK — Thorough, comprehensive |
| 30-50% | GOOD — Confident, solid work |
| 50-70% | DEGRADING — Efficiency mode begins |
| 70%***REMOVED*** | POOR — Rushed, minimal |

**Rule:** Plans should complete within ~50% context.

### Fresh Context Pattern

Work is delegated to subagents (***REMOVED***.agents/agents/***REMOVED***) via ***REMOVED***invoke_subagent***REMOVED***. Each one gets:
- The specific plan being executed, **by path**
- Minimal necessary context from parent files
- NO accumulated orchestrator state — a subagent does not inherit conversation history

In return, it gives back a compact result block, not its working material.

### State Preservation

STATE.md exists because context windows are temporary.
Everything important goes in STATE.md so the next session can continue.

---

## Anti-Patterns to Avoid

### Enterprise Patterns (Banned)

❌ Stakeholder communication
❌ Team coordination
❌ Sprint ceremonies
❌ Multiple approval levels
❌ Separate environments requiring explicit promotion

### Temporal Language (Banned in Implementation Docs)

❌ "First, we'll..."
❌ "Next, we should..."
❌ "Finally, we'll..."

### Generic XML (Banned)

***REMOVED******REMOVED******REMOVED***xml
<!-- DON'T -->
<section>
  <title>Authentication</title>
  <content>...</content>
</section>

<!-- DO -->
<task type="auto">
  <name>Create login endpoint</name>
  ...
</task>
***REMOVED******REMOVED******REMOVED***

### Vague Tasks (Banned)

***REMOVED******REMOVED******REMOVED***xml
<!-- DON'T -->
<action>Implement authentication</action>

<!-- DO -->
<action>
  Create POST /api/auth/login endpoint.
  Accept {email, password} JSON body.
  Query User by email, compare with bcrypt.
  Return JWT in httpOnly cookie on success.
  Return 401 on failure.
</action>
***REMOVED******REMOVED******REMOVED***

---

## Commit Conventions

### Format
***REMOVED******REMOVED******REMOVED***
type(scope): description
***REMOVED******REMOVED******REMOVED***

### Types
| Type | Use For |
|------|---------|
| ***REMOVED***feat***REMOVED*** | New feature |
| ***REMOVED***fix***REMOVED*** | Bug fix |
| ***REMOVED***docs***REMOVED*** | Documentation |
| ***REMOVED***refactor***REMOVED*** | Code restructure |
| ***REMOVED***test***REMOVED*** | Add tests |
| ***REMOVED***chore***REMOVED*** | Maintenance |

### Rules
- One task = one commit
- Scope is phase number for phase work
- No commit before verification passes

---

## UX Patterns

### Banners

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► STATUS MESSAGE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
***REMOVED******REMOVED******REMOVED***

### "Next Up" Format

***REMOVED******REMOVED******REMOVED***
───────────────────────────────────────────────────────

▶ NEXT

/command — description

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

### Decision Gates

When user input needed:
***REMOVED******REMOVED******REMOVED***
⚠️ DECISION REQUIRED

Option A: {description}
Option B: {description}

Which do you prefer?
***REMOVED******REMOVED******REMOVED***

---

## Summary: Core Meta-Patterns

1. **Plans are prompts** — PLAN.md is read and executed directly
2. **Fresh context for execution** — Each plan runs in clean context
3. **STATE.md is memory** — Everything important persists there
4. **Verify before done** — No "trust me, it works"
5. **Aggressive atomicity** — Small tasks, atomic commits
6. **No enterprise theater** — Solo dev ***REMOVED*** AI workflow only
