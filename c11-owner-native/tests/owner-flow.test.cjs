'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {test}=require('node:test');

const bundle=path.resolve(process.env.C11_OWNER_PACKAGE);
const {chromium}=require(path.join(bundle,'node_modules','playwright'));
const {openEvaluation,candidateSha}=require(path.join(bundle,'src','owner-runtime.cjs'));
const {listenHub}=require(path.join(bundle,'src','owner-hub.cjs'));
const chrome=process.env.C11_CHROMIUM;
const pilot=path.join(bundle,'pilot');
const mode={mode:'synthetic-rehearsal'};
const opts={root:bundle,chromium,executablePath:chrome,headless:true};
const launch={executablePath:chrome};
const browserState=page=>page.evaluate(()=>session);
const radio=(page,name,value)=>page.locator('input[name="'+name+'"][value="'+value+'"]').check();
async function choose(page){
  await page.locator('#xml').setInputFiles(path.join(pilot,'Synthetic Collection.xml'));
  await page.locator('#folder').setInputFiles(path.join(pilot,'SyntheticAudio'));
  await page.locator('#begin').click();
}
async function fillBlind(page,n,partial=false){
  const id=await page.evaluate(()=>nextUnanswered());
  await page.locator('#excerpt').evaluate(element=>{element.muted=true;return element.play();});
  await page.waitForFunction(id=>labelStore(session).heard[id]===true,id);
  await radio(page,'energy',n%10+1);
  await radio(page,'energyConfidence','high');
  await radio(page,'fit',['strong','plausible','weak'][n%3]);
  await radio(page,'fitConfidence','high');
  await page.waitForFunction(id=>labelStore(session).labels[id]?.fitConfidence==='high',id);
  if(!partial) {
    await page.locator('#saveLabel').click();
    await page.waitForFunction(id=>labelStore(session).labels[id]?.completed===true,id);
  }
  return id;
}

test('the local bookmark launches a verified, durable synthetic evaluation with authentic scoring', {timeout:170000},async t=>{
  const base=await fs.mkdtemp(path.join(os.tmpdir(),'c11-owner-e2e-'));
  const normal=await chromium.launch(launch);
  let active, opening, opens=0;
  const hub=await listenHub(()=>{opens++;opening=openEvaluation({...opts,data:base,config:mode});return opening;},0);
  t.after(async()=>{await active?.close().catch(()=>{});await normal.close();await hub.close();await fs.rm(base,{force:true,recursive:true});});
  const browser=await normal.newPage();
  await browser.goto(hub.url);
  assert.equal(await browser.getByRole('heading',{name:'C11 Listening Review'}).count(),1);
  const nonce=await browser.locator('[name=nonce]').inputValue();
  const post=(headers,body)=>fetch(new URL('/open',hub.url),{method:'POST',headers,body,redirect:'manual'});
  assert.equal((await post({'content-type':'application/x-www-form-urlencoded',origin:'https://unrelated.invalid','sec-fetch-site':'cross-site'},'nonce='+nonce)).status,403);
  assert.equal((await post({'content-type':'application/x-www-form-urlencoded',origin:hub.url.slice(0,-1),'sec-fetch-site':'same-origin'},'nonce='+'0'.repeat(64))).status,403);
  assert.equal(opens,0);
  async function fromBookmark() {
    await browser.goto(hub.url);
    const posted=browser.waitForResponse(x=>x.request().method()==='POST'&&x.url()===new URL('/open',hub.url).href);
    await browser.getByRole('button',{name:'Open evaluation'}).click();
    const response=await posted;
    assert.equal(response.status(),303,JSON.stringify(await response.request().allHeaders()));
    assert.ok(opening);
    active=await opening;
    return active.page;
  }
  let page=await fromBookmark();
  assert.equal(active.counts.conflicting,1);
  await choose(page);
  await page.locator('#cancelPreparation').click();
  await page.getByRole('status').getByText('Sample check cancelled. No listening assignment was saved.').waitFor();
  assert.equal(await page.evaluate(()=>loadSession()),null);
  assert.equal(await page.evaluate(async()=>(await loadClips()).size),0);
  await page.locator('#begin').click();
  await page.getByRole('heading',{name:'Development listening'}).waitFor();
  const initial=await browserState(page), role={};
  for(const sample of initial.samples)role[sample.role]=(role[sample.role]||0)+1;
  assert.deepEqual(role,{reference:2,development:4,heldOut:12,reserve:12,supplement:6,reserveSupplement:6});
  assert.equal(new Set(initial.samples.map(x=>x.family)).size,initial.samples.length);
  assert.equal(new Set(initial.samples.map(x=>x.sourceSha256)).size,initial.samples.length);
  assert.equal(initial.samples.every(x=>x.version.method==='rights-cleared release asset'),true);
  assert.equal(initial.rejected['Independent version evidence conflicts with the selected audio'],1);
  assert.ok(initial.rejected['No independent exact-version corroboration']>=1);
  assert.equal(await page.locator('#reviewTools').isVisible(),false);
  const stopped=await fillBlind(page,0,true);
  await active.close();
  await browser.reload();
  await browser.getByText('Open the prepared local evaluation.').waitFor();
  page=await fromBookmark();
  assert.equal(opens,2);
  const resumed=(await browserState(page)).development.labels[stopped];
  assert.equal(resumed.fit,'strong');assert.equal(resumed.completed,undefined);
  await page.locator('#saveLabel').click();
  await page.waitForFunction(id=>session.development.labels[id].completed===true,stopped);
  for(let i=1;i<4;i++)await fillBlind(page,i);
  await page.locator('#lockDevelopment').click();
  await page.getByRole('heading',{name:'Listen and answer'}).waitFor();
  let i=0;
  while(await page.locator('#labelForm').count())await fillBlind(page,i++);
  while(await page.locator('#continueSample').count()){
    await page.locator('#continueSample').click();
    await fillBlind(page,i++);
  }
  await page.locator('#lock').click();
  await page.locator('#readback').waitFor({timeout:90000});
  const readback=await browserState(page);
  assert.equal(readback.bundle.buildSha256,candidateSha);
  assert.equal(readback.bundle.capture.loadedSha256,candidateSha);
  assert.equal(readback.bundle.ratingControls.every(x=>x.passed),true);
  assert.equal(readback.bundle.observations.length,readback.manifest.rows.length);
  assert.equal(readback.manifest.rows.some(row=>row.role==='reserve'),false);
  assert.doesNotMatch(JSON.stringify(readback.manifest),/"(?:labels|heard|excerpt|location|relative|review)"/);
  while(await page.locator('#readback').count()){
    const id=await page.evaluate(()=>nextReadback());
    await radio(page,'energyUse',4);await radio(page,'fitUse',5);await radio(page,'certainty','clear');
    await page.locator('#saveReview').click();
    await page.waitForFunction(id=>session.review[id]?.completed===true,id);
  }
  await page.locator('#finish').click();
  await page.getByText('Review report prepared locally.',{exact:true}).waitFor();
  const reports=await fs.readdir(active.reports);
  assert.equal(reports.length,1);
  const reportFile=path.join(active.reports,reports[0]);
  assert.equal((await fs.stat(reportFile)).mode&0o777,0o600);
  const report=JSON.parse(await fs.readFile(reportFile,'utf8'));
  assert.equal(report.scope,'generated rehearsal');
  assert.equal(report.aggregate.rubric,'C11-Rev2');
  assert.ok(!('labels' in report.aggregate));
  assert.match(report.audit.bundle.capture.method,/isolated rendered DOM/);
  assert.equal(active.outbound(),0);
  t.diagnostic(JSON.stringify({candidate:candidateSha,role,independentFixtureInventory:active.counts,
    cancelledNoState:true,browserRestartRecoveredPartialResponse:true,authenticReadbackRows:readback.bundle.observations.length,
    automaticLocalPrivateReport:true,zeroExternalRequests:true,syntheticOutcome:report.aggregate.outcome}));
});

