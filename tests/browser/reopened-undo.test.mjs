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

const engine=process.env.DJ_U01_ENGINE||'chromium';let browser,url,offline=true,artifactSha;
before(async()=>{
 url=process.env.DJ_U01_HTML?pathToFileURL(process.env.DJ_U01_HTML).href:(await build()).href;
 artifactSha=createHash('sha256').update(await readFile(new URL(url))).digest('hex');
 browser=await {chromium,firefox,webkit}[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 if(engine==='webkit')for(const mode of[true,false]){const c=await browser.newContext({offline:mode});await c.route(/^https?:\/\//,r=>r.abort());try{await(await c.newPage()).goto(url);offline=mode;break;}catch(e){if(!mode)throw e;}finally{await c.close();}}
});
after(async()=>await browser?.close());
const exact=p=>p.evaluate(()=>JSON.stringify(payloadFromSession()));
const hash=value=>createHash('sha256').update(value).digest('hex');
const ready=p=>p.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
const nav=(p,screen)=>p.locator('.application-nav [data-application-screen="'+screen+'"]').click();
async function pause(p){await p.evaluate(()=>{autoSaveReady=false;clearTimeout(autoObserveTimer);clearTimeout(autoSaveTimer);});await p.waitForFunction(()=>!autoSaving);}
async function open(t,size=180){
 const c=await browser.newContext({offline,acceptDownloads:true,viewport:{width:1050,height:800}}),requests=[],errors=[];
 c.setDefaultTimeout(30000);await c.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});c.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());});
 t.after(async()=>{await c.close();assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});
 const p=await c.newPage();await p.goto(url);await ready(p);await p.locator('#newXmlFile').setInputFiles({name:'Synthetic-U01.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(size)))});await p.waitForFunction(n=>library.length===n&&!importBusy,size);await pause(p);return{p,c,requests,errors};
}
async function download(t,p,action,name){
 const dir=await mkdtemp(join(tmpdir(),'dj-u01-'));t.after(()=>rm(dir,{recursive:true,force:true}));const event=p.waitForEvent('download');await action();const file=join(dir,name);await(await event).saveAs(file);return file;
}
async function manualHistory(p){
 const states=[await exact(p)];
 await p.evaluate(()=>{if(!manualChange(library.slice(19,40).map(t=>t.id),'Synthetic initial order'))throw Error('Setup failed');});states.push(await exact(p));
 await p.evaluate(()=>setSongLock(playlist[6].id,'keep'));states.push(await exact(p));
 await p.evaluate(()=>moveTrack(1,2));states.push(await exact(p));return states;
}
async function move(p,from=2,to=3){
 await nav(p,'editor');const id=await p.evaluate(i=>playlist[i].id,from);await p.locator('[data-studio-select="'+id+'"]').click();await p.locator('#editorMove').click();await p.locator('#studioPosition').selectOption(String(to));await p.locator('#editorTrackDialog [data-editor-close]').click();
}
function history(payload){return JSON.parse(payload).session.history;}
function orders(h){const out=[];for(const v of [...h.manualUndo,...h.swapUndo,h.lastFullRefresh,h.lastReflow])if(v?.editOrder)out.push(v.editOrder);return out;}
async function newMoveUndo(t,p,expected,from=2,to=3){
 const prior=await exact(p);assert.equal(prior,expected);const priorHistory=history(prior),highest=Math.max(0,...orders(priorHistory));
 await move(p,from,to);const moved=await exact(p),newOrder=await p.evaluate(()=>latestUndoAction().entry.editOrder);
 await p.locator('#undoOrder').click();const undone=await exact(p);
 t.diagnostic(JSON.stringify({engine,artifactSha256:artifactSha,beforeHash:hash(prior),moveHash:hash(moved),afterHash:hash(undone),beforeHistory:priorHistory,moveHistory:history(moved),afterHistory:history(undone),newOrder,highest,exact:undone===prior}));
 assert.ok(newOrder>highest,'First new edit must exceed every previously retained numbered action');assert.ok(undone===prior,'Undo must preserve the exact earlier session and full history; changed history fields: '+Object.keys(priorHistory).filter(k=>JSON.stringify(priorHistory[k])!==JSON.stringify(history(undone)[k])).join(', '));
}
for(const size of[3206,10000])test('U01 original '+size+': full HTML reopen, new Move, Undo and next older Undo preserve exact history',{timeout:120000},async t=>{
 const {p,c}=await open(t,size),states=await manualHistory(p);
 const file=await download(t,p,()=>p.evaluate(()=>downloadUpdatedHtml()),'Synthetic-full-history.html');
 const q=await c.newPage();await q.goto(pathToFileURL(file).href);await ready(q);await pause(q);assert.equal(await exact(q),states.at(-1));
 await newMoveUndo(t,q,states.at(-1));
 for(const expected of states.slice(0,-1).reverse()){await q.locator('#undoOrder').click();assert.equal(await exact(q),expected,'The next older Undo remains available and exact');}
});

test('U01 current-only HTML intentionally has no older histories; a new Move/Undo is exact',async t=>{
 const {p,c}=await open(t);await manualHistory(p);const source=JSON.parse(await exact(p));
 source.importUndo=null;source.session.history={manualUndo:[],lockUndo:[],swapUndo:[],lastFullRefresh:null,lastReflow:null,moveAssist:null};
 const file=await download(t,p,()=>p.evaluate(()=>downloadUpdatedHtml({currentOnly:true})),'Synthetic-current-only.html');
 const q=await c.newPage();await q.goto(pathToFileURL(file).href);await ready(q);await pause(q);await newMoveUndo(t,q,JSON.stringify(source));assert.equal(await q.evaluate(()=>latestUndoAction()),undefined);
});

test('U01 legacy unnumbered manual histories survive reopening and retain specialist Undo',async t=>{
 const {p,c}=await open(t),states=await manualHistory(p);
 await p.evaluate(()=>{for(const entry of manualUndo){delete entry.editOrder;delete entry.editLabel;delete entry.editMoveAssist;}});const prior=await exact(p);
 const file=await download(t,p,()=>p.evaluate(()=>downloadUpdatedHtml()),'Synthetic-legacy-history.html');
 const q=await c.newPage();await q.goto(pathToFileURL(file).href);await ready(q);await pause(q);await newMoveUndo(t,q,prior);
 assert.equal(await q.locator('#undoOrder').textContent(),'Choose older Undo…');
 await q.locator('#editorMore').click();await q.locator('#legacyUndoEdit').click();
 const expected=JSON.parse(states.at(-2));for(const entry of expected.session.history.manualUndo){delete entry.editOrder;delete entry.editLabel;delete entry.editMoveAssist;}
 const actual=JSON.parse(await exact(q));assert.deepEqual(actual.session.frame,expected.session.frame);
 for(const key of ['manualUndo','lockUndo','swapUndo','lastFullRefresh','lastReflow'])assert.deepEqual(actual.session.history[key],expected.session.history[key]);
 // Old unmarked entries never promised a prior anchor-tool state. Do not
 // invent it; the new marked Move/Undo above must still restore the full
 // legacy payload exactly before its specialist control is exercised.
});

test('U01 editable project import in a fresh page preserves chronology, exact new Undo and AutoSave',async t=>{
 const {p,c}=await open(t,3206),states=await manualHistory(p);await nav(p,'home');
 const file=await download(t,p,()=>p.locator('#projectExport').click(),'Synthetic-chronology.djset');
 const q=await c.newPage();await q.goto(url);await ready(q);await q.locator('#projectFile').setInputFiles(file);await q.waitForFunction(()=>activeProject&&library.length===3206&&!projectBusy);await pause(q);
 await newMoveUndo(t,q,states.at(-1));await durable(q,states.at(-1));
 await q.locator('#undoOrder').click();assert.equal(await exact(q),states.at(-2));await durable(q,states.at(-2));
});

async function durable(p,expected){
 const out=await p.evaluate(async()=>{autoSaveReady=true;requestAutoSave();if(!await flushAutoSave(true))throw Error(autoStatusCurrent.message);const payload=activeProject?(await readProject(activeProject.id)).payload:(await validateRecoveryRecord(await readRecoveryRecord(autoLastSaved.id))).payload;delete payload.integrity;return JSON.stringify(payload);});
 assert.equal(out,expected);await pause(p);
}
async function saveAs(p,name){await nav(p,'home');await p.locator('#projectSaveAs').click();await p.locator('#projectName').fill(name);await p.locator('#projectNameForm [type=submit]').click();await p.waitForFunction(n=>activeProject?.name===n&&!projectBusy,name);}

test('U01 named project reopening and version restoration retain chronology and displaced saved versions',async t=>{
 const {p}=await open(t,3206),states=await manualHistory(p);const name='Synthetic U01 chronology';await saveAs(p,name);const version=await p.evaluate(()=>activeProject.current.id);
 await move(p,4,5);const changed=await exact(p);await durable(p,changed);
 await p.reload();await ready(p);await p.getByRole('button',{name:'Open '+name,exact:true}).click();await p.waitForFunction(()=>activeProject&&!projectBusy);await pause(p);await newMoveUndo(t,p,changed);await durable(p,changed);
 await nav(p,'home');await p.getByRole('button',{name:'Manage '+name,exact:true}).click();await p.locator('[data-project-restore="'+version+'"]').click();await p.waitForFunction(()=>!projectBusy);await pause(p);assert.equal(await exact(p),states.at(-1));
 assert.ok(await p.evaluate(()=>activeProject.versions.some(v=>v.kind==='before restore')));
 await newMoveUndo(t,p,states.at(-1));await p.locator('#undoOrder').click();assert.equal(await exact(p),states.at(-2));
});

test('U01 closing a page and explicitly resuming AutoSave retains exact history before and after new edits',async t=>{
 const {p,c}=await open(t,3206),states=await manualHistory(p);await durable(p,states.at(-1));await p.close();
 const q=await c.newPage();await q.goto(url);await ready(q);await q.locator('#homeOpenRecovery').click();await q.locator('#resumeLastSession').click();await q.waitForFunction(()=>!autoRecovering&&library.length===3206);await pause(q);assert.equal(await exact(q),states.at(-1));
 await newMoveUndo(t,q,states.at(-1));await durable(q,states.at(-1));await q.locator('#undoOrder').click();assert.equal(await exact(q),states.at(-2));
});

test('U01 mixed protection, Move, Swap, Refresh and Re-roll reopen and undo in exact reverse order',async t=>{
 const {p,c}=await open(t),states=[await exact(p)];
 await p.evaluate(()=>setSongLock(playlist[0].id,'keep'));states.push(await exact(p));await move(p,3,5);states.push(await exact(p));
 await p.evaluate(()=>changePin(2,rankedReplacementCandidates(2)[0].track.id));states.push(await exact(p));
 await p.locator('#refreshOrder').click();await p.waitForFunction(()=>!refreshBusy);states.push(await exact(p));
 await p.locator('#editorMore').click();await p.locator('[data-editor-command="reroll"]').click();await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>latestUndoAction().entry.editLabel),'re-roll');states.push(await exact(p));
 const file=await download(t,p,()=>p.evaluate(()=>downloadUpdatedHtml()),'Synthetic-mixed-history.html');const q=await c.newPage();await q.goto(pathToFileURL(file).href);await ready(q);await pause(q);
 await newMoveUndo(t,q,states.at(-1),8,9);for(const expected of states.slice(0,-1).reverse()){await q.locator('#undoOrder').click();assert.equal(await exact(q),expected);}
});

