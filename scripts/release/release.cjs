'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { isDeepStrictEqual } = require('node:util');
const { verifySource, readArtifact } = require('./stage1.cjs');
const { ImageMetadataError, COMPONENTS, SCANNER, plan, inspectImage, composeArgs } = require('./inventory.cjs');
const ID = /^sha256:[a-f0-9]{64}$/;
const SHA = /^[a-f0-9]{40}$/;
const DIGEST = /^[^\s@]+@sha256:[a-f0-9]{64}$/;
const NAMES = COMPONENTS.map(x => x[0]);
const VERSION = SCANNER.split(':').at(-1);
const REPORTS = c => [`image-${c}.json`, `trivy-${c}.json`, `secrets-${c}.json`, `sbom-${c}.cdx.json`];
const FILES = ['scanner.json', ...NAMES.flatMap(REPORTS)].sort();
const check = (ok, message) => { if (!ok) throw new Error(message); };
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const array = x => Array.isArray(x);
const int = x => Number.isSafeInteger(x) && x >= 0;
const string = x => typeof x === 'string' && x.length > 0;
const json = (dir, name) => JSON.parse(readArtifact(dir,name).bytes.toString('utf8'));
const write = (dir,name,data) => fs.writeFileSync(path.join(dir,name), JSON.stringify(data,null,2)+'\n', {flag:'wx'});
const hash = (dir,file) => ({file,sha256:readArtifact(dir,file).sha256});
function exactFiles(dir,names) { check(isDeepStrictEqual(fs.readdirSync(dir).sort(), [...names].sort()),'Missing or unexpected evidence file'); }
function context(env,commit) {
  check(env.REQUESTED_DRY_RUN==='true' && SHA.test(commit||'') && env.REQUESTED_SHA===commit && ['staging','production'].includes(env.REQUESTED_ENVIRONMENT),'Invalid release context');
  check(/^\d+$/.test(env.GITHUB_RUN_ID||'') && /^\d+$/.test(env.GITHUB_RUN_ATTEMPT||''),'Missing workflow identity');
  return {commit,workflowRunId:env.GITHUB_RUN_ID,workflowRunAttempt:env.GITHUB_RUN_ATTEMPT,requestedEnvironment:env.REQUESTED_ENVIRONMENT,dryRun:true};
}
function validateImage(i,component) {
  const entry=COMPONENTS.find(x=>x[0]===component);
  check(object(i)&&entry&&i.component===component&&i.service===entry[1]&&i.origin===entry[2]&&ID.test(i.localImageId||'')&&int(i.sizeBytes)&&i.sizeBytes>0&&typeof i.runtimeUser==='string'&&array(i.registryDigests)&&i.registryDigests.every(d=>typeof d==='string'&&DIGEST.test(d)),'Invalid image inventory');
  if(i.origin==='pull') check(typeof i.configuredReference==='string'&&DIGEST.test(i.configuredReference)&&i.localReference===i.configuredReference&&i.dockerfile===null&&i.registryDigests.some(d=>d.split('@')[1]===i.configuredReference.split('@')[1]),'Pinned image identity mismatch');
  else check(i.configuredReference===null&&i.localReference===`deepsea-release-${i.service}`&&string(i.dockerfile),'Invalid built image metadata');
  return i;
}
function verifyRaw(r,id) {
  check(object(r)&&r.SchemaVersion===2&&r.ArtifactType==='container_image'&&r.Metadata?.ImageID===id,'Scanner report image identity or schema mismatch');
  check(r.Results===undefined||array(r.Results),'Malformed scanner Results');
}
function safeVulnerabilities(raw,id) {
  verifyRaw(raw,id);
  check(array(raw.Results)&&raw.Results.length>0,'Missing vulnerability targets');
  let packages=0; const findings=[];
  for(const r of raw.Results) {
    check(object(r)&&string(r.Target)&&(r.Packages===undefined||array(r.Packages))&&(r.Vulnerabilities===undefined||array(r.Vulnerabilities)),'Malformed vulnerability target');
    packages+=(r.Packages||[]).length;
    for(const v of r.Vulnerabilities||[]) {
      check(object(v)&&string(v.VulnerabilityID)&&string(v.PkgName)&&string(v.InstalledVersion)&&['HIGH','CRITICAL'].includes(v.Severity),'Malformed vulnerability entry');
      findings.push({id:v.VulnerabilityID,package:v.PkgName,installedVersion:v.InstalledVersion,fixedVersion:typeof v.FixedVersion==='string'?v.FixedVersion:'',severity:v.Severity});
    }
  }
  check(packages>0,'Missing analyzed package inventory');
  // Deliberately exclude raw Metadata/ImageConfig, descriptions and paths.
  return {schemaVersion:1,scanner:'trivy',imageId:id,completed:true,targetCount:raw.Results.length,analyzedPackages:packages,findings};
}
function safeSecrets(raw,id) {
  verifyRaw(raw,id); let count=0;
  for(const r of raw.Results||[]) {
    check(object(r)&&(r.Secrets===undefined||array(r.Secrets)),'Malformed secret target');
    for(const s of r.Secrets||[]) {check(object(s)&&string(s.RuleID),'Malformed secret entry');count++;}
  }
  // Counts only: never persist matches, snippets, file names, or image config.
  return {schemaVersion:1,scanner:'trivy',imageId:id,completed:true,scope:'filesystem-and-image-config',secretFindings:count};
}
function verifySBOM(s,id) {
  check(object(s)&&s.bomFormat==='CycloneDX'&&/^1\.[0-9]+$/.test(s.specVersion||'')&&array(s.components)&&s.components.length>0,'Invalid or empty CycloneDX SBOM');
  const root=s.metadata?.component;
  check(root?.type==='container'&&array(root.properties),'Missing SBOM container metadata');
  const ids=root.properties.filter(p=>p?.name==='aquasecurity:trivy:ImageID');
  check(ids.length===1&&ids[0].value===id,'SBOM image identity mismatch');
  check(s.components.every(c=>object(c)&&string(c.name)&&string(c.type)),'Malformed SBOM component');
  return s.components.length;
}
function scannerInfo(s) {
  check(object(s)&&s.reference===SCANNER&&s.version===VERSION&&ID.test(s.localImageId||'')&&object(s.database)&&int(s.database.Version)&&s.database.Version>0&&Number.isFinite(Date.parse(s.database.UpdatedAt)),'Invalid scanner metadata');
  return s;
}
function assess(dir) {
  const scanner=scannerInfo(json(dir,'scanner.json'));
  const images=NAMES.map(c=>{
    const i=validateImage(json(dir,`image-${c}.json`),c), id=i.localImageId;
    const v=json(dir,`trivy-${c}.json`), s=json(dir,`secrets-${c}.json`);
    check(v.schemaVersion===1&&v.scanner==='trivy'&&v.imageId===id&&v.completed===true&&int(v.targetCount)&&v.targetCount>0&&int(v.analyzedPackages)&&v.analyzedPackages>0&&array(v.findings),'Invalid vulnerability evidence');
    check(v.findings.every(x=>object(x)&&string(x.id)&&string(x.package)&&string(x.installedVersion)&&typeof x.fixedVersion==='string'&&['HIGH','CRITICAL'].includes(x.severity)),'Malformed vulnerability evidence');
    check(s.schemaVersion===1&&s.scanner==='trivy'&&s.imageId===id&&s.completed===true&&s.scope==='filesystem-and-image-config'&&int(s.secretFindings)&&isDeepStrictEqual(Object.keys(s).sort(),['schemaVersion','scanner','imageId','completed','scope','secretFindings'].sort()),'Invalid sanitized secret evidence');
    const sbomComponents=verifySBOM(json(dir,`sbom-${c}.cdx.json`),id);
    return {...i,high:v.findings.filter(x=>x.severity==='HIGH').length,critical:v.findings.filter(x=>x.severity==='CRITICAL').length,secretFindings:s.secretFindings,sbomComponents,reports:REPORTS(c).map(n=>hash(dir,n))};
  });
  const totals=Object.fromEntries(['high','critical','secretFindings'].map(k=>[k,images.reduce((n,i)=>n+i[k],0)]));
  const blockers=[]; for(const k of Object.keys(totals)) if(totals[k]>0) blockers.push(k);
  return {scanner:{...scanner,report:hash(dir,'scanner.json')},images,totals,inventoryComplete:true,evidenceComplete:true,evidenceCollection:'RELEASE_COLLECTED',policyStatus:blockers.length?'RELEASE_BLOCKED':'RELEASE_PASSED',releaseEligible:blockers.length===0,blockers,deploymentStatus:'DISABLED'};
}
function finalize(dir,env,commit) {
  exactFiles(dir,FILES);
  const m={schemaVersion:3,stage:'FPC-040-stage3',...context(env,commit),generatedAt:new Date().toISOString(),...assess(dir)};
  write(dir,'release-manifest.json',m);
  write(dir,'SHA256SUMS.json',[...FILES,'release-manifest.json'].sort().map(f=>hash(dir,f)));
  return verify(dir,env,commit);
}
function verify(dir,env,commit) {
  exactFiles(dir,[...FILES,'release-manifest.json','SHA256SUMS.json']);
  const checks=[...FILES,'release-manifest.json'].sort().map(f=>hash(dir,f));
  check(isDeepStrictEqual(json(dir,'SHA256SUMS.json'),checks),'Artifact checksum mismatch');
  const m=json(dir,'release-manifest.json');
  check(Number.isFinite(Date.parse(m.generatedAt)),'Invalid manifest timestamp');
  const expected={schemaVersion:3,stage:'FPC-040-stage3',...context(env,commit),generatedAt:m.generatedAt,...assess(dir)};
  check(isDeepStrictEqual(m,expected),'Manifest consistency mismatch');
  return m;
}
function docker(args,capture=false) {
  // Scanner stdout/stderr is captured rather than sent to hosted logs.
  return execFileSync('docker',args,{encoding:'utf8',maxBuffer:64*1024*1024,stdio:capture?['ignore','pipe','pipe']:'inherit'});
}
// Fixed allowlists: never serialize exceptions, scanner output, image config,
// command arguments, input-derived paths, or untrusted report strings to logs.
const STAGES = new Set(['SOURCE','CONTEXT','WORKSPACE','COMPOSE_CONFIG','BUILD','PULL','IMAGE_INSPECT','IMAGE_METADATA','SCANNER_DB_DOWNLOAD','SCANNER_DB_METADATA','SCANNER_INSPECT','SCANNER_VERSION','SCANNER_METADATA','VULN_SCAN','VULN_REPORT','SECRET_SCAN','SECRET_REPORT','SBOM_SCAN','SBOM_REPORT','WRITE_EVIDENCE','FINALIZE','VERIFY','CLEANUP']);
const IMAGE_ERRORS = new Set(['INSPECT_COUNT','INSPECT_OBJECT','IMAGE_ID','IMAGE_SIZE','IMAGE_CONFIG','IMAGE_USER','REPO_DIGESTS','UPSTREAM_PIN','UPSTREAM_DIGEST_MISMATCH']);
function safeStage(stage, component, fn, emit=console.log) {
  check(STAGES.has(stage) && (component==='all'||NAMES.includes(component)),'Invalid diagnostic scope');
  const label=`FPC040R1 stage=${stage} component=${component}`;
  emit(`${label} status=START`);
  try {const value=fn();emit(`${label} status=PASS`);return value;}
  catch(e) {
    const code=e instanceof ImageMetadataError && IMAGE_ERRORS.has(e.code) ? e.code :
      e instanceof SyntaxError ? 'JSON_INVALID' : Number.isInteger(e?.status) ? 'COMMAND_FAILED' : 'STEP_FAILED';
    emit(`${label} status=FAIL code=${code}`);
    throw e; // CLI catches without exposing exception details.
  }
}
function collect(env=process.env,run=docker,emit=console.log) {
  const step=(stage,component,fn)=>safeStage(stage,component,fn,emit);
  const commit=step('SOURCE','all',()=>verifySource(env.REQUESTED_SHA));
  step('CONTEXT','all',()=>context(env,commit));
  const dir=env.RELEASE_ARTIFACT_DIR;
  step('WORKSPACE','all',()=>check(dir&&path.isAbsolute(dir)&&env.RUNNER_TEMP&&path.resolve(dir)===path.resolve(env.RUNNER_TEMP,'deepsea-release'),'Unexpected artifact directory'));
  const cache=path.join(env.RUNNER_TEMP,'deepsea-trivy-cache'), raw=path.join(env.RUNNER_TEMP,'deepsea-private-scans');
  step('WORKSPACE','all',()=>{fs.mkdirSync(dir);fs.mkdirSync(cache);fs.mkdirSync(raw,{mode:0o700});});
  try {
    const compose=composeArgs();
    const entries=step('COMPOSE_CONFIG','all',()=>plan(JSON.parse(run([...compose,'config','--format','json'],true))));
    step('BUILD','all',()=>run([...compose,'build',...entries.filter(x=>x.origin==='build').map(x=>x.service)]));
    step('PULL','all',()=>run([...compose,'pull',...entries.filter(x=>x.origin==='pull').map(x=>x.service)]));
    const images=entries.map(e=>{
      const data=step('IMAGE_INSPECT',e.component,()=>JSON.parse(run(['image','inspect',e.localReference],true)));
      return step('IMAGE_METADATA',e.component,()=>inspectImage(e,data));
    });
    const mount=['run','--rm','-v','/var/run/docker.sock:/var/run/docker.sock','--mount',`type=bind,source=${raw},target=/private`,'--mount',`type=bind,source=${cache},target=/cache`,SCANNER,'--cache-dir','/cache'];
    step('SCANNER_DB_DOWNLOAD','all',()=>run([...mount,'image','--download-db-only'],true));
    const db=step('SCANNER_DB_METADATA','all',()=>{
      const d=JSON.parse(fs.readFileSync(path.join(cache,'db','metadata.json'),'utf8'));
      check(object(d)&&int(d.Version)&&d.Version>0&&Number.isFinite(Date.parse(d.UpdatedAt)),'Invalid scanner database metadata');return d;
    });
    const scanner=step('SCANNER_INSPECT','all',()=>{
      const r=JSON.parse(run(['image','inspect',SCANNER],true));
      check(array(r)&&r.length===1&&ID.test(r[0]?.Id||''),'Missing scanner identity');return r[0];
    });
    const fixed=mount.map(x=>x===SCANNER?scanner.Id:x);
    step('SCANNER_VERSION','all',()=>{
      const version=run([...fixed,'--version'],true);
      check(new RegExp(`(?:^|\\n)Version: ${VERSION.replaceAll('.','\\.')}(?:\\s|$)`).test(version),'Unexpected Trivy version');
    });
    const database={Version:db.Version,UpdatedAt:db.UpdatedAt};
    for(const k of ['NextUpdate','DownloadedAt']) if(typeof db[k]==='string') database[k]=db[k];
    step('SCANNER_METADATA','all',()=>write(dir,'scanner.json',scannerInfo({reference:SCANNER,localImageId:scanner.Id,version:VERSION,database})));
    for(const image of images) {
      const c=image.component, id=image.localImageId;
      const args=[...fixed,'image','--image-src','docker','--skip-db-update','--timeout','15m','--ignorefile','/dev/null'];
      const scan=(stage,name,opts)=>step(stage,c,()=>run([...args,...opts,'--output',`/private/${name}`,id],true));
      scan('VULN_SCAN',`v-${c}.json`,['--scanners','vuln','--severity','HIGH,CRITICAL','--list-all-pkgs','--exit-code','0','--format','json']);
      const v=step('VULN_REPORT',c,()=>safeVulnerabilities(json(raw,`v-${c}.json`),id));
      scan('SECRET_SCAN',`s-${c}.json`,['--scanners','secret','--image-config-scanners','secret','--exit-code','0','--format','json']);
      const s=step('SECRET_REPORT',c,()=>safeSecrets(json(raw,`s-${c}.json`),id));
      scan('SBOM_SCAN',`b-${c}.json`,['--format','cyclonedx']);
      const b=step('SBOM_REPORT',c,()=>{const report=json(raw,`b-${c}.json`);verifySBOM(report,id);return report;});
      step('WRITE_EVIDENCE',c,()=>{write(dir,`image-${c}.json`,image);write(dir,`trivy-${c}.json`,v);write(dir,`secrets-${c}.json`,s);write(dir,`sbom-${c}.cdx.json`,b);});
    }
    return step('FINALIZE','all',()=>finalize(dir,env,commit));
  } finally {step('CLEANUP','all',()=>fs.rmSync(raw,{recursive:true,force:true}));}
}
module.exports={safeStage,context,validateImage,safeVulnerabilities,safeSecrets,verifySBOM,assess,finalize,verify,collect,FILES};
if(require.main===module) {
  try {
    const mode=process.argv[2];
    check(['collect','verify'].includes(mode),'Invalid release command');
    const m=mode==='collect'?collect():safeStage('VERIFY','all',()=>verify(process.env.RELEASE_ARTIFACT_DIR,process.env,verifySource(process.env.REQUESTED_SHA)));
    console.log(`PASS: ${m.evidenceCollection}; ${m.policyStatus}; HIGH=${m.totals.high}; CRITICAL=${m.totals.critical}; SECRETS=${m.totals.secretFindings}; DEPLOYMENT_DISABLED`);
  } catch {
    // Never print raw scanner errors, output, or untrusted report content.
    console.error('Release evidence collection or verification failed; no release eligibility granted.');process.exitCode=1;
  }
}
