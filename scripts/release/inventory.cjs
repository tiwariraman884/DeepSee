'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { verifySource, readArtifact } = require('./stage1.cjs');

const IMAGE_ID = /^sha256:[a-f0-9]{64}$/;
const PIN = /^[^\s@]+@sha256:[a-f0-9]{64}$/;
const PROJECT = 'deepsea-release';
const SCANNER = 'aquasec/trivy:0.76.2';
const COMPONENTS = [
  ['backend','backend','build'], ['frontend','frontend','build'],
  ['postgres','postgres','pull'], ['sqlite-maintenance','sqlite-maintenance','build'],
  ['pg-maintenance','pg-maintenance','build'], ['nginx','proxy','build'],
  ['grafana','grafana','build'], ['prometheus','prometheus','pull']
];
function requireThat(ok, message) { if (!ok) throw new Error(message); }
function docker(args, capture = false) {
  return execFileSync('docker', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
    stdio: capture ? ['ignore','pipe','inherit'] : 'inherit' });
}
function composeArgs() {
  return ['compose','--env-file','/dev/null','--profile','*','-p',PROJECT];
}
function plan(config) {
  requireThat(config && config.name === PROJECT && config.services, 'Unexpected Compose project');
  requireThat(JSON.stringify(Object.keys(config.services).sort()) === JSON.stringify(COMPONENTS.map(x=>x[1]).sort()), 'Unexpected Compose service inventory');
  return COMPONENTS.map(([component, service, origin]) => {
    const s = config.services[service];
    if (origin === 'build') {
      requireThat(s.build && typeof s.build.dockerfile === 'string' && !s.image, `Unexpected build definition: ${service}`);
      requireThat(!Object.keys(s.build.args || {}).some(k => /SECRET|PASSWORD|TOKEN|PRIVATE_KEY/i.test(k)), `Sensitive build argument: ${service}`);
    } else {
      requireThat(!s.build && typeof s.image === 'string' && PIN.test(s.image), `Missing immutable upstream pin: ${service}`);
    }
    return { component, service, origin, configuredReference: s.image || null,
      localReference: s.image || `${PROJECT}-${service}`, dockerfile: s.build?.dockerfile || null };
  });
}
class ImageMetadataError extends Error {
  constructor(code, message) { super(message); this.code=code; }
}
function inspectImage(entry, raw) {
  const valid = (ok, code, message) => { if (!ok) throw new ImageMetadataError(code,message); };
  valid(Array.isArray(raw) && raw.length === 1, 'INSPECT_COUNT', 'Unexpected image inspect result');
  const i = raw[0];
  valid(i && typeof i === 'object' && !Array.isArray(i), 'INSPECT_OBJECT', 'Invalid image metadata object');
  valid(typeof i.Id === 'string' && IMAGE_ID.test(i.Id), 'IMAGE_ID', 'Invalid image metadata ID');
  valid(Number.isSafeInteger(i.Size) && i.Size > 0, 'IMAGE_SIZE', 'Invalid image metadata size');
  valid(i.Config && typeof i.Config === 'object' && !Array.isArray(i.Config), 'IMAGE_CONFIG', 'Invalid image metadata Config');
  // Engine API v1.52+ omits unset Config.User. Empty string means no configured
  // USER (root default at container creation, not proof of effective process UID).
  const runtimeUser = Object.hasOwn(i.Config,'User') ? i.Config.User : '';
  valid(typeof runtimeUser === 'string', 'IMAGE_USER', 'Invalid image metadata User');
  const repoDigests = i.RepoDigests ?? [];
  valid(Array.isArray(repoDigests) && repoDigests.every(d => typeof d === 'string' && PIN.test(d)), 'REPO_DIGESTS', 'Invalid registry digests');
  if (entry.origin === 'pull') {
    valid(typeof entry.configuredReference === 'string' && PIN.test(entry.configuredReference), 'UPSTREAM_PIN', 'Missing immutable upstream pin');
    const digest = entry.configuredReference.split('@')[1];
    // Preserve exact configured digest matching. Never equate a local image ID
    // or platform manifest descriptor with the configured registry digest.
    valid(repoDigests.some(d => d.split('@')[1] === digest), 'UPSTREAM_DIGEST_MISMATCH', 'Upstream digest mismatch');
  }
  return {...entry, localImageId:i.Id, registryDigests:repoDigests, sizeBytes:i.Size, runtimeUser};
}
function writeJson(dir, name, value) {
  fs.writeFileSync(path.join(dir,name), JSON.stringify(value,null,2)+'\n', {flag:'wx'});
}
function parseJson(dir, name) {
  const artifact = readArtifact(dir,name);
  return {value:JSON.parse(artifact.bytes.toString('utf8')), sha256:artifact.sha256};
}
function validateReports(dir, image) {
  const c = image.component;
  const vulnName = `trivy-${c}.json`, sbomName = `sbom-${c}.spdx.json`;
  const vuln = parseJson(dir,vulnName), sbom = parseJson(dir,sbomName);
  const r = vuln.value, s = sbom.value;
  requireThat(r.SchemaVersion === 2 && Array.isArray(r.Results) && r.Results.length > 0, `Invalid vulnerability report: ${c}`);
  requireThat(r.Metadata?.ImageID === image.localImageId, `Vulnerability report image mismatch: ${c}`);
  requireThat(typeof s.spdxVersion === 'string' && s.spdxVersion.startsWith('SPDX-') && Array.isArray(s.packages) && s.packages.length > 0, `Invalid SBOM: ${c}`);
  let high=0, critical=0;
  for (const result of r.Results) {
    requireThat(result && typeof result.Target === 'string' && (result.Vulnerabilities == null || Array.isArray(result.Vulnerabilities)), `Malformed vulnerability target: ${c}`);
    for (const v of result.Vulnerabilities || []) {
      requireThat(v && typeof v.VulnerabilityID === 'string' && ['HIGH','CRITICAL'].includes(v.Severity), `Malformed or unexpected vulnerability: ${c}`);
      if (v.Severity === 'HIGH') high++; else critical++;
    }
  }
  return {...image, high, critical, sbomPackages:s.packages.length, secretFindings:null,
    reports:[{file:vulnName,sha256:vuln.sha256},{file:sbomName,sha256:sbom.sha256}]};
}
function collect(env=process.env, run=docker) {
  requireThat(env.REQUESTED_DRY_RUN==='true' && ['staging','production'].includes(env.REQUESTED_ENVIRONMENT), 'Invalid dry-run context');
  const commit=verifySource(env.REQUESTED_SHA);
  const dir=env.RELEASE_ARTIFACT_DIR;
  requireThat(dir && path.isAbsolute(dir) && env.RUNNER_TEMP && path.resolve(dir)===path.resolve(env.RUNNER_TEMP,'deepsea-release'), 'Unexpected artifact directory');
  const cache=path.join(env.RUNNER_TEMP,'deepsea-trivy-cache');
  fs.mkdirSync(dir); fs.mkdirSync(cache);
  const compose=composeArgs();
  const entries=plan(JSON.parse(run([...compose,'config','--format','json'],true)));
  run([...compose,'build',...entries.filter(x=>x.origin==='build').map(x=>x.service)]);
  run([...compose,'pull',...entries.filter(x=>x.origin==='pull').map(x=>x.service)]);
  const images=entries.map(e=>inspectImage(e,JSON.parse(run(['image','inspect',e.localReference],true))));
  const mount=['run','--rm','-v','/var/run/docker.sock:/var/run/docker.sock','--mount',`type=bind,source=${dir},target=/reports`,'--mount',`type=bind,source=${cache},target=/cache`,SCANNER,'--cache-dir','/cache'];
  run([...mount,'image','--download-db-only']);
  const db=JSON.parse(fs.readFileSync(path.join(cache,'db','metadata.json'),'utf8'));
  requireThat(db && typeof db.Version==='number' && typeof db.UpdatedAt==='string' && Number.isFinite(Date.parse(db.UpdatedAt)), 'Invalid vulnerability DB metadata');
  const scanner=JSON.parse(run(['image','inspect',SCANNER],true))[0];
  requireThat(IMAGE_ID.test(scanner?.Id || ''),'Missing scanner identity');
  writeJson(dir,'scanner.json',{reference:SCANNER,localImageId:scanner.Id,database:db});
  const scanMount=mount.map(arg=>arg===SCANNER?scanner.Id:arg);
  for (const image of images) {
    const c=image.component;
    writeJson(dir,`image-${c}.json`,image);
    const args=[...scanMount,'image','--image-src','docker','--skip-db-update','--timeout','15m'];
    run([...args,'--scanners','vuln','--severity','HIGH,CRITICAL','--exit-code','0','--format','json','--output',`/reports/trivy-${c}.json`,image.localImageId]);
    run([...args,'--format','spdx-json','--output',`/reports/sbom-${c}.spdx.json`,image.localImageId]);
  }
  return writeManifest(dir,images,env,commit);
}
function writeManifest(dir, images, env, commit) {
  requireThat(env.REQUESTED_DRY_RUN==='true' && ['staging','production'].includes(env.REQUESTED_ENVIRONMENT) && /^[a-f0-9]{40}$/.test(commit||'') && env.REQUESTED_SHA===commit, 'Invalid manifest context');
  requireThat(images.length===8 && JSON.stringify(images.map(x=>x.component))===JSON.stringify(COMPONENTS.map(x=>x[0])), 'Incomplete image inventory');
  const expected=['scanner.json',...images.flatMap(x=>[`image-${x.component}.json`,`trivy-${x.component}.json`,`sbom-${x.component}.spdx.json`])].sort();
  requireThat(JSON.stringify(fs.readdirSync(dir).sort())===JSON.stringify(expected),'Missing or unexpected report files');
  const scanner=parseJson(dir,'scanner.json');
  requireThat(scanner.value.reference===SCANNER && IMAGE_ID.test(scanner.value.localImageId||'') && Number.isFinite(Date.parse(scanner.value.database?.UpdatedAt)), 'Invalid scanner report');
  const assessed=images.map(x=>{
    const metadata=parseJson(dir,`image-${x.component}.json`);
    requireThat(JSON.stringify(metadata.value)===JSON.stringify(x),'Image metadata mismatch');
    const row=validateReports(dir,x);
    row.reports.unshift({file:`image-${x.component}.json`,sha256:metadata.sha256});
    return row;
  });
  const manifest={schemaVersion:2,stage:'FPC-040-stage2',commit,generatedAt:new Date().toISOString(),workflowRunId:env.GITHUB_RUN_ID||null,workflowRunAttempt:env.GITHUB_RUN_ATTEMPT||null,requestedEnvironment:env.REQUESTED_ENVIRONMENT,dryRun:true,scanner:{...scanner.value,report:{file:'scanner.json',sha256:scanner.sha256}},inventoryComplete:true,evidenceComplete:false,evidenceCollection:'EIGHT_IMAGE_INVENTORY_COLLECTED',policyStatus:'NOT_EVALUATED',releaseEligible:false,deploymentStatus:'DISABLED',totals:{high:assessed.reduce((n,x)=>n+x.high,0),critical:assessed.reduce((n,x)=>n+x.critical,0),secretFindings:null},images:assessed};
  writeJson(dir,'release-manifest.json',manifest);
  return manifest;
}
module.exports={ImageMetadataError,COMPONENTS,PROJECT,SCANNER,plan,inspectImage,validateReports,writeManifest,collect,composeArgs};
if(require.main===module){try{collect();console.log('PASS: eight-image inventory collected; RELEASE_NOT_ELIGIBLE');}catch(e){console.error('Release inventory failed:',e.message);process.exitCode=1;}}