test('U01 legacy unnumbered refresh/rebuild snapshots retain distinct specialist restore controls',async t=>{
 const {p,c}=await open(t);await move(p,3,5);const moved=await exact(p);await p.evaluate(()=>reflowAroundMoved());
 const rebuilt=JSON.parse(await exact(p));await p.locator('#refreshOrder').click();await p.waitForFunction(()=>!refreshBusy);
 // Older valid v1 histories predate unified sequence markers.
 await p.evaluate(()=>{function unmark(v){if(!v||typeof v!=='object')return;delete v.editOrder;delete v.editLabel;for(const x of Object.values(v))unmark(x);}unmark(lastFullRefresh);});
 const file=await download(t,p,()=>p.evaluate(()=>downloadUpdatedHtml()),'Synthetic-legacy-restores.html');const q=await c.newPage();await q.goto(pathToFileURL(file).href);await ready(q);await pause(q);await nav(q,'editor');
 const unmark=v=>{if(!v||typeof v!=='object')return;delete v.editOrder;delete v.editLabel;for(const x of Object.values(v))unmark(x);};unmark(rebuilt);
 await q.locator('#editorMore').click();await q.locator('[data-editor-command="restoreFullSet"]').click();assert.equal(await exact(q),JSON.stringify(rebuilt));
 await q.locator('#editorMore').click();await q.locator('[data-editor-command="restoreReflow"]').click();const expected=JSON.parse(moved);unmark(expected);assert.equal(await exact(q),JSON.stringify(expected));
});

