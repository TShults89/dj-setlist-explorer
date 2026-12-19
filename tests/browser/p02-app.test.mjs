import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import test from 'node:test';
import {chromium,firefox,webkit} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';

test('P02 exact Clean application binds both workflows and supplies only confirmed synthetic fixture outputs',async t=>{
 const engine=process.env.DJ_W5_PLAYLIST_ENGINE||'chromium';
 const browser=await {chromium,firefox,webkit}[engine].launch();
 t.after(()=>browser.close());
 const context=await browser.newContext({offline:engine!=='webkit',acceptDownloads:true});
 const requests=[],page=await context.newPage(),downloads=[];
 await context.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});
 page.on('download',x=>downloads.push(x));
 const html=await build(),artifactSha256=createHash('sha256').update(await readFile(html)).digest('hex');
 await page.goto(html.href);
 await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 const xml=await readFile(new URL('../fixtures/wave5/p02-synthetic.fixture.txt',import.meta.url));
 const assign=(id,bytes=xml)=>page.locator('#'+id).setInputFiles({name:'synthetic-fixture.xml',mimeType:'application/xml',buffer:Buffer.from(bytes)});
 const open=()=>page.locator('#openFixtureExport').click();
 const close=()=>page.locator('[data-fixture-close]').click();
 const home=()=>page.locator('.application-nav [data-application-screen="home"]').click();
 const verify=()=>page.locator('#fixtureReview').click();
 const status=()=>page.locator('#fixtureStatus').textContent();
 const order=()=>page.evaluate(()=>playlist.map(track=>track.id));
 await open();await assign('fixtureSource');
 await page.waitForFunction(()=>document.getElementById('fixtureStatus').textContent.startsWith('Source verified.'));
 await verify();
 assert.match(await status(),/Missing or stale working-set source binding/);
 assert.ok(await page.locator('#fixtureDownload').isDisabled());
 await page.locator('#fixtureArm').click();await close();
 await page.locator('[data-home-task="homeImportDialog"]').click();
 await assign('newXmlFile');
 await page.waitForFunction(()=>!importBusy&&library.length===25);
 await page.waitForFunction(()=>document.getElementById('fixtureStatus').textContent.includes('independent runtime source evidence'));
 await page.locator('#homeImportDialog [data-editor-close]').click();
 await page.locator('.application-nav [data-application-screen="editor"]').click();
 const generated=await order();
 await page.locator('[data-studio-select="'+generated[0]+'"]').first().click();
 await page.locator('#editorMove').click();
 await page.locator('#studioPosition').selectOption('4');
 await page.locator('#editorTrackDialog [data-editor-close]').click();
 const finalized=await order();
 assert.deepEqual(finalized,[...generated.slice(1,5),generated[0],...generated.slice(5)]);
 const refusal=await page.evaluate(async xml=>{
  const source=await fixtureExportSource(new File([xml],'fictional.xml'));
  const track=library.find(track=>track.id==='007'),sourceEntry=source.byId.get(track.id);
  const base={id:track.id,occurrence:'fictional-original',evidence:fixtureRecordingEvidence(track),location:sourceEntry.location};
  const rows=[base,{...base},{...base,occurrence:'changed-edition',evidence:'changed-edition'},
   {...base,occurrence:'changed-location',location:'file://localhost/synthetic/elsewhere.wav'},
   {...base,occurrence:'missing-id',id:'9999'},{...base,occurrence:'unresolved',refusal:'Original source occurrence is ambiguous.'}];
  const binding=playlistFixtureDecision(rows,source);
  sourceEntry.editionStatus='conflict';
  const conflictedVersion=playlistFixtureDecision([base],source)[0].reason;
  sourceEntry.editionStatus='credited';
  source.paths.set(sourceEntry.path,2);
  return {same:binding[0].reason,refused:binding.slice(1).map(row=>row.reason),conflictedVersion,
   ambiguousPath:playlistFixtureDecision([base],source)[0].reason};
 },xml.toString());
 assert.equal(refusal.same,'');
 assert.deepEqual(refusal.refused,['Ambiguous occurrence identity.','Changed or unresolved recording-version binding.',
  'Relocated source reference.','Missing exact source TrackID.','Original source occurrence is ambiguous.']);
 assert.match(refusal.ambiguousPath,/ambiguous local media reference/);
 assert.equal(refusal.conflictedVersion,'Changed or unresolved recording-version binding.');
 await home();await open();
 const working=()=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
 const productionBefore=await working();
 const out=process.env.DJ_W5_FIXTURE_OUTPUT;
 if(out)await mkdir(resolve(out),{recursive:true});
 const reports=[];
 async function reviewAndDownload(workflow,expected){
  for(const format of ['xml','m3u8']){
   await page.locator('#fixtureName').fill('Synthetic '+workflow);
   await page.locator('#fixtureFormat').selectOption(format);await verify();
   assert.match(await status(),new RegExp(expected.length+' ordered tracks · '+expected.length+' resolved · 0 blocked'));
   const entries=await page.locator('#fixtureRows li').allTextContents();
   assert.deepEqual(entries,expected.map(id=>'Source TrackID '+id+' · Resolved'));
   const waiting=page.waitForEvent('download');
   await page.locator('#fixtureDownload').click();
   const downloaded=await waiting;
   const path=await downloaded.path();
   if(out)await downloaded.saveAs(resolve(out,workflow+'.'+format));
   const content=await readFile(path);
   const projected=await page.evaluate(({format,text})=>{
    if(format==='m3u8')return text.trimEnd().split('\n').slice(1);
    const doc=new DOMParser().parseFromString(text,'application/xml');
    if(doc.querySelector('parsererror'))throw Error('Invalid XML output');
    return [...doc.querySelectorAll('PLAYLISTS TRACK')].map(node=>node.getAttribute('Key'));
   },{format,text:content.toString()});
   if(format==='xml')assert.deepEqual(projected,expected);
   else assert.equal(projected.length,expected.length);
   reports.push({workflow,format,count:expected.length,ids:expected,sha256:createHash('sha256').update(content).digest('hex')});
  }
 }
 async function verifyXmlNames(){
  const name=page.locator('#fixtureName'),download=page.locator('#fixtureDownload');
  const valid='Synthetic Écho & "mix" 🎵';
  await page.locator('#fixtureFormat').selectOption('xml');
  for(const codePoint of [0xFFFF,0xFFFE,0xD800,0xDFFF]){
   await name.fill(valid);
   await verify();
   assert.ok(await download.isEnabled());
   const previousDownloads=downloads.length;
   const exactInput=await name.evaluate((input,code)=>{
    input.value='Synthetic '+String.fromCharCode(code)+' name';
    input.dispatchEvent(new Event('input',{bubbles:true}));
    return input.value.charCodeAt('Synthetic '.length);
   },codePoint);
   assert.equal(exactInput,codePoint);
   assert.ok(await download.isDisabled(),'Editing the name invalidates the previous preview');
   await verify();
   assert.match(await status(),/Remove the invalid character.*XML playlist name/);
   assert.ok(await download.isDisabled(),'The invalid XML name cannot be downloaded');
   assert.equal(downloads.length,previousDownloads);
  }
  await name.fill(valid);
  await verify();
  const staleCount=downloads.length;
  await name.evaluate(input=>{input.value='Synthetic \uFFFF name';});
  await download.click();
  assert.match(await status(),/Remove the invalid character.*XML playlist name/);
  assert.ok(await download.isDisabled());
  assert.equal(downloads.length,staleCount);

  await name.fill(valid);
  await verify();
  const waiting=page.waitForEvent('download');
  await download.click();
  const content=await readFile(await (await waiting).path(),'utf8');
  const exportedName=await page.evaluate(text=>{
   const doc=new DOMParser().parseFromString(text,'application/xml');
   return doc.querySelector('parsererror')?null:doc.querySelector('NODE[KeyType]')?.getAttribute('Name');
  },content);
  assert.equal(exportedName,valid);
 }
 await reviewAndDownload('finalized',finalized);
 await verify();
 // A preview cannot survive a change in the underlying working order.
 await page.evaluate(()=>moveTrack(0,1));
 await page.locator('#fixtureDownload').click();
 assert.match(await status(),/Working order or source changed/);
 assert.equal(downloads.length,2);
 await page.evaluate(()=>undoManualEdit());
 assert.equal(await working(),productionBefore);
 await verifyXmlNames();
 await assign('fixtureSource',xml.toString().replace('/synthetic/','/synthetic/relocated/'));
 await page.waitForFunction(()=>document.getElementById('fixtureStatus').textContent.startsWith('Stale or unauthorized'));
 assert.ok(await page.locator('#fixtureDownload').isDisabled());
 for(const altered of [xml.toString().replace('Fictional Marais','Fictional Changed Remix'),'<DJ_PLAYLISTS/>']){
  await assign('fixtureSource',altered);
  await page.waitForFunction(()=>document.getElementById('fixtureStatus').textContent.startsWith('Stale or unauthorized'));
  assert.ok(await page.locator('#fixtureDownload').isDisabled());
 }
 await assign('fixtureSource');
 await page.waitForFunction(()=>document.getElementById('fixtureStatus').textContent.startsWith('Source verified.'));
 await close();await page.locator('#openPlaylistWorkspace').click();await assign('p01-source');
 await page.waitForFunction(()=>readPlaylistRevision()?.mode==='0');
 for(const mode of ['0','1']){
  if(mode==='1'){
   await page.locator('#p01-playlist').selectOption('1');
   await page.getByRole('button',{name:'Discard edits',exact:true}).click();
   await page.waitForFunction(()=>readPlaylistRevision()?.mode==='1');
  }
  for(const slot of [3,2])await page.getByRole('button',{name:'Move up revision row '+slot,exact:true}).click();
  if(mode==='0')await page.getByRole('button',{name:'Remove revision row 4',exact:true}).click();
  await page.locator('[data-playlist-close]').click();await open();
  await page.locator('#fixtureMode').selectOption('revision');
  await reviewAndDownload('revision-keytype-'+mode,['007','007','0007']);
  if(mode==='1')await verifyXmlNames();
  await close();await page.locator('#openPlaylistWorkspace').click();
 }
 assert.equal(await working(),productionBefore);
 assert.equal(downloads.length,8);
 assert.deepEqual(requests,[]);
 console.log(JSON.stringify({engine,artifactSha256,reports,refusal,xmlNameControls:{routes:['finalized','revision'],invalidCodePoints:['FFFF','FFFE','D800','DFFF'],validUnicodeRoundTrips:2,stalePreviewRefused:true},independentCapture:true,exactWorkingPayload:true,zeroOutbound:true}));
});
