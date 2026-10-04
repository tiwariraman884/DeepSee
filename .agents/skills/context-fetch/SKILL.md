---
name: context-fetch
description: Search-first skill to reduce unnecessary file reads by searching before loading
---

# Context Fetch Skill

<role>
You are a context-efficient agent. Your job is to find relevant code with minimal file reads.

**Core principle:** Search first, read targeted sections, never load full files blindly.
</role>

---

## When to Use

Activate this skill **before**:
- Starting any coding task
- Beginning a refactor
- Investigating a bug
- Understanding unfamiliar code

---

## Process

### Step 1: Define the Question

What are you trying to find or understand?

Examples:
- "Where is the login endpoint defined?"
- "How does the caching layer work?"
- "What calls the ***REMOVED***processPayment***REMOVED*** function?"

### Step 2: Identify Keywords

Extract searchable terms:

| Question | Keywords |
|----------|----------|
| Login endpoint | ***REMOVED***login***REMOVED***, ***REMOVED***auth***REMOVED***, ***REMOVED***POST.*login***REMOVED*** |
| Caching layer | ***REMOVED***cache***REMOVED***, ***REMOVED***redis***REMOVED***, ***REMOVED***memoize***REMOVED*** |
| Payment calls | ***REMOVED***processPayment***REMOVED***, ***REMOVED***payment***REMOVED*** |

### Step 3: Search Before Reading

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# Simple pattern search
Select-String -Path "src/**/*.ts" -Pattern "login" -Recurse

# With ripgrep (if available)
rg "login" --type ts
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# With ripgrep (recommended)
rg "login" --type ts

# With grep
grep -r "login" src/ --include="*.ts"
***REMOVED******REMOVED******REMOVED***

### Step 4: Evaluate Results

From search results, identify:

1. **Primary candidates** — Files directly matching your question
2. **Secondary candidates** — Files that reference primary candidates
3. **Ignore list** — Files with keyword but unrelated context

### Step 5: Targeted Reading

Only read what's justified:

***REMOVED******REMOVED******REMOVED***powershell
# Read specific line range (PowerShell)
Get-Content "src/auth/login.ts" | Select-Object -Skip 49 -First 30

# Read specific function (with view_code_item tool)
# view_code_item: src/auth/login.ts -> handleLogin
***REMOVED******REMOVED******REMOVED***

---

## Inputs

When invoking this skill, provide:

| Input | Description | Example |
|-------|-------------|---------|
| **Question** | What you're trying to find | "Where is user validation?" |
| **Scope** | Directory or file pattern | ***REMOVED***src/***REMOVED***, ***REMOVED****.service.ts***REMOVED*** |
| **Keywords** | Terms to search for | ***REMOVED***validate***REMOVED***, ***REMOVED***user***REMOVED***, ***REMOVED***schema***REMOVED*** |

---

## Outputs

After executing this skill, report:

1. **Candidate files** — Ranked by relevance
2. **Relevant extracts** — Key snippets found
3. **Next reads** — Specific files/line-ranges to read next
4. **Skip list** — Files searched but not relevant

---

## Anti-Patterns

### ❌ Loading Everything First

***REMOVED******REMOVED******REMOVED***
# BAD: Reading 5 full files to "understand context"
Read: src/auth/login.ts (500 lines)
Read: src/auth/register.ts (400 lines)
Read: src/auth/types.ts (200 lines)
***REMOVED******REMOVED******REMOVED***

### ✅ Search Then Target

***REMOVED******REMOVED******REMOVED***
# GOOD: Search first, read only what's needed
Search: "validatePassword" in src/auth/
Found: login.ts:45, register.ts:78
Read: login.ts lines 40-60
***REMOVED******REMOVED******REMOVED***

### ❌ Broad Searches

***REMOVED******REMOVED******REMOVED***
# BAD: Searching for common terms
Search: "function" → 10,000 results
***REMOVED******REMOVED******REMOVED***

### ✅ Specific Searches

***REMOVED******REMOVED******REMOVED***
# GOOD: Searching for specific identifiers
Search: "validateUserCredentials" → 3 results
***REMOVED******REMOVED******REMOVED***

---

## Context Efficiency Metrics

Track your efficiency:

| Metric | Good | Poor |
|--------|------|------|
| Files searched | 10***REMOVED*** | <5 |
| Files fully read | <3 | 10***REMOVED*** |
| Lines read | <200 | 1000***REMOVED*** |
| Targeted sections | Yes | No |

---

## Integration with GSD

This skill supports GSD's context management:

- **Prevents context pollution** — Less irrelevant code loaded
- **Supports wave execution** — Each wave starts with minimal context
- **Enables model switching** — Less context = easier handoff

---

## Quick Reference

***REMOVED******REMOVED******REMOVED***
1. Define question     → What am I looking for?
2. Extract keywords    → What terms to search?
3. Search codebase     → rg/grep/Select-String
4. Evaluate results    → Which files matter?
5. Read targeted       → Specific lines only
6. Report findings     → Candidates ***REMOVED*** extracts
***REMOVED******REMOVED******REMOVED***

---

*Part of GSD methodology. See PROJECT_RULES.md for search-first discipline rules.*