test('U01 Move then Undo must also retain the pre-existing anchored rebuild restore record',async t=>{
 const {p,c}=await open(t);await move(p,3,5);const moved=await exact(p);await p.evaluate(()=>reflowAroundMoved());const expected=await exact(p);assert.ok(history(expected).lastReflow);
 const file=await download(t,p,()=>p.evaluate(()=>downloadUpdatedHtml()),'Synthetic-rebuild-history.html');const q=await c.newPage();await q.goto(pathToFileURL(file).href);await ready(q);await pause(q);
 await newMoveUndo(t,q,expected,8,9);
 await q.locator('#editorMore').click();await q.locator('[data-editor-command="restoreReflow"]').click();assert.equal(await exact(q),moved);
});

test('U01 overflow and an injected post-allocation write failure roll back atomically and editing can resume',async t=>{
 const {p}=await open(t);await manualHistory(p);const valid=await exact(p);
 await p.evaluate(()=>{manualUndo[0].editOrder=Number.MAX_SAFE_INTEGER;editSequence=0;});const blocked=await exact(p);await move(p,4,5);assert.equal(await exact(p),blocked);assert.equal(await p.evaluate(()=>editSequence),0);assert.match(await p.locator('#libraryImportMessage').textContent(),/sequence is full/);
 await p.evaluate(text=>sessionTransaction(()=>applyPortableSession(JSON.parse(text),true)),valid);
 await p.evaluate(()=>{window.u01Save=saveManualOrder;saveManualOrder=()=>{window.u01Allocated=manualUndo.at(-1).editOrder;saveManualOrder=u01Save;throw Error('Synthetic post-allocation write failure');};});await move(p,4,5);assert.equal(await exact(p),valid);assert.ok(await p.evaluate(()=>u01Allocated>3));
 await newMoveUndo(t,p,valid);await durable(p,valid);
});

