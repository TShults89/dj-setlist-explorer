const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {createRequire}=require('node:module');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=createRequire(path.resolve(process.env.C11_PLAYWRIGHT_CHECKOUT,'package.json'))('playwright');

test('Linux Chromium prepares and plays WAV excerpts from original synthetic MP3 files',{timeout:60000},async t=>{
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'c11-codec-pilot-'));
  let browser;
  t.after(async()=>{await browser?.close();await fs.rm(temp,{recursive:true,force:true});});
  const root=path.join(__dirname,'pilot');
  const base=path.join(temp,'SyntheticAudio');
  for(const side of ['Side A','Side B']){
    const target=path.join(base,side);
    await fs.mkdir(target,{recursive:true});
    for(const wav of await fs.readdir(path.join(root,'SyntheticAudio',side))){
      execFileSync('ffmpeg',['-nostdin','-v','error','-i',path.join(root,'SyntheticAudio',side,wav),
        '-c:a','libmp3lame',path.join(target,wav.replace('.wav','.mp3'))]);
    }
  }
  const xml=(await fs.readFile(path.join(root,'Synthetic Collection.xml'),'utf8')).replaceAll('.wav','.mp3');
  browser=await chromium.launch({executablePath:process.env.C11_CHROMIUM});
  const context=await browser.newContext({offline:true});
  const requests=[];
  await context.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
  const page=await context.newPage();
  const html=path.join(__dirname,'../dist/C11_Local_Listening_Review.html');
  await page.goto(pathToFileURL(html).href);
  await page.getByText('Ready for local preparation.',{exact:true}).waitFor();
  await page.locator('#xml').setInputFiles({name:'Synthetic MP3 Collection.xml',mimeType:'text/xml',buffer:Buffer.from(xml)});
  await page.locator('#folder').setInputFiles(base);
  await page.locator('#pilot').check();
  await page.locator('#begin').click();
  await page.locator('#labelForm, #status.error').first().waitFor({timeout:30000});
  assert.equal(await page.locator('#status.error').count(),0,await page.locator('#status').textContent());
  const result=await page.evaluate(()=>({samples:session.samples.length,mp3:session.samples.every(x=>x.relative.endsWith('.mp3')),
    measured:session.samples.every(s=>s.durationDecoded>2.9&&s.durationDecoded<3.2),first:nextUnanswered()}));
  assert.ok(result.samples>=30&&result.mp3&&result.measured);
  await page.locator('#excerpt').evaluate(node=>{node.muted=true;return node.play();});
  await page.waitForFunction(id=>labelStore(session).heard[id]===true,result.first);
  assert.deepEqual(requests,[]);
  t.diagnostic(JSON.stringify({browser:browser.version(),htmlSha256:createHash('sha256').update(await fs.readFile(html)).digest('hex'),
    syntheticMp3ClipsPrepared:result.samples,decodedDurationChecked:true,actualExcerptPlayed:true,zeroOutbound:true}));
});
