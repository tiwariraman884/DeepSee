'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {COMPONENTS,PROJECT,SCANNER,plan,inspectImage,ImageMetadataError}=require('./inventory.cjs');
const {safeStage,collect,verify}=require('./release.cjs');
const pin='sha256:'+'a'.repeat(64), wrong='sha256:'+'b'.repeat(64), scannerId='sha256:'+'f'.repeat(64);
const id=c=>'sha256:'+crypto.createHash('sha256').update(c).digest('hex');
const config={name:PROJECT,services:Object.fromEntries(COMPONENTS.map(([c,s,o])=>[s,o==='build'?{build:{context:'.',dockerfile:`${c}/Dockerfile`}}:{image:`example/${c}:16@${pin}`}]))};
const entries=plan(config), pg=entries.find(e=>e.component==='postgres'), back=entries[0];
const raw=e=>({Id:id(e.component),Size:100,Config:{},RepoDigests:e.origin==='pull'?[e.configuredReference]:[]});
const expectCode=(fn,code)=>assert.throws(fn,e=>e instanceof ImageMetadataError&&e.code===code);
test('API v1.52 omitted User normalizes to unset configured user',()=>assert.equal(inspectImage(pg,[raw(pg)]).runtimeUser,''));
test('explicit legacy empty and non-root user preserved',()=>{for(const User of ['', '70:70','node'])assert.equal(inspectImage(back,[{...raw(back),Config:{User}}]).runtimeUser,User);});
test('missing Config fails closed',()=>expectCode(()=>inspectImage(pg,[{...raw(pg),Config:undefined}]),'IMAGE_CONFIG'));
test('malformed Config array fails closed',()=>expectCode(()=>inspectImage(pg,[{...raw(pg),Config:[]}]),'IMAGE_CONFIG'));
test('null or numeric User rejected, not normalized',()=>{for(const User of [null,0,{}])expectCode(()=>inspectImage(pg,[{...raw(pg),Config:{User}}]),'IMAGE_USER');});
test('invalid local identity or size fails closed',()=>{expectCode(()=>inspectImage(back,[{...raw(back),Id:wrong.slice(1)}]),'IMAGE_ID');expectCode(()=>inspectImage(back,[{...raw(back),Size:0}]),'IMAGE_SIZE');});
test('exact pinned digest required even when descriptor or local ID matches',()=>expectCode(()=>inspectImage(pg,[{...raw(pg),Id:pin,Descriptor:{digest:pin},RepoDigests:[`example/postgres@${wrong}`]}]),'UPSTREAM_DIGEST_MISMATCH'));
test('missing/null RepoDigests tolerated only for built images',()=>{for(const RepoDigests of [undefined,null]){assert.deepEqual(inspectImage(back,[{...raw(back),RepoDigests}]).registryDigests,[]);expectCode(()=>inspectImage(pg,[{...raw(pg),RepoDigests}]),'UPSTREAM_DIGEST_MISMATCH');}});
test('malformed RepoDigests rejected',()=>{for(const RepoDigests of [false,'',0,[{}]])expectCode(()=>inspectImage(back,[{...raw(back),RepoDigests}]),'REPO_DIGESTS');});
test('diagnostics contain fixed stage component and code, no exception details',()=>{const logs=[];const err=Object.assign(new Error('SECRET_SENTINEL'),{status:1,stderr:'SECRET_SENTINEL',stdout:'SECRET_SENTINEL'});assert.throws(()=>safeStage('SECRET_SCAN','postgres',()=>{throw err;},x=>logs.push(x)),e=>e===err);assert.deepEqual(logs,['FPC040R1 stage=SECRET_SCAN component=postgres status=START','FPC040R1 stage=SECRET_SCAN component=postgres status=FAIL code=COMMAND_FAILED']);});
test('invalid diagnostic scope does not echo input',()=>{const logs=[];assert.throws(()=>safeStage('SECRET_SENTINEL','all',()=>{},x=>logs.push(x)));assert.deepEqual(logs,[]);});
test('malformed JSON diagnostic excludes report content',()=>{const logs=[];assert.throws(()=>safeStage('VULN_REPORT','backend',()=>JSON.parse('SECRET_SENTINEL'),x=>logs.push(x)));assert.equal(logs.at(-1),'FPC040R1 stage=VULN_REPORT component=backend status=FAIL code=JSON_INVALID');});
function orchestration(t,fault) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'deepsea-r1-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const old=process.cwd();
  const git=(...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');git('config','commit.gpgsign','false');git('commit','--allow-empty','-qm','fixture');const sha=git('rev-parse','HEAD');git('update-ref','refs/remotes/origin/main',sha);
  const dir=path.join(root,'deepsea-release'), priv=path.join(root,'deepsea-private-scans'), cache=path.join(root,'deepsea-trivy-cache'), logs=[], calls=[];
  const env={REQUESTED_SHA:sha,REQUESTED_DRY_RUN:'true',REQUESTED_ENVIRONMENT:'staging',GITHUB_RUN_ID:'123',GITHUB_RUN_ATTEMPT:'1',RUNNER_TEMP:root,RELEASE_ARTIFACT_DIR:dir};
  const write=(d,n,v)=>fs.writeFileSync(path.join(d,n),JSON.stringify(v));
  const run=(a,capture)=>{calls.push(a);if(a[0]==='compose')return a.includes('config')?JSON.stringify(config):'';if(a[0]==='image'){const e=entries.find(x=>x.localReference===a[2]);if(!e)return JSON.stringify([{Id:scannerId}]);const r=raw(e);if(fault==='pin'&&e===pg)r.RepoDigests=[];if(fault==='inspect'&&e===pg)throw Object.assign(new Error('SECRET_SENTINEL'),{status:1});return JSON.stringify([r]);}if(a.includes('--download-db-only')){if(fault==='db')throw Object.assign(new Error('SECRET_SENTINEL'),{status:1});fs.mkdirSync(path.join(cache,'db'));write(path.join(cache,'db'),'metadata.json',{Version:2,UpdatedAt:'2026-12-02T00:00:00Z'});return '';}if(a.includes('--version'))return 'Version: 0.76.2\n';assert.ok(capture);const output=a[a.indexOf('--output')+1],image=a.at(-1);const report={SchemaVersion:2,ArtifactType:'container_image',Metadata:{ImageID:image,ImageConfig:{Env:['SECRET_SENTINEL']}},Results:[]};if(a.includes('cyclonedx')){write(priv,path.basename(output),{bomFormat:'CycloneDX',specVersion:'1.6',metadata:{component:{type:'container',properties:[{name:'aquasecurity:trivy:ImageID',value:image}]}},components:[{type:'library',name:'fixture'}]});}else{if(a.includes('vuln'))report.Results=[{Target:'fixture',Packages:[{Name:'fixture'}],Vulnerabilities:image===id('backend')?[{VulnerabilityID:'CVE-FIXTURE',PkgName:'fixture',InstalledVersion:'1',Severity:'HIGH'}]:[]}];else if(fault==='secret')throw Object.assign(new Error('SECRET_SENTINEL'),{status:1});write(priv,path.basename(output),report);}return '';};
  try {process.chdir(root);if(fault){assert.throws(()=>collect(env,run,x=>logs.push(x)));assert.ok(!fs.existsSync(path.join(dir,'release-manifest.json')));switch(fault) {
      case 'pin':
        assert.ok(logs.some(x=>x.includes('stage=IMAGE_METADATA component=postgres status=FAIL code=UPSTREAM_DIGEST_MISMATCH')));
        break;
      case 'inspect':
        assert.ok(logs.some(x=>x.includes('stage=IMAGE_INSPECT component=postgres status=FAIL code=COMMAND_FAILED')));
        break;
      case 'db':
        assert.ok(logs.some(x=>x.includes('stage=SCANNER_DB_DOWNLOAD component=all status=FAIL code=COMMAND_FAILED')));
        break;
      case 'secret':
        assert.ok(logs.some(x=>x.includes('stage=SECRET_SCAN component=backend status=FAIL code=COMMAND_FAILED')));
        break;
      default:
        assert.fail('Unexpected fault scenario');
    }}else{const m=collect(env,run,x=>logs.push(x));assert.equal(m.images.length,8);assert.ok(m.images.every(x=>x.runtimeUser===''));assert.equal(m.policyStatus,'RELEASE_BLOCKED');assert.equal(m.deploymentStatus,'DISABLED');assert.equal(fs.readdirSync(dir).length,35);assert.deepEqual(verify(dir,env,sha),m);assert.equal(calls.filter(a=>a.includes('--output')).length,24);assert.ok(logs.includes('FPC040R1 stage=FINALIZE component=all status=PASS'));}assert.ok(!fs.existsSync(priv));assert.ok(!logs.join('\n').includes('SECRET_SENTINEL'));assert.ok(!calls.some(a=>a.includes('up')||a.includes('push')||a.includes('deploy')));}finally{process.chdir(old);}
}
test('mocked API v1.52 inventory completes 35 files and blocked policy',t=>orchestration(t));
for(const fault of ['pin','inspect','db','secret'])test(`mocked ${fault} failure logs safe boundary and denies evidence`,t=>orchestration(t,fault));