for(const size of[180,3206])test('U01 addendum live '+size+': Move, rebuild, Move, Undo restores the whole payload and specialist action',async t=>{
 const {p}=await open(t,size);await move(p,3,5);const moved=await exact(p);await p.evaluate(()=>reflowAroundMoved());const rebuilt=await exact(p);
 await move(p,8,9);const pending=await exact(p);assert.equal(history(pending).lastReflow,null);assert.deepEqual(history(pending).manualUndo.at(-1).editLastReflow,history(rebuilt).lastReflow);
 await p.locator('#editorMore').click();assert.equal(await p.locator('[data-editor-command="restoreReflow"]').isDisabled(),true);await p.keyboard.press('Escape');
 await p.locator('#undoOrder').click();const undone=await exact(p);t.diagnostic(JSON.stringify({size,artifactSha256:artifactSha,phase:'live P2',beforeHash:hash(rebuilt),pendingHash:hash(pending),afterHash:hash(undone),beforeHistory:history(rebuilt),pendingHistory:history(pending),afterHistory:history(undone),exact:undone===rebuilt}));assert.equal(undone,rebuilt);
 await p.locator('#editorMore').click();const restore=p.locator('[data-editor-command="restoreReflow"]');assert.equal(await restore.isEnabled(),true);await restore.click();assert.equal(await exact(p),moved);
});

