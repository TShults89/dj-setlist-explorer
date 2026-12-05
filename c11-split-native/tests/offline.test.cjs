'use strict';
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const root=path.resolve(__dirname,'..'), owner=path.join(root,'..','c11-owner','package');
const {chromium}=require(path.join(owner,'node_modules','playwright'));
const {score,validateBundle}=require(path.join(owner,'src','logic.js'));
const {sha}=require(path.join(owner,'src','adapter.cjs'));
const exe=process.env.C11_CHROMIUM;
const read=async f=>JSON.parse(await fs.readFile(f,'utf8'));

async function open(dir,url,options={}) {
 const context=await chromium.launchPersistentContext(dir,{executablePath:exe,offline:true,acceptDownloads:true,...options});
 const page=context.pages()[0]; const calls=[],errors=[];
 await context.route(/^https?:/,route=>{calls.push(route.request().url());return route.abort();});
 page.on('pageerror',e=>errors.push(e.message));await page.goto(url);
 return {context,page,calls,errors};
}
async function answer(page,{index=0}={}){
 const next=page.locator('#next');
 const form=page.locator('#form');
 const id=await page.locator('#audio audio').getAttribute('id');
 const clip=id.slice(5);
 for(const [key,value] of [['energy',2+index%8],['energyConfidence','high'],['fit',['strong','plausible','weak'][index%3]],['fitConfidence','medium']]){
  await form.locator('input[name="'+key+'"][value="'+value+'"]').check();
 }
 await page.getByText('Response saved on this device.',{exact:true}).waitFor();
 await page.locator('#audio audio').evaluate(async audio=>{
  if(audio.readyState<1)await new Promise((resolve,reject)=>{audio.addEventListener('loadedmetadata',resolve,{once:true});audio.addEventListener('error',()=>reject(Error('Audio metadata failed')),{once:true});});
  if(!Number.isFinite(audio.duration)||audio.duration<=0)throw Error('Invalid clip duration');
  audio.currentTime=Math.max(0,audio.duration-.05);
  await audio.play();
 });
 await page.waitForFunction(id=>state.heard[id]===true,clip);
 await next.click();
 await page.waitForFunction(id=>!document.getElementById(id),id);
}

