'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync, spawnSync } = require('node:child_process');
const SHA = /^[a-f0-9]{40}$/;
const IMAGE_ID = /^sha256:[a-f0-9]{64}$/;
const COMPONENTS = ['backend', 'frontend'];

function verifySource(requested, cwd = process.cwd()) {
  if (!SHA.test(requested || '')) throw new Error('Invalid requested SHA');
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  if (git('rev-parse', 'HEAD') !== requested) throw new Error('Checked-out SHA mismatch');
  // No shell interpolation, and no fallback to a local or unverified branch.
  const main = git('rev-parse', '--verify', 'refs/remotes/origin/main');
  const result = spawnSync('git', ['merge-base', '--is-ancestor', requested, main], { cwd, stdio: 'ignore' });
  if (result.status !== 0 || result.error) throw new Error('Requested SHA is not an ancestor of origin/main');
  return requested;
}

function readArtifact(directory, name) {
  const file = path.join(directory, name);
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.size === 0) throw new Error(`Missing or empty regular artifact: ${name}`);
  const bytes = fs.readFileSync(file);
  return { bytes, sha256: crypto.createHash('sha256').update(bytes).digest('hex') };
}

function collectInitialReports(directory) {
  const expected = COMPONENTS.flatMap(c => [`${c}-image-id.txt`, `trivy-${c}.json`, `sbom-${c}.spdx.json`]);
  const actual = fs.readdirSync(directory).sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected.slice().sort())) throw new Error('Unexpected or missing artifact files');
  return COMPONENTS.map(component => {
    const id = readArtifact(directory, `${component}-image-id.txt`);
    const imageId = id.bytes.toString('utf8').trim();
    if (!IMAGE_ID.test(imageId)) throw new Error(`Invalid image ID: ${component}`);
    const vulnName = `trivy-${component}.json`;
    const sbomName = `sbom-${component}.spdx.json`;
    const vuln = readArtifact(directory, vulnName);
    const sbom = readArtifact(directory, sbomName);
    const report = JSON.parse(vuln.bytes);
    const inventory = JSON.parse(sbom.bytes);
    if (report.SchemaVersion !== 2 || !Array.isArray(report.Results) || !report.Results.length) throw new Error(`Invalid or empty vulnerability report: ${component}`);
    if (typeof inventory.spdxVersion !== 'string' || !inventory.spdxVersion.startsWith('SPDX-') || !Array.isArray(inventory.packages) || !inventory.packages.length) throw new Error(`Invalid or empty SPDX report: ${component}`);
    return { component, localImageId: imageId, reports: [{ file: `${component}-image-id.txt`, sha256: id.sha256 }, { file: vulnName, sha256: vuln.sha256 }, { file: sbomName, sha256: sbom.sha256 }] };
  });
}

function writeManifest(env = process.env, cwd = process.cwd()) {
  if (env.REQUESTED_DRY_RUN !== 'true') throw new Error('Only dry runs are permitted');
  if (!['staging', 'production'].includes(env.REQUESTED_ENVIRONMENT)) throw new Error('Invalid environment');
  if (!env.RELEASE_ARTIFACT_DIR) throw new Error('Missing artifact directory');
  const commit = verifySource(env.REQUESTED_SHA, cwd);
  const images = collectInitialReports(env.RELEASE_ARTIFACT_DIR);
  const manifest = {
    schemaVersion: 1,
    stage: 'FPC-040-stage1',
    commit,
    generatedAt: new Date().toISOString(),
    workflowRunId: env.GITHUB_RUN_ID || null,
    workflowRunAttempt: env.GITHUB_RUN_ATTEMPT || null,
    requestedEnvironment: env.REQUESTED_ENVIRONMENT,
    dryRun: true,
    inventoryScope: 'backend and frontend only',
    inventoryComplete: false,
    evidenceCollection: 'INITIAL_REPORTS_COLLECTED',
    policyStatus: 'NOT_EVALUATED',
    releaseEligible: false,
    deploymentStatus: 'DISABLED',
    images
  };
  fs.writeFileSync(path.join(env.RELEASE_ARTIFACT_DIR, 'release-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  return manifest;
}

module.exports = { verifySource, readArtifact, collectInitialReports, writeManifest };

if (require.main === module) {
  try {
    switch (process.argv[2]) {
      case 'verify-source': console.log('PASS: verified source', verifySource(process.env.REQUESTED_SHA)); break;
      case 'write-manifest': writeManifest(); console.log('PASS: partial evidence collected; RELEASE_NOT_ELIGIBLE'); break;
      default: throw new Error('Unknown stage1 command');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