async function freeMove(p){const from=await p.evaluate(()=>playlist.findIndex((t,i)=>i>0&&i<playlist.length-1&&!selectedLock(t.id)&&!selectedLock(playlist[i+1].id)));assert.ok(from>=0);await move(p,from,from+1);}
async function pendingSpecialist(p,{mustPlay=false}={}){
 if(mustPlay){
  await p.locator('#appStartNewSet').click();await p.locator('[data-build-open="buildTracks"]').click();
  for(const id of['1','2','3']){await p.locator('#buildTrackSearch').fill('Synthetic Track '+id.padStart(5,'0'));await p.locator('[data-build-add-track="'+id+'"]').click();}
  await p.locator('#buildTracks [data-build-close]').click();
  for(const[id,region,locked]of[['1','opening',true],['2','closing',true],['3','middle',false]]){await p.locator('[data-build-track="'+id+'"][data-placement-field="placement"]').selectOption(region);if(locked)await p.locator('[data-build-track="'+id+'"][data-placement-field="locked"]').check();}
  await p.locator('#buildGenerate').click();assert.equal(await p.locator('#buildError').textContent(),'');
  await p.evaluate(()=>setSongLock(playlist[7].id,'keep'));
  await p.locator('#refreshOrder').click();await p.waitForFunction(()=>!refreshBusy);
 }
 await freeMove(p);const moved=await exact(p);await p.evaluate(()=>reflowAroundMoved());
 if(mustPlay){
  const at=await p.evaluate(()=>playlist.findIndex(t=>!selectedLock(t.id))),id=await p.evaluate(i=>playlist[i].id,at);
  await p.locator('[data-studio-select="'+id+'"]').click();await p.locator('#editorSwap').click();await p.locator('#swapResults [data-use-track]:not([disabled])').first().click();
 }
 const rebuilt=await exact(p);await freeMove(p);const pending=await exact(p);assert.ok(history(pending).manualUndo.at(-1).editLastReflow);return{moved,rebuilt,pending};
}
async function undoSpecialist(p,expected){await nav(p,'editor');await p.locator('#undoOrder').click();assert.equal(await exact(p),expected.rebuilt);await p.locator('#editorMore').click();await p.locator('[data-editor-command="restoreReflow"]').click();assert.equal(await exact(p),expected.moved);}

