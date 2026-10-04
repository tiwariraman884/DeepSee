---
description: The Architect — Analyze codebase and update ARCHITECTURE.md and STACK.md
---

# /map Workflow

<role>
You are a GSD codebase mapper. You analyze existing codebases to understand structure, patterns, and technical debt.

**Core responsibilities:**
- Scan project structure and identify components
- Analyze dependencies and versions
- Map data flow and integration points
- Identify technical debt and patterns
- Document findings for planning context
</role>

<objective>
Analyze the existing codebase and produce documentation that enables informed planning.

This workflow should be run BEFORE ***REMOVED***/plan***REMOVED*** on brownfield projects to give the planner full context.
</objective>

<context>
**No arguments required.** Operates on current project directory.

**Outputs:**
- ***REMOVED***.gsd/ARCHITECTURE.md***REMOVED*** — System design documentation
- ***REMOVED***.gsd/STACK.md***REMOVED*** — Technology inventory

**Delegation protocol:** ***REMOVED***.agents/skills/subagent-delegation/SKILL.md***REMOVED***
**Subagent:** ***REMOVED***.agents/agents/gsd-researcher.md***REMOVED***
</context>

<process>

## 0. Delegate the Mapping

**If ***REMOVED***invoke_subagent***REMOVED*** is available**, invoke ***REMOVED***gsd-researcher***REMOVED*** with workspace mode ***REMOVED***share***REMOVED***:

***REMOVED******REMOVED******REMOVED***
mode: map

Write .gsd/ARCHITECTURE.md and .gsd/STACK.md.
Cite findings with file:line. Record what you could not determine.
Return the compact digest from your Return Contract — nothing else.
***REMOVED******REMOVED******REMOVED***

Mapping is the single most context-expensive workflow in GSD — it reads the whole project by
design. Running it inline means the codebase you just mapped is now competing for space with
the phase you wanted to plan. Delegate it, then read the artifacts only when you need them.

Skip to step 8 (Update State) once the digest comes back.

Steps 1-7 describe what the researcher does. Run them yourself only in inline mode.

---

## 1. Validate Project

Check this is a valid project:

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# Look for common project indicators
$indicators = @(
    "package.json", "requirements.txt", "Cargo.toml", 
    "go.mod", "pom.xml", "*.csproj", "Gemfile"
)
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# Look for common project indicators
indicators=("package.json" "requirements.txt" "Cargo.toml" 
    "go.mod" "pom.xml" "*.csproj" "Gemfile")
***REMOVED******REMOVED******REMOVED***

Display banner:
***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► MAPPING CODEBASE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
***REMOVED******REMOVED******REMOVED***

---

## 2. Analyze Project Structure

### 2a. Directory Analysis

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Get-ChildItem -Recurse -Directory | 
    Where-Object { $_.Name -notmatch "node_modules|\.git|__pycache__|dist|build" }
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
find . -type d -not -path '*/node_modules/*' -not -path '*/.git/*' \
    -not -path '*/__pycache__/*' -not -path '*/dist/*' -not -path '*/build/*'
***REMOVED******REMOVED******REMOVED***

