'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { verifySource, collectInitialReports, writeManifest } = require('./stage1.cjs');
const yaml = fs.readFileSync(path.join(__dirname, '../../.github/workflows/cd.yml'), 'utf8');
const preflight = yaml.split('// BEGIN_STAGE1_PREFLIGHT')[1].split('// END_STAGE1_PREFLIGHT')[0];
const sha = 'a'.repeat(40);
const env = { REQUESTED_SHA: sha, REQUESTED_DRY_RUN: 'true', REQUESTED_ENVIRONMENT: 'staging', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: 'tiwariraman884/DeepSee/.github/workflows/cd.yml@refs/heads/main', GITHUB_REPOSITORY: 'tiwariraman884/DeepSee', GITHUB_SHA: sha };
function pre(overrides = {}) { const result = spawnSync(process.execPath, ['-e', preflight], { env: { ...process.env, ...env, ...overrides }, encoding: 'utf8' }); assert.ifError(result.error); return result; }
function temp(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deepsea-stage1-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; }
function repo(t) {
  const dir = temp(t);
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q'); git('config', 'user.name', 'Synthetic Fixture'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'commit.gpgsign', 'false');
  git('commit', '--allow-empty', '-qm', 'approved'); const approved = git('rev-parse', 'HEAD'); git('update-ref', 'refs/remotes/origin/main', approved);
  return { dir, git, approved };
}
function reports(t) { const dir = temp(t); for (const c of ['backend', 'frontend']) { fs.writeFileSync(path.join(dir, `${c}-image-id.txt`), 'sha256:' + 'b'.repeat(64)); fs.writeFileSync(path.join(dir, `trivy-${c}.json`), JSON.stringify({ SchemaVersion: 2, Results: [{ Target: 'fixture' }] })); fs.writeFileSync(path.join(dir, `sbom-${c}.spdx.json`), JSON.stringify({ spdxVersion: 'SPDX-2.3', packages: [{ name: 'fixture' }] })); } return dir; }
test('valid exact main SHA accepted by workflow preflight', () => assert.equal(pre().status, 0));
test('malformed SHA rejected', () => assert.equal(pre({ REQUESTED_SHA: 'main' }).status, 1));
test('shell metacharacters rejected as input data', () => assert.equal(pre({ REQUESTED_SHA: '$(echo injected)' }).status, 1));
test('non-main context rejected', () => assert.equal(pre({ GITHUB_REF: 'refs/heads/feature' }).status, 1));
test('untrusted workflow ref rejected', () => assert.equal(pre({ GITHUB_WORKFLOW_REF: 'other/repo/.github/workflows/cd.yml@refs/heads/main' }).status, 1));
test('different dispatch revision rejected', () => assert.equal(pre({ REQUESTED_SHA: 'c'.repeat(40) }).status, 1));
test('non-dry-run rejected', () => assert.equal(pre({ REQUESTED_DRY_RUN: 'false' }).status, 1));
test('actual approved git source accepted', t => { const {dir, approved} = repo(t); assert.equal(verifySource(approved, dir), approved); });
test('unauthorized source not in main ancestry rejected', t => { const {dir, git} = repo(t); git('commit', '--allow-empty', '-qm', 'unapproved'); assert.throws(() => verifySource(git('rev-parse', 'HEAD'), dir), /not an ancestor/); });
test('checked-out SHA mismatch rejected', t => { const {dir} = repo(t); assert.throws(() => verifySource('f'.repeat(40), dir), /SHA mismatch/); });
test('missing artifact rejected', t => { const dir = reports(t); fs.unlinkSync(path.join(dir, 'trivy-backend.json')); assert.throws(() => collectInitialReports(dir), /missing artifact/); });
test('empty artifact rejected', t => { const dir = reports(t); fs.truncateSync(path.join(dir, 'trivy-backend.json'), 0); assert.throws(() => collectInitialReports(dir), /empty regular artifact/); });
test('malformed JSON rejected', t => { const dir = reports(t); fs.writeFileSync(path.join(dir, 'trivy-backend.json'), '{'); assert.throws(() => collectInitialReports(dir)); });
test('unexpected artifact rejected', t => { const dir = reports(t); fs.writeFileSync(path.join(dir, 'unexpected.json'), '{}'); assert.throws(() => collectInitialReports(dir), /Unexpected/); });
test('initial manifest is explicitly ineligible', t => { const {dir, approved} = repo(t); const out = reports(t); const m = writeManifest({ REQUESTED_SHA: approved, REQUESTED_DRY_RUN: 'true', REQUESTED_ENVIRONMENT: 'staging', RELEASE_ARTIFACT_DIR: out }, dir); assert.equal(m.releaseEligible, false); assert.equal(m.inventoryComplete, false); assert.equal(m.policyStatus, 'NOT_EVALUATED'); assert.equal(m.deploymentStatus, 'DISABLED'); assert.equal(m.images.length, 2); assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'release-manifest.json'))).commit, approved); });
test('workflow has no deploy job or deploy commands', () => { assert.deepEqual([...yaml.matchAll(/^  ([a-z][a-z_-]+):\s*$/gm)].map(x => x[1]), ['workflow_dispatch', 'release-artifacts']); assert.doesNotMatch(yaml, /CD_DEPLOY_ENABLED|DEPLOY_HEALTH_URL|docker\s+push\b|vercel\s+deploy\b|actions\/deploy-pages|curl\s/); assert.match(yaml, /if-no-files-found: error/); assert.ok(yaml.indexOf('BEGIN_STAGE1_PREFLIGHT') < yaml.indexOf('actions/checkout@v4')); });