test('U01 addendum transferred history survives full HTML and djset with Must-Plays, Keep, pins and refresh; current-only omits it',{timeout:120000},async t=>{
 const {p,c}=await open(t,3206),state=await pendingSpecialist(p,{mustPlay:true});const original=JSON.parse(state.pending);
 assert.equal(original.session.frame.playlist[0],'1');assert.equal(original.session.frame.playlist.at(-1),'2');assert.ok(original.session.frame.playlist.includes('3'));assert.ok(original.session.frame.cfg.pins.length&&original.session.frame.cfg.locks.some(v=>v.mode==='keep'));assert.ok(original.session.history.lastFullRefresh);
 await nav(p,'home');
 for(const mode of['djset','full','current']){
  const file=await download(t,p,()=>mode==='djset'?p.locator('#projectExport').click():p.evaluate(currentOnly=>downloadUpdatedHtml({currentOnly}),mode==='current'),'Synthetic-specialist.'+(mode==='djset'?'djset':mode+'.html'));
  const q=await c.newPage();await q.goto(mode==='djset'?url:pathToFileURL(file).href);await ready(q);
  if(mode==='djset'){await q.locator('#projectFile').setInputFiles(file);await q.waitForFunction(()=>activeProject&&!projectBusy&&library.length===3206);const data=JSON.parse(await readFile(file,'utf8'));assert.equal(data.version,1);assert.equal(Object.hasOwn(data,'versions'),false);}
  await pause(q);
  if(mode==='current'){
   const expected=JSON.parse(state.pending);expected.importUndo=null;expected.session.history={manualUndo:[],lockUndo:[],swapUndo:[],lastFullRefresh:null,lastReflow:null,moveAssist:null};
   assert.equal(await exact(q),JSON.stringify(expected));const from=await q.evaluate(()=>playlist.findIndex((v,i)=>i>0&&i<playlist.length-1&&!selectedLock(v.id)&&!selectedLock(playlist[i+1].id)));await newMoveUndo(t,q,JSON.stringify(expected),from,from+1);
  }else{
   assert.equal(await exact(q),state.pending);const from=await q.evaluate(()=>playlist.findIndex((v,i)=>i>0&&i<playlist.length-1&&!selectedLock(v.id)&&!selectedLock(playlist[i+1].id)));await newMoveUndo(t,q,state.pending,from,from+1);await undoSpecialist(q,state);
  }
  await q.close();
 }
});

test('U01 addendum named save, reopen and earlier-version restore keep the transferred specialist snapshot',async t=>{
 const {p}=await open(t),state=await pendingSpecialist(p),name='Synthetic specialist project';await saveAs(p,name);const version=await p.evaluate(()=>activeProject.current.id);
 await p.reload();await ready(p);await p.getByRole('button',{name:'Open '+name,exact:true}).click();await p.waitForFunction(()=>activeProject&&!projectBusy);await pause(p);assert.equal(await exact(p),state.pending);
 await nav(p,'editor');await p.locator('#undoOrder').click();assert.equal(await exact(p),state.rebuilt);await durable(p,state.rebuilt);
 await nav(p,'home');await p.getByRole('button',{name:'Manage '+name,exact:true}).click();await p.locator('[data-project-restore="'+version+'"]').click();await p.waitForFunction(()=>!projectBusy);await pause(p);assert.equal(await exact(p),state.pending);assert.ok(await p.evaluate(()=>activeProject.versions.some(v=>v.kind==='before restore')));
 await undoSpecialist(p,state);
});

test('U01 addendum AutoSave Resume restores an active transferred specialist record after closing',async t=>{
 const {p,c}=await open(t),state=await pendingSpecialist(p);await durable(p,state.pending);await p.close();const q=await c.newPage();await q.goto(url);await ready(q);await q.locator('#homeOpenRecovery').click();await q.locator('#resumeLastSession').click();await q.waitForFunction(()=>!autoRecovering&&library.length===180);await pause(q);assert.equal(await exact(q),state.pending);await undoSpecialist(q,state);
});

test('U01 addendum failed restore keeps optional history and exact working payload for retry',async t=>{
 const {p}=await open(t),state=await pendingSpecialist(p);await p.evaluate(()=>{window.addendumApply=applySelectionFrame;applySelectionFrame=()=>{throw Error('Synthetic addendum restore failure');};});
 await p.locator('#undoOrder').click();assert.equal(await exact(p),state.pending);assert.match(await p.locator('#libraryImportMessage').textContent(),/Synthetic addendum restore failure/);
 await p.evaluate(()=>applySelectionFrame=addendumApply);await undoSpecialist(p,state);
});
