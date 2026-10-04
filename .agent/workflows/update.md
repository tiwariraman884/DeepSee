---
description: Update GSD to the latest version from GitHub
---

# /update Workflow

<objective>
Update GSD for Antigravity to the latest version from GitHub.
</objective>

<process>

## 1. Check Current Version

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
if (Test-Path "CHANGELOG.md") {
    $version = Select-String -Path "CHANGELOG.md" -Pattern "## \[(\d***REMOVED***\.\d***REMOVED***\.\d***REMOVED***)\]" | 
        Select-Object -First 1
    Write-Output "Current version: $($version.Matches.Groups[1].Value)"
}
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
if [ -f "CHANGELOG.md" ]; then
    version=$(grep -oP '## \[\K[0-9]***REMOVED***\.[0-9]***REMOVED***\.[0-9]***REMOVED***' CHANGELOG.md | head -1)
    echo "Current version: $version"
fi
***REMOVED******REMOVED******REMOVED***

---

## 2. Fetch Latest from GitHub

***REMOVED******REMOVED******REMOVED***bash
# Clone latest to temp directory
git clone --depth 1 https://github.com/toonight/get-shit-done-for-antigravity.git .gsd-update-temp
***REMOVED******REMOVED******REMOVED***

---

## 3. Compare Versions

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
$remoteVersion = Select-String -Path ".gsd-update-temp/CHANGELOG.md" -Pattern "## \[(\d***REMOVED***\.\d***REMOVED***\.\d***REMOVED***)\]" | 
    Select-Object -First 1

Write-Output "Remote version: $($remoteVersion.Matches.Groups[1].Value)"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
remote_version=$(grep -oP '## \[\K[0-9]***REMOVED***\.[0-9]***REMOVED***\.[0-9]***REMOVED***' .gsd-update-temp/CHANGELOG.md | head -1)
echo "Remote version: $remote_version"
***REMOVED******REMOVED******REMOVED***

**If same version:**
***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► ALREADY UP TO DATE ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Version: {version}

No updates available.

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***
Exit after cleanup.

---

## 4. Show Changes

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► UPDATE AVAILABLE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Current: {current-version}
Latest:  {remote-version}

Changes:
{Extract from CHANGELOG.md}

───────────────────────────────────────────────────────

Update now?
A) Yes — Apply updates
B) No — Cancel

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

---

## 5. Apply Updates

**If user confirms:**

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
# Backup current
Copy-Item -Recurse ".agent" ".agent.backup"
Copy-Item -Recurse ".agents" ".agents.backup"
Copy-Item -Recurse ".gsd/templates" ".gsd/templates.backup"

# Update workflows (preserve user's .gsd docs)
Copy-Item -Recurse -Force ".gsd-update-temp/.agent/*" ".agent/"

# Update skills (Agent Skills standard)
Copy-Item -Recurse -Force ".gsd-update-temp/.agents/*" ".agents/"

# Update templates only
Copy-Item -Recurse -Force ".gsd-update-temp/.gsd/templates/*" ".gsd/templates/"

# Update root files
Copy-Item -Force ".gsd-update-temp/GSD-STYLE.md" "./"
Copy-Item -Force ".gsd-update-temp/CHANGELOG.md" "./"
Copy-Item -Force ".gsd-update-temp/PROJECT_RULES.md" "./"
Copy-Item -Force ".gsd-update-temp/VERSION" "./"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
# Backup current
cp -r .agent .agent.backup
cp -r .agents .agents.backup
cp -r .gsd/templates .gsd/templates.backup

# Update workflows (preserve user's .gsd docs)
cp -r .gsd-update-temp/.agent/* .agent/

# Update skills (Agent Skills standard)
cp -r .gsd-update-temp/.agents/* .agents/

# Update templates only
cp -r .gsd-update-temp/.gsd/templates/* .gsd/templates/

# Update root files
cp .gsd-update-temp/GSD-STYLE.md ./
cp .gsd-update-temp/CHANGELOG.md ./
cp .gsd-update-temp/PROJECT_RULES.md ./
cp .gsd-update-temp/VERSION ./
***REMOVED******REMOVED******REMOVED***

---

## 6. Cleanup

**PowerShell:**
***REMOVED******REMOVED******REMOVED***powershell
Remove-Item -Recurse -Force ".gsd-update-temp"
Remove-Item -Recurse -Force ".agent.backup"
Remove-Item -Recurse -Force ".agents.backup"
Remove-Item -Recurse -Force ".gsd/templates.backup"
***REMOVED******REMOVED******REMOVED***

**Bash:**
***REMOVED******REMOVED******REMOVED***bash
rm -rf .gsd-update-temp
rm -rf .agent.backup
rm -rf .agents.backup
rm -rf .gsd/templates.backup
***REMOVED******REMOVED******REMOVED***

---

## 7. Confirm

***REMOVED******REMOVED******REMOVED***
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 GSD ► UPDATED ✓
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Updated to version {remote-version}

───────────────────────────────────────────────────────

/whats-new — See what changed

───────────────────────────────────────────────────────
***REMOVED******REMOVED******REMOVED***

</process>

<preserved_files>
These user files are NEVER overwritten:
- .gsd/SPEC.md
- .gsd/ROADMAP.md
- .gsd/STATE.md
- .gsd/ARCHITECTURE.md
- .gsd/STACK.md
- .gsd/DECISIONS.md
- .gsd/JOURNAL.md
- .gsd/TODO.md
- .gsd/phases/*
- .gemini/GEMINI.md
</preserved_files>