for(const mode of (process.env.C11_OFFLINE_MODE||'synthetic').split(',')){
 test('blind artifact, lock, release, and independent scoring on '+mode,{timeout:180000},async t=>{
  const base=path.join(root,'local',mode), url=pathToFileURL(path.join(base,'C11_Offline_Listening.html')).href;
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'c11-split-test-'));t.after(()=>fs.rm(tmp,{recursive:true,force:true}));
  const sessionDir=path.join(tmp,'chrome');
  let run=await open(sessionDir,url);
  t.after(()=>run.context?.close().catch(()=>{}));
  let {page}=run;
  await page.locator('#confirm').waitFor();
  const receipt=await read(path.join(base,'receipt.json'));
  const original=await read(path.join(base,'candidate-release.json'));
  const observed=JSON.parse(original.payload).bundle, manifest=await read(path.join(base,'capture-input.json'));
  const cohort=await read(path.join(base,'cohort.json'));
  const codes=await page.evaluate(()=>({keys:Object.keys(plan),roles:plan.cases.map(row=>row.role),id:plan.id,stored:!!state.release}));
  assert(!codes.stored&&!codes.roles.some(role=>role.startsWith('reserve')));
  assert(!codes.keys.some(key=>['ratings','observations','rows','profile','candidateRelease'].includes(key)));
  assert.equal(codes.id,receipt.planCommitment);
  const html=await fs.readFile(path.join(base,'C11_Offline_Listening.html'),'utf8');
  assert.equal(sha(html),receipt.artifactSha256);
  assert(!html.includes(observed.capture.transcriptSha256));
  const stageBefore=await page.evaluate(async envelope=>{
    try{await acceptRelease(new File([envelope],'candidate-release.json'));return 'accepted';}
    catch(error){return error.message;}
  },JSON.stringify(original));
  assert.match(stageBefore,/locked first/);
  assert.equal(await page.locator('#releaseFile').count(),0);
  await page.locator('#confirm').click();
  await page.locator('#form input[name="energy"][value="4"]').check();
  await page.getByText('Response saved on this device.',{exact:true}).waitFor();
  await page.locator('#next').click();
  await page.getByText('Complete both blind judgments and confidence choices.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>Object.values(state.development)[0].completed),undefined);
  await run.context.close();
  run=await open(sessionDir,url); page=run.page;
  await page.locator('#form').waitFor();
  assert(await page.locator('#form input[name="energy"][value="4"]').isChecked());
  for(let i=0;i<4;i++)await answer(page,{index:i});
  await page.locator('#startBlind').click();
  for(let i=0;i<12;i++)await answer(page,{index:i});
  for(let i=12;i<18;i++){
    if(!await page.locator('#more').isVisible())break;
    await page.locator('#more').click();await answer(page,{index:i});
  }
  await page.locator('#lock').click();
  await page.locator('#releaseFile').waitFor();
  const lock=await page.evaluate(()=>state.lock);
  assert.match(lock,/^[a-f0-9]{64}$/);
  const stale=await page.evaluate(async()=>{
    try{await durable({revision:1},0);return 'accepted';}catch(error){return error.message;}
  });
  assert.match(stale,/Could not save/);
  const altered={...original,payload:original.payload.replace(observed.evidenceVersion,'modified version')};
  await page.locator('#releaseFile').setInputFiles({name:'altered.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(altered))});
  await page.getByText('Candidate review signature could not be verified.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>state.release),null);
  const backupEvent=page.waitForEvent('download'); await page.locator('summary',{hasText:'Local recovery'}).click();
  await page.locator('#backup').click();const backup=await backupEvent;const backupPath=path.join(tmp,'response.json');await backup.saveAs(backupPath);
  const other=await open(path.join(tmp,'recovered'),url);
  t.after(()=>other.context.close());
  await other.page.locator('summary',{hasText:'Local recovery'}).click();
  await other.page.locator('#restore').setInputFiles(backupPath);
  await other.page.locator('#releaseFile').waitFor();
  assert.equal(await other.page.evaluate(()=>state.lock),lock);
  await page.locator('#releaseFile').setInputFiles(path.join(base,'candidate-release.json'));
  const phase=await page.waitForFunction(()=>['review','insufficient'].includes(state.phase)).then(x=>x.jsonValue());
  if(await page.locator('#readback').count())throw Error('Unexpected original UI');
  if(await page.locator('#cards p').count()){
    const input=page.locator('#form');
    const size=await page.evaluate(()=>state.order.length);
    for(let i=0;i<size;i++){
      await input.locator('[name="energyUse"][value="4"]').check();
      await input.locator('[name="fitUse"][value="4"]').check();
      if(i===0){
        await page.locator('#next').click();
        await page.getByText('Complete both usefulness questions and the wording check.',{exact:true}).waitFor();
        assert(!await page.evaluate(()=>Object.values(state.review)[0].completed));
      }
      await input.locator('[name="certainty"][value="clear"]').check();
      const card=await page.locator('#audio audio').getAttribute('id');
      await page.locator('#next').click();
      await page.waitForFunction(id=>!document.getElementById(id),card);
    }
    await page.locator('#finish').click();
  }
  await page.locator('#summary').waitFor();
  const result=await page.evaluate(()=>({snapshot:state,result:JSON.parse(document.getElementById('summary').textContent)}));
  assert.equal(result.snapshot.lock,lock);
  validateBundle(result.snapshot.release,manifest, {buildSha256:receipt.candidateSha256,evidenceVersion:receipt.evidenceVersion});
  const sample=result.snapshot.order.map(id=>cohort.samples.find(row=>row.caseId===id));
  const expected=score(sample,result.snapshot.labels,result.snapshot.review,observed,result.snapshot.adjudications).aggregate;
  assert.deepEqual(result.result,JSON.parse(JSON.stringify(expected)));
  assert.deepEqual(run.calls,[]);
  assert.deepEqual(run.errors,[]);
  assert.deepEqual(other.calls,[]);
  assert.deepEqual(other.errors,[]);
  t.diagnostic(JSON.stringify({mode,cases:sample.length,coverage:expected.gates.coverage,
   outcome:expected.outcome,source:observed.capture.method,verifiedRatingControls:observed.ratingControls.length,
   generatedQaAnswersOnly:true,noRequests:true,restoredPartial:true,lockedRecovery:true,alteredReleaseRejected:true,
   staleTransactionRejected:true,noReserveInListeningArtifact:true,externalNodeScoreMatched:true,phaseProof:phase}));
 });
}
