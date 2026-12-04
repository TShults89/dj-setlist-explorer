const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {createRequire}=require('node:module');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const os=require('node:os');
const {attachReviewer}=require('../src/adapter.cjs');

const root=path.resolve(__dirname,'..');
const production=process.env.C11_PRODUCTION_ARTIFACT;
const fixtures=path.join(__dirname,production?'production-pilot':'pilot');
const {chromium,firefox,webkit}=createRequire(path.resolve(process.env.C11_PLAYWRIGHT_CHECKOUT,'package.json'))('playwright');
const engine=process.env.C11_ENGINE||'chromium';
const html=path.join(root,'dist/C11_Local_Listening_Review.html');
const url=pathToFileURL(html).href;
const hash=b=>createHash('sha256').update(b).digest('hex');
const articles=['strong','plausible','weak'];
const results={engine,checks:[]};
const downloads=process.env.C11_PILOT_OUTPUT;
let browser, observer;
test.before(async()=>{
  browser=await {chromium,firefox,webkit}[engine].launch({executablePath:engine==='chromium'?process.env.C11_CHROMIUM:undefined});
  observer=engine==='chromium'?browser:await chromium.launch({executablePath:process.env.C11_CHROMIUM});
  results.browser=browser.version();
  results.candidateObserver='Chromium '+observer.version();
  results.htmlSha256=hash(await fs.readFile(html));
});
test.after(async()=>{
  if(observer!==browser)await observer?.close();
  await browser?.close();
  if(downloads)await fs.writeFile(downloads,JSON.stringify(results,null,2)+'\n');
});

