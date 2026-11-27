import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';
const engine=process.env.DJ_C04_ENGINE||'chromium';let browser,url,offline=true;
before(async()=>{
 url=process.env.DJ_C04_HTML?pathToFileURL(process.env.DJ_C04_HTML).href:(await build()).href;browser=await {chromium,firefox,webkit}[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 if(engine==='webkit')for(const mode of[true,false]){const c=await browser.newContext({offline:mode});await c.route(/^https?:\/\//,r=>r.abort());try{await(await c.newPage()).goto(url);offline=mode;break;}catch(e){if(!mode)throw e;}finally{await c.close();}}
});
after(async()=>await browser?.close());
const ready=p=>p.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
const exact=p=>p.evaluate(()=>JSON.stringify(payloadFromSession()));
async function same(p,expected,label){
 const actual=await exact(p);if(actual===expected)return;
 const diffs=[];function compare(a,b,path=''){if(diffs.length>12||JSON.stringify(a)===JSON.stringify(b))return;if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))compare(a[k],b[k],path+'.'+k);}else diffs.push({path,actual:JSON.stringify(a)?.slice(0,160),expected:JSON.stringify(b)?.slice(0,160)});}compare(JSON.parse(actual),JSON.parse(expected));
 assert.fail(label+': '+JSON.stringify(diffs));
}
const nav=(p,s)=>p.locator('.application-nav [data-application-screen="'+s+'"]').click();
async function open(t,size=80,{duplicate=false}={}){
 const c=await browser.newContext({offline,acceptDownloads:true,viewport:{width:1050,height:800}}),requests=[],errors=[];
 c.setDefaultTimeout(30000);await c.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});c.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());});
 t.after(async()=>{await c.close();assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});
 const p=await c.newPage();await p.goto(url);await ready(p);const items=makeCatalog(size);if(duplicate)Object.assign(items[4],{title:items[3].title,artist:items[3].artist,seconds:items[3].seconds});
 await p.locator('#newXmlFile').setInputFiles({name:'synthetic-C04.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(items))});await p.waitForFunction(n=>library.length===n&&!importBusy,size);
 await p.evaluate(()=>{autoSaveReady=false;clearTimeout(autoObserveTimer);clearTimeout(autoSaveTimer);});await p.waitForFunction(()=>!autoSaving);return {p,c};
}
async function manualKeep(p){
 await nav(p,'editor');await p.evaluate(()=>{const ids=library.slice(19,40).map(t=>t.id);ids[6]='4';if(!manualChange(ids,'Synthetic C04 starting order'))throw Error('Manual setup failed');});
 await p.locator('[data-studio-select="4"]').click();await p.locator('#editorProtection').click();await p.locator('#studioLock').selectOption('keep');await p.locator('#editorTrackDialog [data-editor-close]').click();
}
async function direction(p,entries=[['1','opening',true],['2','closing',true],['3','middle',false]]){
 await p.locator('#studioConfigure').click();await p.locator('#buildDuration').fill('60');await p.locator('#buildDuration').press('Tab');await p.locator('#buildProfile').selectOption('build');
 await requirements(p,entries);
}
async function requirements(p,entries){
 await p.locator('[data-build-open="buildTracks"]').click();
 for(const [id]of entries){await p.locator('#buildTrackSearch').fill('Synthetic Track '+id.padStart(5,'0'));await p.locator('[data-build-add-track="'+id+'"]').click();}
 await p.locator('#buildTracks [data-build-close]').click();
 for(const[id,placement,locked]of entries){await p.locator('[data-build-track="'+id+'"][data-placement-field="placement"]').selectOption(placement);if(locked)await p.locator('[data-build-track="'+id+'"][data-placement-field="locked"]').check();}
}
async function installTrace(p){await p.evaluate(()=>{
 window.c04Trace=[];window.c04Move=placeMovableSongs;window.c04Fit=fitMustPlayNeighbors;
 const snap=(stage,set,pins)=>c04Trace.push({stage,ids:set.map(t=>t.id),slots:[...pins.slots].map(([slot,v])=>({slot,id:v.track.id,mode:v.mode,mustPlay:!!v.pin.mustPlay})),soft:pins.softLocks.map(v=>v.id),optimize:optimizeSoftPositions});
 placeMovableSongs=(set,pins)=>{snap('before movement',set,pins);c04Move(set,pins);snap('after movement',set,pins);};
 fitMustPlayNeighbors=(set,pins,...rest)=>{snap('before neighbor fit',set,pins);c04Fit(set,pins,...rest);snap('after neighbor fit',set,pins);};
});}
async function protectedOutcome(p,required=['1','2','3','4']){
 const out=await p.evaluate(()=>({ids:playlist.map(t=>t.id),families:playlist.map(recordingKey),locks:cfg.locks,mp:cfg.mustPlay,diagnostics:selectionDiagnostics}));
 for(const id of required)assert.ok(out.ids.includes(id),'Missing protected identity '+id);assert.equal(out.ids[0],'1');assert.equal(out.ids.at(-1),'2');assert.equal(new Set(out.families).size,out.ids.length);assert.equal(out.locks.find(v=>v.id==='4').mode,'keep');return out;
}
for(const size of[3206,10000])test('C04 '+size+': real Apply & rebuild, Refresh and Re-roll retain ordinary Keep plus fixed endpoints and flexible Middle',{timeout:120000},async t=>{
 const {p}=await open(t,size);await manualKeep(p);await direction(p);await installTrace(p);
 const before=await exact(p),hash=await p.evaluate(()=>shaProjectData(JSON.stringify(payloadFromSession())));
 const witness=await p.evaluate(()=>{
  const ids=Array.from({length:17},(_,i)=>String(100+i));ids[0]='1';ids[5]='4';ids[8]='3';ids[16]='2';const byId=new Map(library.map(t=>[t.id,t]));
  return{ids,available:ids.every(id=>byId.has(id)),unique:new Set(ids.map(id=>recordingKey(byId.get(id)))).size===ids.length};
 });assert.ok(witness.available&&witness.unique);assert.equal(witness.ids.length,17);assert.equal(witness.ids[0],'1');assert.equal(witness.ids.at(-1),'2');assert.ok(witness.ids.includes('4')&&witness.ids[8]==='3');
 const start=Date.now();await p.locator('#buildGenerate').click();const error=await p.locator('#buildError').textContent();
 const proof=await p.evaluate(()=>({trace:c04Trace,ids:playlist.map(t=>t.id)}));t.diagnostic(JSON.stringify({engine,artifactSha256:createHash('sha256').update(await readFile(new URL(url))).digest('hex'),size,originalPayloadHash:hash,witness,applyMilliseconds:Date.now()-start,error,...proof,exactRollback:(await exact(p))===before}));
 assert.equal(error,'','A structurally feasible protected set must rebuild rather than roll back');let outcome=await protectedOutcome(p);assert.equal(outcome.ids.length,17);assert.ok(outcome.ids.indexOf('3')/(outcome.ids.length-1)>=.35&&outcome.ids.indexOf('3')/(outcome.ids.length-1)<=.65);
 for(const stage of proof.trace.filter(v=>v.stage==='before neighbor fit'||v.stage==='after neighbor fit'))for(const id of['1','2','3','4'])assert.ok(stage.slots.some(v=>v.id===id),'Reservation missing before/after fitting: '+id);
 const built=await exact(p);await p.locator('#refreshOrder').click();await p.waitForFunction(()=>!refreshBusy);assert.doesNotMatch(await p.locator('#refreshResultOrder').textContent(),/failed/i);await protectedOutcome(p);await p.locator('#undoOrder').click();assert.equal(await exact(p),built);
 await p.locator('#editorMore').click();await p.locator('[data-editor-command="reroll"]').click();await protectedOutcome(p);
});
test('C04 initial Generate followed by Keep and Edit Set Direction uses the real planner',async t=>{
 const {p}=await open(t,3206);await p.locator('#appStartNewSet').click();await p.locator('#buildDuration').fill('60');await p.locator('#buildDuration').press('Tab');await p.locator('#buildProfile').selectOption('build');
 await requirements(p,[['1','opening',true],['2','closing',true],['3','middle',false]]);await p.locator('#buildGenerate').click();assert.equal(await p.locator('#buildError').textContent(),'');
 const kept=await p.evaluate(()=>playlist.find(t=>!['1','2','3'].includes(t.id)).id);await p.locator('[data-studio-select="'+kept+'"]').click();await p.locator('#editorProtection').click();await p.locator('#studioLock').selectOption('keep');await p.locator('#editorTrackDialog [data-editor-close]').click();
 await p.locator('#studioConfigure').click();await p.locator('#buildDuration').fill('90');await p.locator('#buildDuration').press('Tab');await p.locator('#buildGenerate').click();assert.equal(await p.locator('#buildError').textContent(),'');
 const out=await p.evaluate(()=>({ids:playlist.map(t=>t.id),families:playlist.map(recordingKey),locks:cfg.locks}));for(const id of['1','2','3',kept])assert.ok(out.ids.includes(id));assert.equal(out.ids[0],'1');assert.equal(out.ids.at(-1),'2');assert.equal(new Set(out.families).size,out.ids.length);assert.equal(out.locks.find(v=>v.id===kept).mode,'keep');
});
test('C04 multiple ordinary Keeps and an exact manual pin coexist with fixed/flexible Must-Plays',async t=>{
 const {p}=await open(t);await manualKeep(p);
 await p.evaluate(()=>{for(const id of['27','28'])if(!setSongLock(id,'keep'))throw Error('Synthetic Keep setup failed');if(!setSongLock('30','position'))throw Error('Synthetic fixed setup failed');});
 const fixed=await p.evaluate(()=>({id:'30',at:playlist.findIndex(t=>t.id==='30')}));await direction(p);await p.locator('#buildGenerate').click();assert.equal(await p.locator('#buildError').textContent(),'');
 const out=await protectedOutcome(p,['1','2','3','4','27','28','30']);assert.equal(out.ids[fixed.at],fixed.id);
 await p.locator('#refreshOrder').click();await p.waitForFunction(()=>!refreshBusy);const refreshed=await protectedOutcome(p,['1','2','3','4','27','28','30']);assert.equal(refreshed.ids[fixed.at],fixed.id);
});
test('C04 genuine position/family/capacity conflicts reject atomically without weakening protections',async t=>{
 const {p}=await open(t,80,{duplicate:true});await manualKeep(p);await direction(p,[['1','opening',true],['2','opening',true],['3','middle',false]]);
 let before=await exact(p);await p.locator('#buildGenerate').click();assert.equal(await exact(p),before);assert.match(await p.locator('#buildError').textContent(),/Conflicting|locked slot/i);
 await p.locator('[data-build-track="2"][data-placement-field="placement"]').selectOption('closing');
 // The real picker can select an equivalent library entry to an ordinary Keep;
 // final generation must reject the cross-category recording conflict.
 await p.locator('[data-build-open="buildTracks"]').click();await p.locator('#buildTrackSearch').fill('TrackID:5');
 await p.locator('#buildTrackSearch').fill('5');await p.locator('[data-build-add-track="5"]').click();await p.locator('#buildTracks [data-build-close]').click();
 before=await exact(p);await p.locator('#buildGenerate').click();assert.equal(await exact(p),before);assert.match(await p.locator('#buildError').textContent(),/recording family/i);
 await p.evaluate(()=>{const d=cloneSessionValue(cfg.buildDraft);d.settings.mustPlay=Array.from({length:8},(_,i)=>({id:String(60+i),placement:'automatic',locked:false,slot:null}));d.settings.duration=30;d.settings.interval=5;setBuildDraft(d);});
 before=await exact(p);await p.locator('#buildGenerate').click();assert.equal(await exact(p),before);assert.match(await p.locator('#buildError').textContent(),/slots.*protected/i);
});
test('C04 a deliberately lost Keep is still rejected by the final assertion and exact rollback stays AutoSave-safe',async t=>{
 const {p}=await open(t);await manualKeep(p);await direction(p);const before=await exact(p),selected=await p.evaluate(()=>studioSelectedId);
 await p.evaluate(()=>{window.c04OriginalFit=fitMustPlayNeighbors;fitMustPlayNeighbors=(set,...args)=>{c04OriginalFit(set,...args);const index=set.findIndex(t=>t.id==='4');set[index]=library.find(t=>!set.some(v=>v.id===t.id));};});
 await p.locator('#buildGenerate').click();assert.equal(await exact(p),before);assert.equal(await p.evaluate(()=>studioSelectedId),selected);assert.match(await p.locator('#buildError').textContent(),/Protected song 4 would disappear/);
 await p.evaluate(()=>fitMustPlayNeighbors=c04OriginalFit);await durable(p,before);await p.locator('#buildGenerate').click();await protectedOutcome(p);
});
test('C04 crowded Middle has actionable placement feedback while every protected identity survives',async t=>{
 const {p}=await open(t,180);await manualKeep(p);
 await p.evaluate(()=>{const ids=playlist.map(t=>t.id);for(let i=6;i<=10;i++)ids[i]=String(80+i-6);ids[5]='4';if(!manualChange(ids,'Synthetic crowded middle'))throw Error('Crowded setup failed');for(const id of['80','81','82','83','84'])if(!setSongLock(id,'position'))throw Error('Fixed setup failed');});
 await direction(p);await p.locator('#buildGenerate').click();assert.equal(await p.locator('#buildError').textContent(),'');const out=await protectedOutcome(p,['1','2','3','4','80','81','82','83','84']);
 for(let i=6;i<=10;i++)assert.equal(out.ids[i],String(80+i-6));assert.ok(out.ids.indexOf('3')/(out.ids.length-1)<.35||out.ids.indexOf('3')/(out.ids.length-1)>.65);assert.match(out.diagnostics.join(' '),/outside Middle.*protected songs/i);assert.match(await p.locator('#notify').textContent(),/Free a nearby slot/i);
});
async function durable(p,expected){
 const out=await p.evaluate(async()=>{autoSaveReady=true;requestAutoSave();if(!await flushAutoSave(true))throw Error('Synthetic AutoSave failed: '+autoStatusCurrent.message);const payload=activeProject?(await readProject(activeProject.id)).payload:(await validateRecoveryRecord(await readRecoveryRecord(autoLastSaved.id))).payload;delete payload.integrity;return{payload:JSON.stringify(payload),status:autoStatusCurrent.state};});assert.equal(out.payload,expected);assert.equal(out.status,'saved');
}
test('C04 mixed protections survive named Save As/reopen, AutoSave, editable project and both portable HTML policies',{timeout:120000},async t=>{
 const {p,c}=await open(t,3206);await manualKeep(p);await direction(p);await p.locator('#buildGenerate').click();await protectedOutcome(p);
 const expected=await exact(p);await durable(p,expected);await p.locator('#editorSaveAs').click();await p.locator('#projectName').fill('Synthetic C04 protected project');await p.locator('#projectNameForm button[type="submit"]').click();await p.waitForFunction(()=>activeProject?.name==='Synthetic C04 protected project'&&!projectBusy);assert.equal(await exact(p),expected);
 await nav(p,'home');await p.getByRole('button',{name:'Open Synthetic C04 protected project',exact:true}).click();await p.waitForFunction(()=>!projectBusy);assert.equal(await exact(p),expected);
 const dir=await mkdtemp(join(tmpdir(),'dj-c04-synthetic-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 await nav(p,'home');let event=p.waitForEvent('download');await p.locator('#projectExport').click();const project=join(dir,'synthetic.djset');await(await event).saveAs(project);assert.ok((await readFile(project,'utf8')).startsWith('{'));
 const q=await c.newPage();await q.goto(url);await ready(q);await q.locator('#projectFile').setInputFiles(project);await q.waitForFunction(()=>activeProject&&library.length===3206&&!projectBusy);assert.equal(await exact(q),expected);await protectedOutcome(q);
 for(const currentOnly of[true,false]){
  const full=JSON.parse(expected);if(currentOnly){full.importUndo=null;full.session.history={manualUndo:[],lockUndo:[],swapUndo:[],lastFullRefresh:null,lastReflow:null,moveAssist:null};}
  event=p.waitForEvent('download');assert.equal(await p.evaluate(v=>downloadUpdatedHtml({currentOnly:v}),currentOnly),true);const target=join(dir,currentOnly?'synthetic-current.html':'synthetic-full.html');await(await event).saveAs(target);
  const reopened=await c.newPage();await reopened.goto(pathToFileURL(target).href);await ready(reopened);assert.equal(await exact(reopened),JSON.stringify(full));await protectedOutcome(reopened);await nav(reopened,'editor');
  const beforeMove=await reopened.evaluate(()=>({orders:manualUndo.map(v=>v.editOrder),latest:latestUndoAction()?.entry.editOrder,seq:editSequence}));
  await reopened.evaluate(()=>{const indices=playlist.flatMap((t,i)=>selectedLock(t.id)?[]:[i]);moveTrack(indices[0],indices[1]);});
  const afterMove=await reopened.evaluate(()=>({orders:manualUndo.map(v=>v.editOrder),latest:latestUndoAction()?.entry.editOrder,seq:editSequence}));
  await reopened.locator('#undoOrder').click();t.diagnostic(JSON.stringify({currentOnly,beforeMove,afterMove,afterUndo:await reopened.evaluate(()=>({orders:manualUndo.map(v=>v.editOrder),latest:latestUndoAction()?.entry.editOrder,seq:editSequence}))}));await same(reopened,JSON.stringify(full),'Exact portable move/Undo '+currentOnly);await reopened.close();
 }
});
test('C04 discarding pending direction changes never modifies the protected working set',async t=>{
 const {p}=await open(t);await manualKeep(p);await direction(p);await p.locator('#buildGenerate').click();await protectedOutcome(p);const expected=await exact(p);
 await p.locator('#studioConfigure').click();await p.locator('#buildDuration').fill('120');await p.locator('#buildDuration').press('Tab');await p.locator('[data-build-track="3"][data-placement-field="placement"]').selectOption('late');await p.locator('#buildDiscard').click();assert.equal(await exact(p),expected);await protectedOutcome(p);
});

// Reconcile the original Keep-before-Must-Play workflow with both merged U01
// corrections. Compare complete payloads, not just the current track order.
async function freeMove(p){
 const from=await p.evaluate(()=>playlist.findIndex((track,i)=>i>0&&i<playlist.length-2&&!selectedLock(track.id)&&!selectedLock(playlist[i+1].id)));
 assert.ok(from>=0,'The synthetic fixture must have a genuinely movable pair');
 const id=await p.evaluate(i=>playlist[i].id,from);await p.locator('[data-studio-select="'+id+'"]').click();await p.locator('#editorMove').click();await p.locator('#studioPosition').selectOption(String(from+1));await p.locator('#editorTrackDialog [data-editor-close]').click();
}
for(const size of[3206,10000])test('C04 reconciliation '+size+': full HTML reopen retains chronology, anchored restore and next older Undo',{timeout:120000},async t=>{
 const {p,c}=await open(t,size);await manualKeep(p);await direction(p);await p.locator('#buildGenerate').click();assert.equal(await p.locator('#buildError').textContent(),'');await protectedOutcome(p);
 const built=await exact(p);await freeMove(p);const moved=await exact(p);assert.notEqual(moved,built);
 await p.locator('#editorTrackMore').click();await p.locator('#reflowAroundMoved').click();await p.locator('#editorTrackDialog [data-editor-close]').click();const rebuilt=await exact(p);assert.ok(JSON.parse(rebuilt).session.history.lastReflow);assert.notEqual(rebuilt,moved);await protectedOutcome(p);
 await freeMove(p);const pending=await exact(p),history=JSON.parse(pending).session.history;assert.equal(history.lastReflow,null);assert.ok(history.manualUndo.at(-1).editLastReflow);
 await durable(p,pending);
 const dir=await mkdtemp(join(tmpdir(),'dj-c04-reconciled-'));t.after(()=>rm(dir,{recursive:true,force:true}));const download=p.waitForEvent('download');assert.equal(await p.evaluate(()=>downloadUpdatedHtml()),true);const file=join(dir,'Synthetic-mixed-history.html');await(await download).saveAs(file);
 for(const specialist of[true,false]){
  const q=await c.newPage();await q.goto(pathToFileURL(file).href);await ready(q);await q.evaluate(()=>{autoSaveReady=false;clearTimeout(autoObserveTimer);clearTimeout(autoSaveTimer);});await q.waitForFunction(()=>!autoSaving);await nav(q,'editor');await same(q,pending,'Reopened pending payload');
  const retainedOrder=await q.evaluate(()=>latestUndoAction().entry.editOrder);await freeMove(q);const newOrder=await q.evaluate(()=>latestUndoAction().entry.editOrder);assert.ok(newOrder>retainedOrder,'Reopened edit must have newer chronology');
  await q.locator('#undoOrder').click();await same(q,pending,'Undo of first new reopened edit retains all older history');
  await q.locator('#undoOrder').click();await same(q,rebuilt,'Undo reinstates the complete anchored restore snapshot');await protectedOutcome(q);
  if(specialist){await q.locator('#editorMore').click();const restore=q.locator('[data-editor-command="restoreReflow"]');assert.equal(await restore.isEnabled(),true);await restore.click();}
  else await q.locator('#undoOrder').click();
  await same(q,moved,'Specialist or primary Undo restores the exact pre-rebuild payload');await q.locator('#undoOrder').click();await same(q,built,'The next older Move Undo remains available and exact');await protectedOutcome(q);
  t.diagnostic(JSON.stringify({size,specialist,newOrder,retainedOrder,exactPending:true,exactRebuilt:true,exactMoved:true,exactNextOlderUndo:true,artifactSha256:createHash('sha256').update(await readFile(new URL(url))).digest('hex')}));await q.close();
 }
});