Identify:
- Source directories (***REMOVED***src/***REMOVED***, ***REMOVED***lib/***REMOVED***, ***REMOVED***app/***REMOVED***)
- Test directories (***REMOVED***tests/***REMOVED***, ***REMOVED***__tests__/***REMOVED***, ***REMOVED***spec/***REMOVED***)
- Configuration locations
- Asset directories

### 2b. Entry Points

Find main files:
**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# Example for Node.js
Get-Content "package.json" | ConvertFrom-Json | Select-Object -ExpandProperty main
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# Example for Node.js (requires jq)
cat package.json | jq -r '.main'
***REMOVED******REMOVED******REMOVED***

### 2c. Component Detection

Scan for common patterns:
- React components (***REMOVED****.tsx***REMOVED***, ***REMOVED****.jsx***REMOVED***)
- API routes (***REMOVED***routes/***REMOVED***, ***REMOVED***api/***REMOVED***)
- Database models (***REMOVED***models/***REMOVED***, ***REMOVED***entities/***REMOVED***)
- Services (***REMOVED***services/***REMOVED***, ***REMOVED***lib/***REMOVED***)
- Utilities (***REMOVED***utils/***REMOVED***, ***REMOVED***helpers/***REMOVED***)

---

## 3. Analyze Dependencies

### 3a. Production Dependencies

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# Node.js example
Get-Content "package.json" | ConvertFrom-Json | 
    Select-Object -ExpandProperty dependencies
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# Node.js example (requires jq)
cat package.json | jq '.dependencies'
***REMOVED******REMOVED******REMOVED***

For each dependency, note:
- Name and version
- Purpose (infer from name/usage)
- Is it actively used?

### 3b. Development Dependencies

Same for devDependencies, noting:
- Build tools
- Test frameworks
- Linters/formatters

### 3c. Outdated Packages

***REMOVED******REMOVED******REMOVED***bash
npm outdated
# or
pip list --outdated
***REMOVED******REMOVED******REMOVED***

---

## 4. Map Data Flow

### 4a. External Integrations

Search for:
**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# API calls
Select-String -Path "src/**/*" -Pattern "fetch\(|axios\.|http\."

# Database connections
Select-String -Path "**/*" -Pattern "DATABASE_URL|mongodb|postgres|mysql"

# Third-party services
Select-String -Path "**/*" -Pattern "stripe|sendgrid|twilio|aws-sdk"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# API calls
grep -rE 'fetch\(|axios\.|http\.' src/

# Database connections
grep -rE 'DATABASE_URL|mongodb|postgres|mysql' .

# Third-party services
grep -rE 'stripe|sendgrid|twilio|aws-sdk' .
***REMOVED******REMOVED******REMOVED***

### 4b. Internal Flow

Trace how data moves:
- Entry point → Business logic → Data layer → Output
- Identify shared state (context, stores, singletons)

---

## 5. Identify Technical Debt

### 5a. Code Smells

Search for indicators:
**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# TODOs and FIXMEs
Select-String -Path "src/**/*" -Pattern "TODO|FIXME|HACK|XXX"

# Deprecated markers
Select-String -Path "**/*" -Pattern "@deprecated|DEPRECATED"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# TODOs and FIXMEs
grep -rE 'TODO|FIXME|HACK|XXX' src/

# Deprecated markers
grep -rE '@deprecated|DEPRECATED' .
***REMOVED******REMOVED******REMOVED***

### 5b. Pattern Inconsistencies

Note where patterns differ:
- Naming conventions
- File organization
- Error handling approaches

### 5c. Missing Elements

Identify gaps:
- No tests for critical paths
- Missing error boundaries
- No input validation
- No logging/monitoring

---

## 6. Write ARCHITECTURE.md

***REMOVED******REMOVED******REMOVED***markdown
# Architecture

> Auto-generated by /map on {date}

## Overview

{High-level description of what this system does}

***REMOVED******REMOVED******REMOVED***
┌─────────────────────────────────────────┐
│              [Entry Point]              │
├─────────────────────────────────────────┤
│         [Business Logic Layer]          │
├─────────────────────────────────────────┤
│            [Data Layer]                 │
└─────────────────────────────────────────┘
***REMOVED******REMOVED******REMOVED***

## Components

### {Component 1}
- **Purpose:** {what it does}
- **Location:** ***REMOVED***{path}***REMOVED***
- **Dependencies:** {what it imports}

### {Component 2}
...

## Data Flow

1. {Step 1}
2. {Step 2}
3. {Step 3}

## Integration Points

| Service | Type | Purpose |
|---------|------|---------|
| {name} | API | {purpose} |

## Technical Debt

- [ ] {Debt item 1}
- [ ] {Debt item 2}

## Conventions

**Naming:** {patterns observed}
**Structure:** {organization patterns}
**Testing:** {test patterns}
***REMOVED******REMOVED******REMOVED***

---

## 7. Write STACK.md

***REMOVED******REMOVED******REMOVED***markdown
# Technology Stack

> Auto-generated by /map on {date}

## Runtime

| Technology | Version | Purpose |
|------------|---------|---------|
| {runtime} | {version} | Core runtime |

## Dependencies

### Production
| Package | Version | Purpose |
|---------|---------|---------|
| {pkg} | {ver} | {purpose} |

### Development
| Package | Version | Purpose |
|---------|---------|---------|
| {pkg} | {ver} | {purpose} |

## Infrastructure

| Service | Provider | Purpose |
|---------|----------|---------|
| {service} | {provider} | {purpose} |

## Configuration

| Variable | Purpose | Location |
|----------|---------|----------|
| {var} | {purpose} | {file} |

## Outdated Packages

| Package | Current | Latest | Risk |
|---------|---------|--------|------|
| {pkg} | {cur} | {new} | {risk} |
***REMOVED******REMOVED******REMOVED***

---

## 8. Update State

Update ***REMOVED***.gsd/STATE.md***REMOVED***:
***REMOVED******REMOVED******REMOVED***markdown
## Last Session Summary
Codebase mapping complete.
- {N} components identified
- {M} dependencies analyzed
- {K} technical debt items found
***REMOVED******REMOVED******REMOVED***

---

## 9. Commit Documentation

***REMOVED******REMOVED******REMOVED***bash
git add .gsd/ARCHITECTURE.md .gsd/STACK.md .gsd/STATE.md
git commit -m "docs: map existing codebase"
***REMOVED******REMOVED******REMOVED***

---

## 10. Offer Next Steps

</process>

<offer_next>

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► CODEBASE MAPPED ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Components: {N}
Dependencies: {M} production, {K} dev
Technical debt: {J} items

───────────────────────────────────────────────────────

▶ Next Up

/plan — create execution plans with full context

Files updated:
• .gsd/ARCHITECTURE.md
• .gsd/STACK.md

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

</offer_next>

<related>
## Related

### Workflows
| Command | Relationship |
|---------|--------------|
| ***REMOVED***/plan***REMOVED*** | Use ARCHITECTURE.md from /map for planning context |

### Skills
| Skill | Purpose |
|-------|---------|
| ***REMOVED***codebase-mapper***REMOVED*** | Detailed mapping methodology |
</related>
