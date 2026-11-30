#!/usr/bin/env node
/**
 * Repository secret scanner (working tree, staged files, and Git history).
 * Never prints full secret values — all matches are redacted.
 *
 * Usage:
 *   node scripts/secret-scan.js [--staged | --working-tree | --history] [--repo <path>]
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const args = process.argv.slice(2);
const repoIdx = args.indexOf("--repo");
const repoRoot = repoIdx >= 0 && args[repoIdx ***REMOVED*** 1] ? path.resolve(args[repoIdx ***REMOVED*** 1]) : path.resolve(__dirname, "..");
const mode = args.includes("--staged") ? "staged" : args.includes("--history") ? "history" : "working-tree";

const EXCLUDE_RE = /(^|[\\/])(node_modules|\.next|dist|build|\.data|backups|isolated\.clone|package-lock\.json|\.git)([\\/]|$)/;
const TEXT_EXT_RE = /\.(ts|tsx|js|jsx|mjs|cjs|py|md|yml|yaml|json|sh|ps1|toml|env|txt)$/i;

const RULES = [
  { id: "private-key", re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g },
  { id: "anthropic-key", re: /sk-ant-[A-Za-z0-9_-]{20,}/g },
  { id: "github-pat", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g },
  { id: "aws-access-key", re: /\bAKIA[0-9A-Z]{16}\b/g },
  { id: "google-api-key", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  {
    id: "hardcoded-credential",
    re: /(?:ADMIN_PASSWORD|AUTH_SECRET|ESP32_DEVICE_KEY(?:S)?|ANTHROPIC_API_KEY)\s*[:=]\s*["']([^"'\r\n]{8,})["']/g,
    captureGroup: 1,
  },
  {
    id: "bcrypt-literal-password",
    re: /bcrypt\.hashSync\(\s*["']([^"'\r\n]{6,})["']/g,
    captureGroup: 1,
  },
];

// Narrowly scoped allowlist for documented placeholders and Jest-only test fixtures.
const ALLOWLIST_VALUES = new Set([
  "test-secret-for-jest",
  "test-admin-password-for-jest",
  "***REDACTED-HISTORICAL-CREDENTIAL***",
  "change-me-immediately",
  "esp32_001:test-device-secret",
  "***REDACTED-HISTORICAL-CREDENTIAL***",
  "<REDACTED>",
  "***REDACTED-HISTORICAL-CREDENTIAL***",
  "***REDACTED-HISTORICAL-CREDENTIAL***",
  "***REDACTED-HISTORICAL-CREDENTIAL***",
  "***REDACTED-HISTORICAL-SECRET***",
]);

function isAllowed(file, val) {
  if (!val || ALLOWLIST_VALUES.has(val)) return true;
  if (/^<.*>$/.test(val) || val.includes("<secret>") || val.includes("REDACTED") || val.includes("example")) return true;
  if (file.endsWith(".env.example")) return true;
  return false;
}

function redact() {
  return "***REDACTED***";
}

function scanText(file, content, findings) {
  const lines = content.split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const rule of RULES) {
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(line)) !== null) {
        const val = rule.captureGroup ? m[rule.captureGroup] : m[0];
        if (!isAllowed(file, val)) {
          findings.push({ file, line: idx ***REMOVED*** 1, rule: rule.id, sample: redact(val) });
        }
      }
    }
  });
}

function git(cmdArgs) {
  return execFileSync("git", ["-C", repoRoot, ...cmdArgs], { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 });
}

const findings = [];

// Verify sensitive local files are not tracked in Git
if (mode !== "history") {
  const trackedSensitive = git(["ls-files", ".env", "frontend/.env.local", ".data/", "backups/"]).trim();
  if (trackedSensitive) {
    for (const f of trackedSensitive.split(/\r?\n/)) {
      findings.push({ file: f, line: 0, rule: "tracked-sensitive-file", sample: "tracked" });
    }
  }
}

if (mode === "staged") {
  const files = git(["diff", "--cached", "--name-only", "--diff-filter=ACMR"]).trim().split(/\r?\n/).filter(Boolean);
  for (const f of files) {
    if (EXCLUDE_RE.test(f) || !TEXT_EXT_RE.test(f)) continue;
    const content = git(["show", ***REMOVED***:${f}***REMOVED***]);
    scanText(f, content, findings);
  }
} else if (mode === "working-tree") {
  const files = git(["ls-files"]).trim().split(/\r?\n/).filter(Boolean);
  for (const f of files) {
    if (EXCLUDE_RE.test(f) || !TEXT_EXT_RE.test(f)) continue;
    const full = path.join(repoRoot, f);
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) continue;
    scanText(f, fs.readFileSync(full, "utf8"), findings);
  }
} else if (mode === "history") {
  const revs = git(["rev-list", "--all"]).trim().split(/\r?\n/).filter(Boolean);
  const seenBlobs = new Set();
  for (const rev of revs) {
    const tree = git(["ls-tree", "-r", rev]).trim().split(/\r?\n/).filter(Boolean);
    for (const entry of tree) {
      const [meta, file] = entry.split("\t");
      if (!file || EXCLUDE_RE.test(file) || !TEXT_EXT_RE.test(file)) continue;
      const blob = meta.split(/\s***REMOVED***/)[2];
      if (!blob || seenBlobs.has(blob)) continue;
      seenBlobs.add(blob);
      try {
        const content = git(["cat-file", "-p", blob]);
        scanText(***REMOVED***${rev.slice(0, 7)}:${file}***REMOVED***, content, findings);
      } catch { /* skip binary/missing */ }
    }
  }
}

if (findings.length > 0) {
  console.error(***REMOVED***✗ Secret scan (${mode}) found ${findings.length} potential issue(s):***REMOVED***);
  for (const f of findings) {
    console.error(***REMOVED***  ${f.file}:${f.line} [${f.rule}] ${f.sample}***REMOVED***);
  }
  process.exit(1);
}
console.log(***REMOVED***✓ Secret scan (${mode}) clean — 0 findings***REMOVED***);
