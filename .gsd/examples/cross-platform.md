# Cross-Platform Commands Reference

> PowerShell ↔ Bash equivalents for GSD workflows

## Common Operations

| Operation | PowerShell | Bash |
|-----------|------------|------|
| **Test file exists** | ***REMOVED***Test-Path "file.md"***REMOVED*** | ***REMOVED***test -f "file.md"***REMOVED*** |
| **Test directory exists** | ***REMOVED***Test-Path "dir" -PathType Container***REMOVED*** | ***REMOVED***test -d "dir"***REMOVED*** |
| **Create directory** | ***REMOVED***New-Item -ItemType Directory -Path "dir"***REMOVED*** | ***REMOVED***mkdir -p "dir"***REMOVED*** |
| **List files** | ***REMOVED***Get-ChildItem "*.md"***REMOVED*** | ***REMOVED***ls *.md***REMOVED*** |
| **List recursively** | ***REMOVED***Get-ChildItem -Recurse***REMOVED*** | ***REMOVED***find . -type f***REMOVED*** |
| **Read file** | ***REMOVED***Get-Content "file.md"***REMOVED*** | ***REMOVED***cat "file.md"***REMOVED*** |
| **Search in files** | ***REMOVED***Select-String -Path "**/*" -Pattern "TODO"***REMOVED*** | ***REMOVED***grep -r "TODO" .***REMOVED*** |
| **Count lines** | ***REMOVED***(Get-Content file).Count***REMOVED*** | ***REMOVED***wc -l < file***REMOVED*** |
| **Copy files** | ***REMOVED***Copy-Item -Recurse src dest***REMOVED*** | ***REMOVED***cp -r src dest***REMOVED*** |
| **Delete files** | ***REMOVED***Remove-Item -Recurse -Force dir***REMOVED*** | ***REMOVED***rm -rf dir***REMOVED*** |

## Git Operations (Same on Both)

***REMOVED******REMOVED******REMOVED***bash
git add -A
git commit -m "message"
git push
git status --short
***REMOVED******REMOVED******REMOVED***

## Workflow-Specific Examples

### /map — Analyze Codebase

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Get-ChildItem -Recurse -Directory | 
    Where-Object { $_.Name -notmatch "node_modules|\.git" }
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
find . -type d ! -path "*/node_modules/*" ! -path "*/.git/*"
***REMOVED******REMOVED******REMOVED***

---

### /plan — Check SPEC Status

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
$spec = Get-Content ".gsd/SPEC.md" -Raw
if ($spec -match "FINALIZED") { "Ready" }
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
if grep -q "FINALIZED" .gsd/SPEC.md; then echo "Ready"; fi
***REMOVED******REMOVED******REMOVED***

---

### /execute — Discover Plans

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Get-ChildItem ".gsd/phases/1/*-PLAN.md"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
ls .gsd/phases/1/*-PLAN.md 2>/dev/null
***REMOVED******REMOVED******REMOVED***

---

### /verify — Search TODOs

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Select-String -Path "src/**/*" -Pattern "TODO|FIXME"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
grep -rn "TODO\|FIXME" src/
***REMOVED******REMOVED******REMOVED***

---

## Environment Detection

Add this to workflows for cross-platform commands:

***REMOVED******REMOVED******REMOVED***markdown
**Note:** Commands shown are PowerShell. For Bash equivalents, see ***REMOVED***.gsd/examples/cross-platform.md***REMOVED***
***REMOVED******REMOVED******REMOVED***

---

*Reference for Linux/Mac users*
