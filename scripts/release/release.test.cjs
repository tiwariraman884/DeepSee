'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {COMPONENTS,PROJECT,SCANNER,plan}=require('./inventory.cjs');
const {safeVulnerabilities,safeSecrets,verifySBOM,finalize,verify,collect}=require('./release.cjs');
const sha='c'.repeat(40), pin='sha256:'+'b'.repeat(64), scannerId='sha256:'+'f'.repeat(64);
const imageId=c=>'sha256:'+crypto.createHash('sha256').update(c).digest('hex');
const env={REQUESTED_SHA:sha,REQUESTED_DRY_RUN:'true',REQUESTED_ENVIRONMENT:'staging',GITHUB_RUN_ID:'123',GITHUB_RUN_ATTEMPT:'1'};
function temp(t){const d=fs.mkdtempSync(path.join(os.tmpdir(),'deepsea-policy-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d;}
function config(){return {name:PROJECT,services:Object.fromEntries(COMPONENTS.map(([c,s,o])=>[s,o==='build'?{build:{context:'.',dockerfile:`${c}/Dockerfile`}}:{image:`example/${c}:16@${pin}`}]))};}
function inspect(e){return [{Id:imageId(e.component),Size:12345,Config:{User:'node'},RepoDigests:e.origin==='pull'?[e.configuredReference]:[]}];}
function put(dir,name,value){fs.writeFileSync(path.join(dir,name),JSON.stringify(value));}
function get(dir,name){return JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'));}
function finding(severity){return {VulnerabilityID:'CVE-FIXTURE',PkgName:'fixture',InstalledVersion:'1',FixedVersion:'2',Severity:severity};}
function raw(id,results){return {SchemaVersion:2,ArtifactType:'container_image',Metadata:{ImageID:id,ImageConfig:{Env:['KEY=DO-NOT-UPLOAD-FIXTURE']}},Results:results};}
function vuln(id,findings=[]){return raw(id,[{Target:'fixture',Packages:[{Name:'fixture'}],Vulnerabilities:findings}]);}
function secret(id,count=0){return raw(id,count?[{Target:'private-fixture',Secrets:Array.from({length:count},()=>({RuleID:'fixture',Match:'DO-NOT-UPLOAD-FIXTURE',Code:{Lines:['DO-NOT-UPLOAD-FIXTURE']}}))}]:[]);}
function sbom(id){return {bomFormat:'CycloneDX',specVersion:'1.6',metadata:{component:{type:'container',properties:[{name:'aquasecurity:trivy:ImageID',value:id}]}},components:[{type:'library',name:'fixture'}]};}
function fixture(t){const d=temp(t);put(d,'scanner.json',{reference:SCANNER,localImageId:scannerId,version:'0.76.2',database:{Version:2,UpdatedAt:'2026-12-02T00:00:00Z'}});for(const e of plan(config())){const id=imageId(e.component);put(d,`image-${e.component}.json`,{...e,localImageId:id,registryDigests:e.origin==='pull'?[e.configuredReference]:[],sizeBytes:12345,runtimeUser:'node'});put(d,`trivy-${e.component}.json`,safeVulnerabilities(vuln(id),id));put(d,`secrets-${e.component}.json`,safeSecrets(secret(id),id));put(d,`sbom-${e.component}.cdx.json`,sbom(id));}return d;}
const backend=imageId('backend');
test('clean eight-image evidence passes policy but deployment stays disabled',t=>{const d=fixture(t),m=finalize(d,env,sha);assert.equal(m.images.length,8);assert.equal(m.releaseEligible,true);assert.equal(m.policyStatus,'RELEASE_PASSED');assert.equal(m.deploymentStatus,'DISABLED');assert.deepEqual(m.totals,{high:0,critical:0,secretFindings:0});assert.equal(fs.readdirSync(d).length,35);assert.deepEqual(verify(d,env,sha),m);});
for(const severity of ['HIGH','CRITICAL'])test(`${severity} finding blocks eligibility but preserves evidence`,t=>{const d=fixture(t);put(d,'trivy-backend.json',safeVulnerabilities(vuln(backend,[finding(severity)]),backend));const m=finalize(d,env,sha);assert.equal(m.policyStatus,'RELEASE_BLOCKED');assert.equal(m.evidenceComplete,true);assert.equal(m.releaseEligible,false);assert.equal(m.totals[severity.toLowerCase()],1);});
test('secret finding blocks release, raw credential never appears in summary',t=>{const d=fixture(t),s=safeSecrets(secret(backend,2),backend);assert.ok(!JSON.stringify(s).includes('DO-NOT-UPLOAD'));put(d,'secrets-backend.json',s);const m=finalize(d,env,sha);assert.equal(m.releaseEligible,false);assert.equal(m.totals.secretFindings,2);});
test('image config excluded from vulnerability evidence',()=>assert.ok(!JSON.stringify(safeVulnerabilities(vuln(backend),backend)).includes('DO-NOT-UPLOAD')));
test('Trivy omitted Results accepted only for successful identity-bound secret report',()=>{const r=secret(backend);delete r.Results;assert.equal(safeSecrets(r,backend).secretFindings,0);assert.throws(()=>safeSecrets({...r,Metadata:{}},backend),/identity/);});
test('malformed secret target rejected',()=>assert.throws(()=>safeSecrets(raw(backend,[{Secrets:{}}]),backend),/Malformed/));
test('malformed secret entry rejected',()=>assert.throws(()=>safeSecrets(raw(backend,[{Secrets:[{}]}]),backend),/Malformed/));
test('missing package analysis rejected',()=>assert.throws(()=>safeVulnerabilities(raw(backend,[{Target:'x'}]),backend),/package inventory/));
test('vulnerability report mismatched ID rejected',()=>assert.throws(()=>safeVulnerabilities(vuln(pin),backend),/identity/));
test('SBOM mismatched ID rejected',()=>assert.throws(()=>verifySBOM(sbom(pin),backend),/identity/));
test('empty SBOM rejected',()=>assert.throws(()=>verifySBOM({...sbom(backend),components:[]},backend),/empty/));
for(const f of ['trivy-backend.json','secrets-backend.json','sbom-backend.cdx.json','image-postgres.json'])test(`missing ${f} fails closed`,t=>{const d=fixture(t);fs.unlinkSync(path.join(d,f));assert.throws(()=>finalize(d,env,sha),/Missing/);});
test('unexpected raw report prevents finalization',t=>{const d=fixture(t);put(d,'raw-secret.json',secret(backend,1));assert.throws(()=>finalize(d,env,sha),/unexpected/);});
test('malformed JSON rejected',t=>{const d=fixture(t);fs.writeFileSync(path.join(d,'trivy-backend.json'),'{');assert.throws(()=>finalize(d,env,sha));});
test('extra secret fields rejected',t=>{const d=fixture(t);put(d,'secrets-backend.json',{...safeSecrets(secret(backend),backend),Match:'private'});assert.throws(()=>finalize(d,env,sha),/sanitized/);});
test('non dry run rejected',t=>assert.throws(()=>finalize(fixture(t),{...env,REQUESTED_DRY_RUN:'false'},sha),/context/));
test('invalid workflow context rejected',t=>assert.throws(()=>finalize(fixture(t),{...env,GITHUB_RUN_ID:''},sha),/identity/));
test('artifact changed after manifest rejected',t=>{const d=fixture(t);finalize(d,env,sha);fs.appendFileSync(path.join(d,'sbom-backend.cdx.json'),' ');assert.throws(()=>verify(d,env,sha),/checksum/);});
test('tampered manifest with recomputed checksum still rejected',t=>{const d=fixture(t);finalize(d,env,sha);const m=get(d,'release-manifest.json');m.totals.high=999;put(d,'release-manifest.json',m);const sums=get(d,'SHA256SUMS.json');sums.find(x=>x.file==='release-manifest.json').sha256=crypto.createHash('sha256').update(fs.readFileSync(path.join(d,'release-manifest.json'))).digest('hex');put(d,'SHA256SUMS.json',sums);assert.throws(()=>verify(d,env,sha),/consistency/);});
test('incorrect expected source rejected by verifier',t=>{const d=fixture(t);finalize(d,env,sha);assert.throws(()=>verify(d,{...env,REQUESTED_SHA:'d'.repeat(40)},'d'.repeat(40)),/consistency/);});
test('changed upstream pin metadata rejected',t=>{const d=fixture(t),i=get(d,'image-postgres.json');i.registryDigests=[];put(d,'image-postgres.json',i);assert.throws(()=>finalize(d,env,sha),/Pinned/);});
function orchestrate(t,fail=false){const root=temp(t),old=process.cwd();const git=(...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');git('config','commit.gpgsign','false');git('commit','--allow-empty','-qm','fixture');const commit=git('rev-parse','HEAD');git('update-ref','refs/remotes/origin/main',commit);const dir=path.join(root,'deepsea-release'),cache=path.join(root,'deepsea-trivy-cache'),priv=path.join(root,'deepsea-private-scans'),entries=plan(config()),calls=[];
const run=(a,capture)=>{calls.push(a);if(a[0]==='compose')return a.includes('config')?JSON.stringify(config()):'';if(a[0]==='image'){const e=entries.find(e=>e.localReference===a[2]);return JSON.stringify(e?inspect(e):[{Id:scannerId}]);}if(a.includes('--download-db-only')){fs.mkdirSync(path.join(cache,'db'));put(path.join(cache,'db'),'metadata.json',{Version:2,UpdatedAt:'2026-12-02T00:00:00Z'});return '';}if(a.includes('--version'))return 'Version: 0.76.2\n';const output=a[a.indexOf('--output')+1],id=a.at(-1);assert.ok(capture);assert.ok(output.startsWith('/private/'));assert.ok(entries.some(e=>imageId(e.component)===id));assert.ok(a.includes(scannerId));assert.ok(a.includes('--skip-db-update'));if(fail&&a.includes('secret'))throw Error('simulated scanner failure');put(priv,path.basename(output),a.includes('cyclonedx')?sbom(id):a.includes('secret')?secret(id,id===backend?1:0):vuln(id));return '';};
try{process.chdir(root);const e={...env,REQUESTED_SHA:commit,RUNNER_TEMP:root,RELEASE_ARTIFACT_DIR:dir};if(fail){assert.throws(()=>collect(e,run),/simulated/);assert.ok(!fs.existsSync(path.join(dir,'release-manifest.json')));}else{const m=collect(e,run);assert.equal(m.policyStatus,'RELEASE_BLOCKED');assert.equal(m.totals.secretFindings,1);assert.equal(calls.filter(a=>a.includes('--output')).length,24);assert.equal(calls.filter(a=>a.includes('--download-db-only')).length,1);assert.ok(!calls.some(a=>a.includes('up')||a.includes('push')||a.includes('deploy')));for(const f of fs.readdirSync(dir))assert.ok(!fs.readFileSync(path.join(dir,f),'utf8').includes('DO-NOT-UPLOAD-FIXTURE'));}assert.ok(!fs.existsSync(priv));}finally{process.chdir(old);}}
test('mocked orchestration builds six, pulls two, scans exact IDs and removes raw evidence',t=>orchestrate(t));
test('mocked scanner failure produces no accepted manifest and cleans raw evidence',t=>orchestrate(t,true));
