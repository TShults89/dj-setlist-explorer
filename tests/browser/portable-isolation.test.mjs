import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';
let browser,url,temp,offline=true;
const engine=process.env.DJ_C01_ENGINE||'chromium';
const marker='C01-A-ONLY-SENTINEL';
const ready=p=>p.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
const exact=p=>p.evaluate(()=>JSON.stringify(payloadFromSession()));
const nav=(p,s)=>p.locator('.application-nav [data-application-screen="'+s+'"]').click();
before(async()=>{url=(await build()).href;temp=await mkdtemp(join(tmpdir(),'dj-c01-synthetic-'));const driver={chromium,firefox,webkit}[engine];if(!driver)throw Error('Unsupported C01 test engine');browser=await driver.launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 if(engine==='webkit'){
  // Some Linux WebKit bundles cannot navigate file:// with offline emulation.
  // Probe before application tests; both modes still block/assert HTTP(S).
  for(const mode of [true,false]){const c=await browser.newContext({offline:mode});await c.route(/^https?:\/\//,r=>r.abort());try{const p=await c.newPage();await p.goto(url);offline=mode;break;}catch(e){if(!mode)throw e;}finally{await c.close();}}
 }
});
after(async()=>{await browser?.close();await rm(temp,{recursive:true,force:true});});
async function open(t){const c=await browser.newContext({offline,acceptDownloads:true,viewport:{width:1050,height:800}}),requests=[],errors=[];c.setDefaultTimeout(20000);await c.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});c.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());});t.after(async()=>{await c.close();assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});const p=await c.newPage();await p.goto(url);await ready(p);return p;}
async function pause(p){await p.evaluate(()=>{autoSaveReady=false;clearTimeout(autoObserveTimer);clearTimeout(autoSaveTimer);});await p.waitForFunction(()=>!autoSaving);}
async function importTracks(p,tracks){await p.locator('#newXmlFile').setInputFiles({name:'synthetic-c01.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});await p.waitForFunction(n=>library.length===n&&!importBusy,tracks.length);await pause(p);}
async function prepareB(t,count){const p=await open(t);const tracks=makeCatalog(count);tracks[4].title='Synthetic B 夜 $& </script><img src="https://invalid.test/B" onerror="globalThis.c01Injected=true">';await importTracks(p,tracks);const text=await p.evaluate(async()=>{
 const draft=makeBuildDraft('new');Object.assign(draft.settings,{setName:'Synthetic B 夜',influence:0,preferredArtists:['Fictional Producer 01'],mustPlay:[{id:'1',placement:'opening',locked:true,slot:null},{id:'2',placement:'closing',locked:true,slot:null},{id:'3',placement:'middle',locked:false,slot:null}]});setBuildDraft(draft);if(!commitBuildDraft(draft))throw Error('B setup planner refused');
 const replacement=rankedReplacementCandidates(5)[0];if(!replacement||!changePin(5,replacement.track.id))throw Error('B setup swap refused');moveTrack(8,9);setTrackEnergy(playlist[6].id,'8');
 const pending=makeBuildDraft('edit');pending.settings.setName='Synthetic pending B direction';setBuildDraft(pending);
 return encodeProjectFile('Synthetic B',payloadFromSession());
 });await p.close();return text;}
async function openProject(p,text,name){await nav(p,'home');await p.locator('#projectFile').setInputFiles({name:name+'.djset',mimeType:'application/json',buffer:Buffer.from(text)});await p.waitForFunction(scope=>!projectBusy&&library[0]?.collectionId===scope,JSON.parse(text).payload.library[0].collectionId);await pause(p);}
async function populateA(p){
 await nav(p,'home');
 await p.locator('#homeContinue').click();await p.locator('[data-studio-select]').nth(8).click();await p.locator('#editorTrackMore').click();await p.keyboard.press('Escape');await p.locator('#editorSwap').click();await p.locator('#closeSwap').click();await p.locator('#editorAdd').click();await p.locator('#findTrack').fill(marker);await p.locator('#discoverCards').click();await p.keyboard.press('Escape');await nav(p,'insights');await nav(p,'home');
 await p.locator('#appStartNewSet').click();await p.locator('[data-build-open="buildArtists"]').click();await p.locator('#buildArtistSearch').fill(marker);await p.locator('[data-build-artist]').first().click();await p.locator('#buildArtists [data-build-close]').click();
 await p.locator('[data-build-open="buildTracks"]').click();await p.locator('#buildTrackSearch').fill(marker);await p.locator('[data-build-add-track="1"]').click();await p.locator('#buildTracks [data-build-close]').click();await nav(p,'home');
}
async function download(p,currentOnly,name){await nav(p,'home');await p.locator('[data-home-task="homeBackupsDialog"]').click();const selector=currentOnly?'#saveCurrentSetHtml':'#homeBackupsDialog [data-save-session]';if(currentOnly)await p.locator(selector).evaluate(e=>e.closest('details').open=true);const event=p.waitForEvent('download');await p.locator(selector).click();const path=join(temp,name+'.html');await(await event).saveAs(path);await p.keyboard.press('Escape');return{path,html:await readFile(path,'utf8')};}
async function reopenedEditable(p,file,expected){const q=await p.context().newPage();await q.goto(pathToFileURL(file.path).href);await ready(q);await pause(q);assert.equal(await exact(q),expected);assert.ok(await q.locator('#swapBackdrop').isHidden());assert.ok(await q.locator('#addBackdrop').isHidden());assert.equal(await q.locator('dialog[open]').count(),0);assert.equal(await q.evaluate(()=>!!globalThis.c01Injected),false);
 await q.locator('#homeContinue').click();await q.locator('[data-studio-select]').nth(8).click();await q.locator('#editorSwap').click();await q.locator('#swapResults [data-use-track]:not([disabled])').first().click();assert.notEqual(await exact(q),expected);await q.locator('#undoOrder').click();assert.equal(await exact(q),expected);
 await q.locator('[data-studio-select]').nth(8).click();await q.locator('#editorMove').click();await q.keyboard.press('Escape');assert.equal(await q.evaluate(()=>document.activeElement.id),'editorMove');
 const again=await download(q,false,'reopened-'+file.path.split('/').pop());const {importUndo,...working}=JSON.parse(expected);assert.ok(!JSON.stringify(working).includes(marker));const inspected=importUndo?await q.evaluate(html=>{const doc=new DOMParser().parseFromString(html,'text/html');doc.getElementById('sessionData').textContent='';return doc.documentElement.outerHTML;},again.html):again.html;assert.ok(!inspected.includes(marker),'Re-export retains isolation outside intentional payload');const program=await q.locator('#appLogic').textContent();assert.equal(await q.evaluate(html=>new DOMParser().parseFromString(html,'text/html').getElementById('appLogic').textContent,again.html),program,'Executable source stays immutable over saved generations');await q.close();}
for(const count of [3206,10000])test('portable HTML isolates every stale A surface across A→B→A→B with '+count+' tracks',async t=>{
 const bText=await prepareB(t,count),p=await open(t);await importTracks(p,makeCatalog(count).map(track=>({...track,title:marker+' 夜 $& '+track.title,artist:marker+' Artist',label:marker+' Label'})));await populateA(p);
 const aText=await p.evaluate(()=>encodeProjectFile('Synthetic A',payloadFromSession()));
 for(let round=0;round<2;round++){
  if(round){await openProject(p,aText,'synthetic-A');await populateA(p);}
  await openProject(p,bText,'synthetic-B');const before=await exact(p),current=await p.evaluate(()=>JSON.stringify(currentSetBackupPayload()));assert.ok(!before.includes(marker));assert.ok(!await p.evaluate(()=>csv().includes('C01-A-ONLY-SENTINEL')));assert.ok(!await p.evaluate(async()=> (await encodeProjectFile('Synthetic B',payloadFromSession())).includes('C01-A-ONLY-SENTINEL')));
  const files=[];for(const currentOnly of [false,true]){const file=await download(p,currentOnly,'B-'+count+'-'+round+'-'+currentOnly);files.push(file);assert.equal(await exact(p),before);await reopenedEditable(p,file,currentOnly?current:before);}
  const leaks=files.map(f=>({name:f.path,hasPriorMetadata:f.html.includes(marker)}));t.diagnostic(JSON.stringify(leaks));assert.deepEqual(leaks.map(f=>f.hasPriorMetadata),[false,false],'Neither full nor current-only bytes may retain A outside payload (B has no Import Undo)');
 }
});
test('portable HTML excludes arbitrary live attributes, injected DOM and changed executable-node text',async t=>{
 const p=await open(t);await importTracks(p,makeCatalog(80));const before=await exact(p);await p.evaluate(()=>{document.documentElement.dataset.transient='C01-A-ONLY-SENTINEL';const node=document.createElement('script');node.type='application/json';node.textContent='C01-A-ONLY-SENTINEL';document.body.append(node);document.getElementById('appLogic').textContent+='\n/* C01-A-ONLY-SENTINEL runtime DOM comment */';});
 for(const currentOnly of [false,true]){const file=await download(p,currentOnly,'runtime-'+currentOnly);assert.ok(!file.html.includes(marker),'Untrusted live DOM never enters application shell');await reopenedEditable(p,file,currentOnly?await p.evaluate(()=>JSON.stringify(currentSetBackupPayload())):before);}
});
test('full backup intentionally retains one-step Import Undo while current-only omits it',async t=>{
 const p=await open(t);await importTracks(p,makeCatalog(80).map(t=>({...t,title:marker+' '+t.title})));await p.locator('[data-home-task="homeImportDialog"]').click();await p.locator('#xmlImportMode').selectOption('new');await importTracks(p,makeCatalog(80));await p.keyboard.press('Escape');const before=await exact(p);assert.ok(JSON.parse(before).importUndo);
 for(const currentOnly of [false,true]){const file=await download(p,currentOnly,'intentional-undo-'+currentOnly);const payload=await p.evaluate(html=>JSON.parse(new DOMParser().parseFromString(html,'text/html').getElementById('sessionData').textContent),file.html);if(currentOnly){assert.equal(payload.importUndo,null);assert.ok(!file.html.includes(marker));}else{assert.ok(payload.importUndo.library.every(t=>t.title.includes('C01-A-ONLY-SENTINEL')));const without=await p.evaluate(html=>{const doc=new DOMParser().parseFromString(html,'text/html');doc.getElementById('sessionData').textContent='';return doc.documentElement.outerHTML;},file.html);assert.ok(!without.includes(marker),'Intentional A exists only in the declared Import Undo payload');}await reopenedEditable(p,file,currentOnly?await p.evaluate(()=>JSON.stringify(currentSetBackupPayload())):before);}
});
