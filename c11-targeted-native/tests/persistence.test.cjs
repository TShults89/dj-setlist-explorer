const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {createRequire}=require('node:module');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

const {chromium}=createRequire(path.resolve(process.env.C11_PLAYWRIGHT_CHECKOUT,'package.json'))('playwright');
const html=path.join(__dirname,'../dist/C11_Local_Listening_Review.html');
const url=pathToFileURL(html).href;
const options={executablePath:process.env.C11_CHROMIUM,headless:true,offline:true};
test('a saved response and verified audio survive browser restart; the stale tab cannot overwrite them',{timeout:60000},async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'c11-persistent-pilot-'));
  let context;
  t.after(async()=>{await context?.close();await fs.rm(dir,{recursive:true,force:true});});
  context=await chromium.launchPersistentContext(dir,options);
  const page=context.pages()[0];
  await page.goto(url);
  await page.getByText('Ready for local preparation.',{exact:true}).waitFor();
  const all=await fs.readFile(path.join(__dirname,'pilot/Synthetic Collection.xml'),'utf8');
  const complete=all.replace(/<TRACK\s[^>]*>/g,track=>track.includes('AverageBpm=')?
    track:track.replace(/\s*\/?>$/,' AverageBpm="126" />'));
  await page.locator('#xml').setInputFiles({name:'Complete Synthetic Collection.xml',mimeType:'text/xml',buffer:Buffer.from(complete)});
  await page.locator('#folder').setInputFiles(path.join(__dirname,'pilot/SyntheticAudio'));
  await page.locator('#pilot').check();
  await page.locator('#begin').click();
  await page.locator('#labelForm, #status.error').first().waitFor({timeout:30000});
  assert.equal(await page.locator('#status.error').count(),0,await page.locator('#status').textContent());
  const masked=await page.evaluate(()=>session.samples.filter(x=>x.inputLimitation).map(x=>({role:x.role,bpm:x.bpm,original:x.originalBpm})));
  assert.equal(masked.length,4);
  assert.equal(masked.filter(x=>x.role==='heldOut').length,2);
  assert.equal(masked.filter(x=>x.role==='reserve').length,2);
  assert.ok(masked.every(x=>x.bpm===null&&Number.isFinite(x.original)));

  const stale=await context.newPage();
  await stale.goto(url);
  await stale.getByText('Local session recovered.',{exact:true}).waitFor();
  await page.locator('input[name=energy][value="6"]').check();
  await page.getByText('Response saved locally.',{exact:true}).waitFor();
  await stale.locator('input[name=energy][value="9"]').check();
  await stale.getByText(/Another window saved newer answers/).waitFor();
  const before=await page.evaluate(()=>({revision:session.revision,order:session.order,labels:session.development.labels,
    expectedAudio:session.samples.map(({caseId,excerptSha256})=>[caseId,excerptSha256])}));
  await context.close();
  context=await chromium.launchPersistentContext(dir,options);
  const reopened=context.pages()[0];
  const outbound=[];
  await context.route(/^https?:\/\//,route=>{outbound.push(route.request().url());return route.abort();});
  await reopened.goto(url);
  await reopened.getByText('Local session recovered.',{exact:true}).waitFor();
  assert.equal(await reopened.locator('input[name=energy][value="6"]').isChecked(),true);
  const after=await reopened.evaluate(async()=>({revision:session.revision,order:session.order,labels:session.development.labels,
    expectedAudio:await Promise.all(session.samples.map(async ({caseId})=>[caseId,await sha(clips.get(caseId).excerpt)]))}));
  assert.deepEqual(after,before);
  assert.deepEqual(outbound,[]);
  t.diagnostic(JSON.stringify({browser:context.browser()?.version()||'Chromium persistent context',
    utilitySha256:createHash('sha256').update(await fs.readFile(html)).digest('hex'),
    storedClipsVerified:after.expectedAudio.length,controlledOmissions:masked.length,staleWriteRejected:true,
    recoveredAnswer:6,fullProcessReopen:true,zeroOutbound:true}));
});