async function storage(page) {
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('C11-private-listening-review-v2',1);
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const request=db.transaction('review').objectStore('review').get('current');
      request.onsuccess=()=>{db.close();resolve(request.result||null);};
      request.onerror=()=>reject(request.error);
    };
  }));
}
async function open(t) {
  const nativeOffline=engine!=='webkit';
  const context=await browser.newContext({offline:nativeOffline,acceptDownloads:true});
  const external=[], failures=[], security=[];
  await context.route(/^https?:\/\//,route=>{external.push(route.request().url());return route.abort();});
  const page=await context.newPage();
  let artifact=production||path.join(__dirname,'contract-fixture.html');
  await attachReviewer(observer,page,{utilityUrl:url,synthetic:true,artifact:()=>artifact});
  page.on('pageerror',error=>failures.push(error.message));
  await page.addInitScript(()=>document.addEventListener('securitypolicyviolation',event=>{
    window.violations=[...(window.violations||[]),event.effectiveDirective];
  }));
  await page.goto(url);
  await page.getByText('Ready for local preparation.',{exact:true}).waitFor();
  t.after(async()=>{
    security.push(...await page.evaluate(()=>window.violations||[]));
    await context.close();
    assert.deepEqual(external,[],'browser made no outbound HTTP(S) requests');
    assert.deepEqual(failures,[],'browser had no uncaught exceptions');
  });
  return {page,nativeOffline,external,security,setArtifact:next=>{artifact=next;}};
}
async function prepare(page) {
  await page.locator('#xml').setInputFiles(path.join(fixtures,'Synthetic Collection.xml'));
  await page.locator('#folder').setInputFiles(path.join(fixtures,'SyntheticAudio'));
  await page.locator('#pilot').check();
  await page.locator('#begin').click();
  await page.locator('#labelForm, #status.error').first().waitFor({timeout:45000});
  assert.equal(await page.locator('#status.error').count(),0,await page.locator('#status').textContent());
  const saved=await storage(page);
  assert.equal(saved.phase,'development');
  assert.equal(saved.synthetic,true);
  return saved;
}
function radio(page,name,value) {
  return page.locator(`input[name="${name}"][value="${value}"]`).check();
}
function expected(id) {
  const index=Number(id.split('-').at(-1));
  return {energy:2+index%8,fit:articles[index%3]};
}
async function play(page,id) {
  // Actual Web Audio clip playback. Mute the test context for the runner.
  await page.locator('#excerpt').evaluate(element=>{element.muted=true;return element.play();});
  await page.waitForFunction(id=>labelStore(session).heard[id]===true,id);
}
async function responses(page, id, unsure=false) {
  const value=expected(id);
  await radio(page,'energy',unsure?'unknown':value.energy);
  if(!unsure)await radio(page,'energyConfidence','high');
  await radio(page,'fit',unsure?'unknown':value.fit);
  if(!unsure)await radio(page,'fitConfidence','medium');
  await play(page,id);
  await page.locator('#saveLabel').click();
  await page.waitForFunction(id=>labelStore(session).labels[id]?.completed===true,id);
}
async function readback(page,id) {
  await radio(page,'energyUse',4);await radio(page,'fitUse',5);await radio(page,'certainty','clear');
  await page.locator('#saveReview').click();
  await page.waitForFunction(id=>session.review[id]?.completed===true,id);
}
async function download(page,id) {
  const pending=page.waitForEvent('download');
  await page.locator('#'+id).click();
  const receipt=await pending;
  return JSON.parse(await fs.readFile(await receipt.path(),'utf8'));
}
async function waitForCapture(page,selector) {
  await page.locator(selector).or(page.locator('#status.error')).first().waitFor({timeout:90000});
  const error=page.locator('#status.error');
  assert.equal(await error.count(),0,await error.count()?await error.textContent():undefined);
  await page.locator(selector).waitFor();
}
test('unsafe XML is rejected and CSP blocks network before any request',{timeout:35000},async t=>{
  const {page,nativeOffline,external}=await open(t);
  await page.locator('#xml').setInputFiles(path.join(fixtures,'Unsafe Declaration.xml'));
  await page.getByRole('status').getByText(/no external declarations/).waitFor();
  assert.equal(await page.locator('#begin').isDisabled(),true);
  assert.equal(await storage(page),null);
  assert.equal(await page.evaluate(async()=>{
    try {await fetch('https://outside.invalid/blocked');}catch {}
    return true;
  }),true);
  await page.waitForFunction(()=>window.violations?.includes('connect-src'));
  assert.deepEqual(external,[]);
  results.checks.push({name:'CSP and unsafe XML',nativeOffline,networkAttemptsRouted:external.length,
    blockedDirective:'connect-src',noSessionWritten:true});
});

async function revealTools(page) {
  if(!await page.locator('#reviewTools').evaluate(x=>x.open))await page.locator('#reviewTools > summary').click();
}
async function startHoldout(page,state,recheck=false) {
  assert.equal(state.order.length,4);
  assert.ok(state.order.every(id=>id.startsWith('development-')));
  for(const id of state.order)await responses(page,id);
  await page.locator('#lockDevelopment').click();
  await revealTools(page);
  if(recheck){
    const dev=await download(page,'developmentReceipt');
    assert.equal(Object.keys(dev.development.labels).length,4);
    assert.ok(dev.samples.every(row=>row.role==='development'));
    assert.doesNotMatch(JSON.stringify(dev),/heldOut-|reserve-|supplement-/);
  }
  await page.locator('#beginHeldOut').click();
  await page.getByRole('heading',{name:'Listen and answer'}).waitFor();
  return storage(page);
}
test('exact utility isolates development, validates partial reviews and archives full reserve history',{timeout:170000},async t=>{
  const {page,nativeOffline,external,setArtifact}=await open(t);
  const state=await prepare(page);
  const counts={};
  for(const row of state.samples)counts[row.role]=(counts[row.role]||0)+1;
  assert.deepEqual([counts.reference,counts.development,counts.heldOut,counts.reserve],[2,4,12,12]);
  assert.equal(new Set(state.samples.map(x=>x.family)).size,state.samples.length);
  assert.equal(new Set(state.samples.map(x=>x.sourceSha256)).size,state.samples.length);
  assert.ok(state.samples.every(x=>x.id.length===5&&x.excerptSha256.length===64));
  assert.equal(state.rejected['nonlocal or malformed location'],1);
  assert.equal(await page.locator('#captureCandidate, #manifest').count(),0);
  const held=await startHoldout(page,state,true);
  assert.equal(held.order.length,12);
  assert.equal(Object.keys(held.labels).length,0);
  for(const caseId of held.order)await responses(page,caseId);
  const next=await fs.mkdtemp(path.join(os.tmpdir(),'c11-frozen-test-'));
  t.after(()=>fs.rm(next,{recursive:true,force:true}));
  const fixture=production||path.join(__dirname,'contract-fixture.html');
  const variant=path.join(next,'contract-fixture-2.html');
  const contents=await fs.readFile(fixture,'utf8');
  await fs.writeFile(variant,production?contents+'\n<!-- independent synthetic changed-byte control -->\n':
    contents.replace('Synthetic contract v1','Synthetic contract v2'));
  setArtifact(variant);
  await page.locator('#lock').click();
  await page.getByRole('status').getByText(/Candidate bytes changed after freeze/).waitFor();
  const failed=await storage(page);
  assert.equal(failed.phase,'locked');
  assert.match(failed.captureAttempts[0].error,/Candidate bytes changed after freeze/);
  assert.equal(failed.bundle,null);
  setArtifact(fixture);
  await page.evaluate(()=>{
    const save=globalThis.c11CaptureCheckpoint;
    let first;
    globalThis.c11CaptureCheckpoint=async (id,event)=>{
      if(event.type==='case'){
        first??=event.observation.caseId;
        if(event.observation.caseId!==first) throw Error('Synthetic checkpoint interruption after the first rendered case');
      }
      return save(id,event);
    };
  });
  await revealTools(page);
  await page.locator('#captureCandidate').click();
  await page.getByRole('status').getByText(/Synthetic checkpoint interruption/).waitFor();
  const failedPartial=await storage(page), partial=failedPartial.captureAttempts[1];
  assert.equal(failedPartial.bundle,null);
  assert.equal(failedPartial.captureInProgress,null);
  assert.equal(partial.status,'failed');
  assert.equal(partial.profile.references.length,2);
  assert.equal(Object.keys(partial.observations).length,1);
  assert.ok(Object.values(partial.observations)[0].energy);
  assert.ok(Object.values(partial.observations)[0].fit);
  assert.ok(partial.manifest.rows.every(row=>row.role!=='reserve'));

  await page.reload();
  assert.deepEqual((await storage(page)).captureAttempts[1],partial);
  await page.evaluate(()=>{
    const save=globalThis.c11CaptureCheckpoint;
    globalThis.c11CaptureCheckpoint=async (id,event)=>{
      const saved=await save(id,event);
      if(event.type==='case')await new Promise(resolve=>{window.c11HoldCapture=resolve;});
      return saved;
    };
  });
  await revealTools(page);
  await page.locator('#captureCandidate').click();
  await page.waitForFunction(()=>Object.keys(session.captureInProgress?.observations||{}).length===1);
  const orphan=(await storage(page)).captureInProgress;
  assert.equal(Object.values(orphan.observations)[0].fit,undefined);
  await page.reload();
  await page.getByText('Local session recovered.',{exact:true}).waitFor();
  const interrupted=(await storage(page)).captureAttempts[2];
  assert.deepEqual(interrupted,{...orphan,status:'failed',error:'Capture was interrupted. Saved observations were retained.'});
  await revealTools(page);
  await page.locator('#captureCandidate').click();
  await waitForCapture(page,'#readback');
  const locked=await storage(page);
  const blind=JSON.stringify(locked.labels);
  assert.equal(Object.keys(locked.labels).length,12);
  const manifest=locked.manifest;
  assert.ok(manifest.rows.length>=12&&manifest.rows.length<=18);
  assert.ok(manifest.rows.every(row=>/^heldOut-|^supplement-/.test(row.caseId)));
  assert.ok(manifest.references.length===2&&manifest.references.every(x=>x.role==='reference'));
  assert.deepEqual(locked.bundle.profile.references,manifest.references.map(x=>x.caseId));
  assert.doesNotMatch(JSON.stringify(manifest),/"(?:labels|review|heard|location|relative|excerpt)"|file:\/\//);
  assert.equal(JSON.stringify(manifest).includes('reserve-'),false);
  assert.equal(locked.bundle.capture.loadedSha256,hash(await fs.readFile(fixture)));
  assert.equal(locked.bundle.observations.length,manifest.rows.length);
  assert.ok(locked.bundle.ratingControls.every(x=>x.passed),JSON.stringify(locked.bundle.ratingControls));
  await radio(page,'energyUse',4);
  await radio(page,'fitUse',5);
  await page.waitForFunction(id=>session.review[id]?.fitUse===5,held.order[0]);
  await page.reload();
  await page.locator('#readback').waitFor();
  assert.ok(await page.locator('input[name=energyUse][value="4"]').isChecked());
  assert.ok(await page.locator('input[name=fitUse][value="5"]').isChecked());
  await page.locator('#saveReview').click();
  await page.getByText(/Complete both usefulness questions/).waitFor();
  assert.equal((await storage(page)).review[held.order[0]].completed,undefined);
  assert.equal(JSON.stringify((await storage(page)).labels),blind);
  for(const caseId of held.order)await readback(page,caseId);
  await page.locator('#finish').click();
  const report=await download(page,'aggregate');
  if(production){
    assert.equal(locked.bundle.evidenceVersion,'C11 metadata evidence v1');
    assert.deepEqual(locked.bundle.profile.profile.profiles.map(p=>p.directCount),[2]);
    assert.ok(locked.bundle.observations.every((row,index)=>row.inputReceipt.trackId===manifest.rows[index].trackId));
    assert.ok(locked.bundle.rows.some(row=>row.energy.value===null&&row.fit.value===null));
    assert.ok(locked.bundle.rows.filter(row=>row.energy.value!==null).every(row=>row.energy.source==='metadata estimate'));
    assert.ok(locked.bundle.rows.every(row=>row.independentWording==='unreviewed'));
    assert.equal(report.gates.falseConfidence,'incomplete');
    assert.notEqual(report.outcome,'pass','synthetic controls cannot establish musical agreement');
  }else{
    assert.equal(report.outcome,'pass');
    assert.equal(report.fit.exact,10);
    assert.equal(report.energy.withinTwo,10);
  }
  assert.equal(report.mode,'synthetic pilot');
  assert.equal(report.handledLimits,4);
  assert.doesNotMatch(JSON.stringify(report),/file:\/\/|Fictional Producer|sourceSha256|heldOut-|Synthetic C11 Track/);
  const replay=await storage(page);
  assert.equal(JSON.stringify(replay.labels),blind);
  await revealTools(page);
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#reserve').click();
  await page.getByRole('heading',{name:'Fresh reserve is sealed'}).waitFor();
  await page.reload();
  await page.getByRole('heading',{name:'Fresh reserve is sealed'}).waitFor();
  await revealTools(page);
  const audit=await download(page,'privateReceipt');
  assert.deepEqual(audit.archived[0].bundle,replay.bundle);
  assert.deepEqual(audit.archived[0].manifest,JSON.parse(JSON.stringify(replay.manifest)));
  assert.deepEqual(audit.archived[0].freeze,replay.freeze);
  assert.deepEqual(audit.archived[0].review,replay.review);
  assert.deepEqual(audit.archived[0].captureAttempts,replay.captureAttempts);
  assert.equal(audit.archived[0].captureAttempts.length,4);
  assert.deepEqual(audit.archived[0].captureAttempts[0],failed.captureAttempts[0]);
  assert.deepEqual(audit.archived[0].captureAttempts[1],partial);
  assert.deepEqual(audit.archived[0].captureAttempts[2],interrupted);
  assert.equal(audit.archived[0].captureAttempts[3].transcriptSha256,replay.bundle.capture.transcriptSha256);
  assert.deepEqual(audit.archived[0].aggregate,report);
  assert.ok(audit.archived[0].details.energyErrors.length>0);
  setArtifact(variant);
  await page.locator('#beginReserve').click();
  await page.locator('#labelForm').waitFor();
  const reserve=await storage(page);
  assert.equal(reserve.round,2);assert.equal(reserve.bundle,null);
  assert.deepEqual(Object.keys(reserve.labels),[]);
  assert.ok(reserve.order.every(id=>!held.order.includes(id)&&id.startsWith('reserve-')));
  assert.equal(JSON.stringify(reserve.archived[0].labels),blind);
  if(downloads){
    assert.equal(audit.synthetic,true);
    await fs.writeFile(downloads.replace('.json','-synthetic-archive.json'),JSON.stringify(audit.archived[0],null,2)+'\n');
    await page.screenshot({path:downloads.replace('.json','-reserve.png')});
  }
  results.checks.push({name:'full browser pilot',nativeOffline,outbound:external.length,counts,
    matchingArtifactHash:locked.bundle.buildSha256,observedCases:locked.bundle.observations.length,report,
    reserveIndependent:true,partialResponseRecovered:true,completeHistoricalCaptureRetained:true,
    rejectedCaptureArchivedAfterReload:true});
});

test('insufficient owner evidence consumes only prescheduled supplements and still captures evidence',{timeout:160000},async t=>{
  const {page}=await open(t);
  const held=await startHoldout(page,await prepare(page));
  const additions=held.samples.filter(x=>x.role==='supplement');
  for(const id of held.order)await responses(page,id,true);
  for(const row of additions) {
    await page.locator('#continueSample').click();
    await responses(page,row.caseId,true);
  }
  await page.locator('#lock').click();
  await waitForCapture(page,'#aggregate');
  const report=await download(page,'aggregate');
  assert.equal(report.outcome,'insufficient evidence');
  assert.equal(report.excluded.fit['owner unsure'],12+additions.length);
  assert.equal((await storage(page)).bundle.rows.length,12+additions.length);
  results.checks.push({name:'insufficient owner evidence',primaryCount:12,supplements:additions.length,report});
});
