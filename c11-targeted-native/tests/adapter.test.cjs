const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createRequire}=require('node:module');
const {capture,ownDocument,readVersion,sha}=require('../src/adapter.cjs');
const {chromium}=createRequire(path.resolve(process.env.C11_PLAYWRIGHT_CHECKOUT,'package.json'))('playwright');
let browser;
let fixture;
test.before(async()=>{
  browser=await chromium.launch({executablePath:process.env.C11_CHROMIUM});
  fixture=await fs.readFile(path.join(__dirname,'contract-fixture.html'));
});
test.after(()=>browser?.close());
const freeze=()=>({buildSha256:sha(fixture),evidenceVersion:'Synthetic contract v1'});
function packet() {
  const sample=(role,n)=>({caseId:role+'-'+n,role,title:'Synthetic recording',trackId:String(n),
    sourceSha256:sha('audio '+n),version:{state:'verified',method:'synthetic fixture',evidence:'pilot'},
    artist:'Fictional reference',bpm:126,inputs:{energy:true,fit:true}});
  return {schema:2,round:1,synthetic:true,rubric:'C11-Rev2',
    references:[sample('reference',1),sample('reference',2)],
    rows:[sample('heldOut',3),sample('heldOut',4)]};
}
const manifest=data=>({...data,digest:sha(JSON.stringify(data))});
test('C10 exact UI is reachable but is ineligible as an unversioned real candidate',async t=>{
  const prior=await fs.readFile(process.env.C11_C10_HTML);
  assert.equal(sha(prior),'722a35ef109367c535164351948c2b8767f4840bfa6752dccbc2771b305d8a28');
  await ownDocument(browser,prior,async page=>{
    assert.equal(await page.locator('#studioInsightSummary').count(),1);
    await assert.rejects(readVersion(page),/contract is absent/);
  });
  t.diagnostic('Exact accepted C10 rendered DOM inspected and rejected by the evidence-version gate.');
});
test('freeze rejects changed bytes and a changed observed version',async()=>{
  await assert.rejects(capture(browser,fixture,{manifest:manifest(packet()),
    freeze:{...freeze(),buildSha256:sha('wrong bytes')}},{synthetic:true}),/bytes changed/);
  await assert.rejects(capture(browser,fixture,{manifest:manifest(packet()),
    freeze:{...freeze(),evidenceVersion:'other-version'}},{synthetic:true}),/profile evidence version/);
});
test('candidate isolation rejects contamination and forged manifest digests',async()=>{
  for(const role of ['development','reserve','supplement','heldOut']){
    const p=packet();
    if(role==='supplement')p.references[0].role=role;
    else if(role==='heldOut')p.references[0].sourceSha256=p.rows[0].sourceSha256;
    else p.rows[0].role=role;
    await assert.rejects(capture(browser,fixture,{manifest:manifest(p),freeze:freeze()},{synthetic:true}),/independent reference|active round/);
  }
  const p=manifest(packet());p.rows[0].bpm=130;
  await assert.rejects(capture(browser,fixture,{manifest:p,freeze:freeze()},{synthetic:true}),/sealed content/);
});
test('captured cards, rating changes and transcript come from the actual DOM',async()=>{
  const p=packet(), m=manifest(p);
  const saved=await capture(browser,fixture,{manifest:m,freeze:freeze()},{synthetic:true});
  assert.equal(saved.capture.loadedSha256,sha(fixture));
  assert.deepEqual(saved.profile.references,['reference-1','reference-2']);
  assert.deepEqual(saved.rows.map(x=>[x.energy.value,x.fit.value]),[[5,'strong'],[6,'plausible']]);
  assert.ok(saved.observations.every(x=>x.ratingControl.passed&&x.inputReceipt.profileSha256===sha(JSON.stringify(saved.profile.profile))));
  assert.equal(saved.capture.transcriptSha256,sha(JSON.stringify({
    rows:saved.rows,ratingControls:saved.ratingControls,observations:saved.observations,profile:saved.profile})));
});
test('a resource attempt inside the isolated candidate fails capture without network access',async()=>{
  const unsafe=Buffer.from(fixture.toString().replace('</script>',
    "fetch('https://outside.invalid/diagnostic').catch(()=>{});</script>"));
  await assert.rejects(ownDocument(browser,unsafe,readVersion),/external resource/);
});