test('an incomplete independent inventory blocks the owner-facing workflow before listening',{timeout:45000},async t=>{
  const data=await fs.mkdtemp(path.join(os.tmpdir(),'c11-owner-shortage-'));
  const registryPath=path.join(data,'only-seven.json');
  const registry=JSON.parse(await fs.readFile(path.join(pilot,'authorized-releases.json'),'utf8'));
  registry.records=registry.records.filter(row=>/recording (?:1[4-9]|2[0-3])$/.test(row.recordingId));
  await fs.writeFile(registryPath,JSON.stringify(registry));
  const active=await openEvaluation({...opts,data,config:{...mode,registryPath}});
  t.after(async()=>{await active.close();await fs.rm(data,{recursive:true,force:true});});
  await choose(active.page);
  await active.page.locator('#status.error').waitFor();
  const error=await active.page.locator('#status.error').textContent();
  assert.match(error,/Insufficient verified coverage for heldOut/);
  assert.equal(await active.page.locator('#excerpt').count(),0);
  assert.equal(await active.page.evaluate(()=>loadSession()),null);
  assert.equal(active.outbound(),0);
  t.diagnostic(error);
});

test('ordinary local file and Blob loads preserve bytes but do not enter the authentic observer',async t=>{
  const browser=await chromium.launch(launch);
  t.after(()=>browser.close());
  const page=await browser.newPage();
  const file=pathToFileURL(path.join(bundle,'C11_Candidate.html')).href;
  await page.goto(file);
  assert.equal(await page.locator('#c11-review-version').count(),0);
  const candidate=await fs.readFile(path.join(bundle,'C11_Candidate.html'),'utf8');
  const blob=await page.evaluate(bytes=>URL.createObjectURL(new Blob([bytes],{type:'text/html'})),candidate);
  await page.goto(blob);
  assert.equal(await page.locator('#c11-review-version').count(),0);
  t.diagnostic('Local file and Blob cannot supply the reserved HTTPS observer origin.');
});
