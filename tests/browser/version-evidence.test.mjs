import test,{before,after} from 'node:test';import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';import {createHash} from 'node:crypto';import {tmpdir} from 'node:os';import {join} from 'node:path';import {pathToFileURL} from 'node:url';
import {c05LegacyHtml,C05_BASELINE} from '../helpers/c05-legacy-reader.mjs';
import {build} from '../../scripts/build-offline.mjs';import {makeCatalog} from '../helpers/synthetic.mjs';import {versionXml,versionCatalog,versionPairs} from '../helpers/version-evidence.mjs';
const engine=process.env.DJ_C05_ENGINE||'chromium';let browser,url,offline=true,artifactSha;
before(async()=>{url=process.env.DJ_C05_HTML?pathToFileURL(process.env.DJ_C05_HTML).href:(await build()).href;artifactSha=createHash('sha256').update(await readFile(new URL(url))).digest('hex');browser=await {chromium,firefox,webkit}[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});if(engine==='webkit')for(const mode of[true,false]){const c=await browser.newContext({offline:mode});await c.route(/^https?:\/\//,r=>r.abort());try{await(await c.newPage()).goto(url);offline=mode;break;}catch(e){if(!mode)throw e;}finally{await c.close();}}});
after(async()=>await browser?.close());
const ready=p=>p.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
const exact=p=>p.evaluate(()=>JSON.stringify(payloadFromSession()));
async function open(t){const c=await browser.newContext({offline,acceptDownloads:true,viewport:{width:1050,height:800}}),requests=[],errors=[];await c.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});c.on('page',p=>{p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));});t.after(async()=>{await c.close();assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});const p=await c.newPage();await p.goto(url);await ready(p);return{p,c};}
async function pause(p){await p.evaluate(()=>{autoSaveReady=false;clearTimeout(autoObserveTimer);clearTimeout(autoSaveTimer);});await p.waitForFunction(()=>!autoSaving);}
async function upload(p,tracks,mode='review'){if(!await p.locator('#homeImportDialog').evaluate(e=>e.open))await p.locator('[data-home-task="homeImportDialog"]').click();await p.locator('#xmlImportMode').selectOption(mode);await p.locator('#newXmlFile').setInputFiles({name:'Synthetic-version-evidence.xml',mimeType:'application/xml',buffer:Buffer.from(versionXml(tracks))});await p.waitForFunction(()=>!importBusy);return p.locator('#libraryImportMessage').textContent();}
test('C05 original: different explicit XML remixer credits must not collapse into one recording family',async t=>{
 const {p}=await open(t);const result=await p.evaluate(raw=>{const rows=extractRekordboxXML(raw);return{rows:rows.slice(0,8),keys:rows.slice(0,8).map(recordingKey),same:sameRecording(rows[0],rows[1])};},versionXml(versionPairs()));
 t.diagnostic(JSON.stringify({engine,artifactSha256:artifactSha,original:'different credits',...result}));assert.notEqual(result.keys[0],result.keys[1],'Distinct Cobalt/Violet XML credits must remain distinguishable');
});
test('C05 original: protected same-ID credited-remixer update rejects atomically with exact prior histories and annotations',async t=>{
 const {p}=await open(t);const tracks=makeCatalog(36);tracks[0].xml={Remixer:'Fictional Cobalt',Mix:'Extended Remix'};await upload(p,tracks);await pause(p);
 await p.evaluate(()=>{manualChange(['1','2','3'],'Synthetic original version order');setSongLock('1','position');setTrackEnergy('1','8');});const before=await exact(p);const oldRevision=await p.evaluate(()=>libraryInfo.revision);
 tracks[0].xml.Remixer='Fictional Violet';const message=await upload(p,tracks,'update'),after=await exact(p);t.diagnostic(JSON.stringify({engine,artifactSha256:artifactSha,original:'same ID changed remix',before:JSON.parse(before),after:JSON.parse(after),oldRevision,message}));assert.match(message,/cancelled/i);assert.equal(after,before,'Rejected XML must preserve entire catalog, order, locks, rating and histories');
});
test('C05 XML evidence retains provenance, packaging equivalence, conflicting credits and missing attributes',async t=>{
 const {p}=await open(t),tracks=versionPairs();const message=await upload(p,tracks);await pause(p);t.diagnostic(message);
 const out=await p.evaluate(()=>({tracks:library.slice(0,8),keys:library.slice(0,8).map(recordingKey),states:library.slice(0,8).map(t=>recordingVersion(t).status)}));
 assert.equal(out.keys[0],out.keys[2]);assert.equal(out.keys[0],out.keys[3]);for(const i of[1,4,5,6,7])assert.notEqual(out.keys[0],out.keys[i]);assert.equal(out.keys[6],out.keys[7],'Unresolved metadata copies must not crowd out different candidates');assert.equal(out.states[4],'conflict');assert.equal(out.states[6],'unknown');assert.match(message,/not verified audio identity.*unresolved or conflicting/);
 assert.deepEqual(out.tracks[0].versionEvidence,{version:1,source:'rekordbox-xml',remixer:'Fictional Cobalt',mix:'Extended Remix'});assert.equal(Object.hasOwn(out.tracks[3],'versionEvidence'),false);
 const before=await exact(p);tracks[0].xml.Remixer='x'.repeat(1025);assert.match(await upload(p,tracks,'update'),/cancelled.*1024/);assert.equal(await exact(p),before);
});
test('C05 metadata-only correction and same-remix packaging update preserve exact selections, locks, ratings and Import Undo',async t=>{
 const {p}=await open(t),tracks=versionCatalog();await upload(p,tracks);await pause(p);await p.evaluate(()=>{manualChange(['1','2','3','4','5','6','7'],'Synthetic version set');setSongLock('1','position');setTrackEnergy('1','8');moveTrack(2,3);});
 await p.evaluate(()=>undoState=null); // Start from a working copy with no older one-step Import Undo.
 const before=await exact(p),frame=await p.evaluate(()=>selectionFrame()),history=await p.evaluate(()=>historyFrame()),revision=await p.evaluate(()=>libraryInfo.revision);
 tracks[0].bpm=128;tracks[0].genre='House';tracks[0].xml.Mix='Radio Remix';tracks[0].xml.Location='file://localhost/synthetic/relocated-track.mp3';
 assert.match(await upload(p,tracks,'update'),/^ACTIVE LIBRARY VERIFIED/);assert.deepEqual(await p.evaluate(()=>selectionFrame()),frame);assert.deepEqual(await p.evaluate(()=>historyFrame()),history);assert.notEqual(await p.evaluate(()=>libraryInfo.revision),revision);
 await p.locator('#undoXmlImport').click();assert.equal(await exact(p),before);assert.equal(await p.evaluate(()=>cfg.energyRatings['1']),8);
});
test('C05 history-only version change cannot silently clear primary or specialist restore history',async t=>{
 const {p}=await open(t),tracks=versionCatalog();await upload(p,tracks);await pause(p);await p.evaluate(()=>{manualChange(['1','2','3','4','5','6','7'],'Synthetic version source');manualChange(['2','3','4','5','6','7'],'Synthetic unselected history-only track');});
 assert.equal(await p.evaluate(()=>playlist.some(t=>t.id==='1')),false);const before=await exact(p);tracks[0].xml.Remixer='Fictional Violet';assert.match(await upload(p,tracks,'update'),/cancelled.*recording version/i);assert.equal(await exact(p),before);
});
async function durable(p,expected){const out=await p.evaluate(async()=>{autoSaveReady=true;requestAutoSave();if(!await flushAutoSave(true))throw Error(autoStatusCurrent.message);const payload=activeProject?(await readProject(activeProject.id)).payload:(await validateRecoveryRecord(await readRecoveryRecord(autoLastSaved.id))).payload;delete payload.integrity;return JSON.stringify(payload);});assert.equal(out,expected);}
async function freeMove(p){await p.evaluate(()=>{const at=playlist.findIndex((t,i)=>i>0&&i<playlist.length-2&&!selectedLock(t.id)&&!selectedLock(playlist[i+1].id));if(at<0)throw Error('Synthetic fixture has no movable pair');const expected=playlist.map(t=>t.id);[expected[at],expected[at+1]]=[expected[at+1],expected[at]];moveTrack(at,at+1);if(JSON.stringify(playlist.map(t=>t.id))!==JSON.stringify(expected))throw Error('Move did not produce the independently expected order');});}
for(const size of[3206,10000])test('C05 '+size+': evidence survives generation, protections, complete histories, full/current HTML, djset and AutoSave',{timeout:180000},async t=>{
 const {p,c}=await open(t),tracks=versionCatalog(size);assert.match(await upload(p,tracks),/^ACTIVE LIBRARY VERIFIED/);await pause(p);await p.locator('#homeImportDialog [data-editor-close]').click();
 await p.locator('#appStartNewSet').click();await p.locator('#buildDuration').fill('60');await p.locator('#buildDuration').press('Tab');await p.locator('#buildProfile').selectOption('build');await p.locator('[data-build-open="buildTracks"]').click();
 for(const id of['1','2','3']){await p.locator('#buildTrackSearch').fill('Synthetic Track '+id.padStart(5,'0'));await p.locator('[data-build-add-track="'+id+'"]').click();}await p.locator('#buildTracks [data-build-close]').click();
 for(const[id,placement,locked]of[['1','opening',true],['2','closing',true],['3','middle',false]]){await p.locator('[data-build-track="'+id+'"][data-placement-field="placement"]').selectOption(placement);if(locked)await p.locator('[data-build-track="'+id+'"][data-placement-field="locked"]').check();}
 await p.locator('#buildGenerate').click();assert.equal(await p.locator('#buildError').textContent(),'');await p.evaluate(()=>{setSongLock(playlist[5].id,'keep');setTrackEnergy('1','8');});
 const built=await exact(p);await p.locator('#refreshOrder').click();await p.waitForFunction(()=>!refreshBusy);await p.locator('#undoOrder').click();assert.equal(await exact(p),built);
 await freeMove(p);const moved=await exact(p);await p.evaluate(()=>reflowAroundMoved());const rebuilt=await exact(p);assert.ok(JSON.parse(rebuilt).session.history.lastReflow);await freeMove(p);const pending=await exact(p);assert.ok(JSON.parse(pending).session.history.manualUndo.at(-1).editLastReflow);await durable(p,pending);
 const directory=await mkdtemp(join(tmpdir(),'dj-c05-version-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 for(const mode of['full','current','djset']){
  const event=p.waitForEvent('download');if(mode==='djset')await p.evaluate(async()=>{const text=await encodeProjectFile('Synthetic version project',payloadFromSession()),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text]));a.download='Synthetic.djset';a.click();});else assert.equal(await p.evaluate(v=>downloadUpdatedHtml({currentOnly:v}),mode==='current'),true);
  const file=join(directory,'Synthetic-'+mode+(mode==='djset'?'.djset':'.html'));await(await event).saveAs(file);const q=await c.newPage();await q.goto(mode==='djset'?url:pathToFileURL(file).href);await ready(q);if(mode==='djset'){await q.locator('#projectFile').setInputFiles(file);await q.waitForFunction(n=>!projectBusy&&library.length===n,size);assert.equal(JSON.parse(await readFile(file,'utf8')).version,2);}await pause(q);
  const expected=JSON.parse(pending);if(mode==='current'){expected.importUndo=null;expected.session.history={manualUndo:[],lockUndo:[],swapUndo:[],lastFullRefresh:null,lastReflow:null,moveAssist:null};}
  assert.equal(await exact(q),JSON.stringify(expected));assert.equal(await q.evaluate(()=>payloadFromSession().version),2);const prior=await exact(q);await freeMove(q);await q.evaluate(()=>undoLatestEdit());assert.equal(await exact(q),prior);
  if(mode!=='current'){await q.evaluate(()=>undoLatestEdit());assert.equal(await exact(q),rebuilt);assert.equal(await q.evaluate(()=>restorePreReflow()),true);assert.equal(await exact(q),moved);await q.evaluate(()=>undoLatestEdit());assert.equal(await exact(q),built);}
  await q.close();
 }
 await durable(p,pending);await p.close();const q=await c.newPage();await q.goto(url);await ready(q);await q.locator('#homeOpenRecovery').click();await q.locator('#resumeLastSession').click();await q.waitForFunction(n=>library.length===n&&!autoRecovering,size);await pause(q);assert.equal(await exact(q),pending);
 t.diagnostic(JSON.stringify({engine,size,artifactSha256:artifactSha,version:2,exactAllTransfers:true,exactNextOlderUndo:true,requests:0}));
});
test('C05 named projects, versions and malformed project files preserve evidence atomically',async t=>{
 const {p}=await open(t),tracks=versionCatalog();await upload(p,tracks);await pause(p);await p.evaluate(()=>manualChange(['1','2','3','4','5','6','7'],'Synthetic named version'));const first=await exact(p);await p.evaluate(()=>saveProjectAs('Synthetic C05 A'));const id=await p.evaluate(()=>activeProject.id),version=await p.evaluate(()=>activeProject.current.id);
 await freeMove(p);const second=await exact(p);await durable(p,second);await p.evaluate(({id,version})=>restoreSavedProjectVersion(id,version),{id,version});await pause(p);assert.equal(await exact(p),first);assert.ok(await p.evaluate(()=>activeProject.versions.some(v=>v.kind==='before restore')));
 // Open the exact stored version explicitly rather than relying on sort order.
 await p.evaluate(async({id,version})=>{const state=await readProject(id,version);sessionTransaction(()=>applyPortableSession(state.payload,true));},{id,version});assert.equal(await exact(p),first);
 const before=await exact(p);const bad=await p.evaluate(async()=>{const data=JSON.parse(await encodeProjectFile('Synthetic malformed',payloadFromSession()));data.payload.library[0].versionEvidence.remixer=77;return JSON.stringify(await sealSessionPayload(data));});await p.locator('#projectFile').setInputFiles({name:'Synthetic-bad.djset',mimeType:'application/json',buffer:Buffer.from(bad)});await p.waitForFunction(()=>!projectBusy);assert.equal(await exact(p),before);assert.match(await p.locator('#projectStatus').textContent(),/version|remixer|invalid/i);
});
test('C05 cross-project newer XML cannot substitute a changed remix into an older saved set',async t=>{
 const {p}=await open(t),tracks=versionCatalog();await upload(p,tracks);await pause(p);await p.evaluate(()=>manualChange(['1','2','3','4','5','6','7'],'Synthetic A'));
 await p.evaluate(()=>saveProjectAs('Synthetic C05 older A'));const idA=await p.evaluate(()=>activeProject.id),savedA=await p.evaluate(async()=>JSON.stringify((await readProject(activeProject.id)).payload));
 // Explicitly choose a current-only working copy for independent B; the saved
 // A project/history remains intact. B has no current or historical ID1 refs.
 await p.evaluate(()=>{manualChange(['8','9','10','11','12','13','14'],'Synthetic B');sessionTransaction(()=>applyPortableSession(currentSetBackupPayload(),true));});await p.evaluate(()=>saveProjectAs('Synthetic C05 newer B'));
 tracks[0].xml.Remixer='Fictional Violet';assert.match(await upload(p,tracks,'update'),/^ACTIVE LIBRARY VERIFIED/);await pause(p);const before=await exact(p);await durable(p,before);
 await p.locator('#homeImportDialog [data-editor-close]').click();await p.locator('.application-nav [data-application-screen="home"]').click();await p.getByRole('button',{name:'Open Synthetic C05 older A',exact:true}).click();await p.waitForFunction(()=>!projectBusy);await pause(p);
 assert.equal(await exact(p),before);assert.equal(await p.evaluate(()=>activeProject.name),'Synthetic C05 newer B');assert.match(await p.locator('#projectStatus').textContent(),/recording version|ambiguous/i);assert.equal(await p.evaluate(async id=>JSON.stringify((await readProject(id)).payload),idA),savedA);
});
test('C05 legacy v1 data still reopens and refuses an uncorroborated upgrade over a newer credited library',async t=>{
 const {p,c}=await open(t);await upload(p,makeCatalog(36));await pause(p);await p.evaluate(()=>manualChange(['1','2','3'],'Synthetic legacy data'));const legacy=await exact(p);assert.equal(JSON.parse(legacy).version,1);
 const dir=await mkdtemp(join(tmpdir(),'dj-c05-v1-'));t.after(()=>rm(dir,{recursive:true,force:true}));const event=p.waitForEvent('download');assert.equal(await p.evaluate(()=>downloadUpdatedHtml()),true);const file=join(dir,'Synthetic-v1.html');await(await event).saveAs(file);
 const q=await c.newPage();await q.goto(pathToFileURL(file).href);await ready(q);await pause(q);assert.equal(await exact(q),legacy);
 await upload(p,versionCatalog(),'new');await pause(p);const modern=await exact(p);await p.locator('#oldHtmlFile').setInputFiles(file);await p.waitForFunction(()=>!importBusy);assert.equal(await exact(p),modern);assert.match(await p.locator('#libraryImportMessage').textContent(),/recording version|uncorroborated|ambiguous/i);
});
test('C05 untrusted version text remains inert in exact portable HTML and oversize XML is rejected atomically',async t=>{
 const {p,c}=await open(t),tracks=versionCatalog();tracks[0].xml.Remixer='</script><script>window.__C05_EXECUTED=1</script>';assert.match(await upload(p,tracks),/^ACTIVE LIBRARY VERIFIED/);await pause(p);const before=await exact(p);assert.equal(await p.evaluate(()=>window.__C05_EXECUTED),undefined);
 await p.locator('#newXmlFile').setInputFiles({name:'Synthetic-oversize.xml',mimeType:'application/xml',buffer:Buffer.alloc(45000001,32)});await p.waitForFunction(()=>!importBusy);assert.equal(await exact(p),before);assert.match(await p.locator('#libraryImportMessage').textContent(),/45 MB/);
 const dir=await mkdtemp(join(tmpdir(),'dj-c05-inert-'));t.after(()=>rm(dir,{recursive:true,force:true}));const event=p.waitForEvent('download');assert.equal(await p.evaluate(()=>downloadUpdatedHtml()),true);const file=join(dir,'Synthetic-inert.html');await(await event).saveAs(file);const q=await c.newPage();await q.goto(pathToFileURL(file).href);await ready(q);await pause(q);assert.equal(await exact(q),before);assert.equal(await q.evaluate(()=>window.__C05_EXECUTED),undefined);
});
test('C05 old title-family rules show the same corroborated match that the recommendation filter uses',async t=>{
 const {p}=await open(t),tracks=makeCatalog(36);tracks[0].title='Synthetic Signal (Fictional Cobalt Remix)';tracks[0].artist='Fictional Main';tracks[0].xml={Remixer:'Fictional Cobalt',Mix:'Extended Remix'};await upload(p,tracks);await pause(p);
 const legacy=await p.evaluate(()=>{const t=library[0],rules={version:1,scope:collectionScope(),updatedAt:10,entries:[{mode:'recording',key:legacyRecordingKey(t),title:t.title,artist:t.artist}]},raw=JSON.stringify(rules);localStorage.setItem(LEGACY_EXCLUSION_KEY+collectionScope(),raw);exclusionCache.clear();return raw;});
 assert.equal(await p.evaluate(()=>exclusionMatcher()(library[0])),true);await p.locator('#homeImportDialog [data-editor-close]').click();await p.locator('#manageExcludedTracks').click();assert.doesNotMatch(await p.locator('#excludedTracksList').textContent(),/No corroborated match/);assert.equal(await p.evaluate(()=>localStorage.getItem(LEGACY_EXCLUSION_KEY+collectionScope())),legacy);
 await p.locator('[data-restore-exclusion="0"]').click();assert.equal(await p.evaluate(()=>currentExclusions().entries.length),0);assert.equal(await p.evaluate(()=>localStorage.getItem(LEGACY_EXCLUSION_KEY+collectionScope())),legacy);
});

test('C05 BLOCKER: an older v1 writer must not prune a valid v2 recovery checkpoint',async t=>{
 const {p}=await open(t);await upload(p,versionCatalog());await pause(p);
 const result=await p.evaluate(async()=>{
  const v2=payloadFromSession(),checkpoint=await storeRecoveryPayload(v2,'Synthetic v2 protection');
  const before=await readRecoveryRecord(checkpoint.id),v1=cloneSessionValue(v2);
  function legacy(part){part.version=1;for(const track of part.library)delete track.versionEvidence;if(part.importUndo)legacy(part.importUndo);}
  legacy(v1);
  // The accepted v1 reader rejects v2. The retention/store functions are
  // otherwise byte-identical at the accepted baseline and initial C05 head.
  const modern=parseSessionPayload;let after;
  try{parseSessionPayload=text=>{if(JSON.parse(text)?.version!==1)throw Error('Unsupported saved session format or version.');return modern(text);};
   for(let i=0;i<5;i++)await storeRecoveryPayload(v1,'Synthetic old-window save');
   after=await readRecoveryRecord(checkpoint.id);
  }finally{parseSessionPayload=modern;}
  return {id:checkpoint.id,beforeText:before.text,afterText:after?.text??null,workspace:recoveryWorkspace(),sameCollection:true};
 });
 t.diagnostic(JSON.stringify({engine,artifactSha256:artifactSha,case:'v1 writer/v2 checkpoint',...result}));
 assert.equal(result.afterText,result.beforeText,'An unsupported newer-format checkpoint must survive older-writer pruning');
});
test('C05 BLOCKER: v2 project history must be protected from v1 metadata-only writers even after restoring v1',async t=>{
 const {p}=await open(t),tracks=makeCatalog(36);tracks[0].title+=' (Fictional Cobalt Remix)';await upload(p,tracks);await pause(p);await p.evaluate(()=>manualChange(['1','2','3','4','5','6','7'],'Synthetic old-format project'));
 await p.evaluate(()=>saveProjectAs('Synthetic format fence'));const oldVersion=await p.evaluate(()=>activeProject.current.id);
 tracks[0].xml={Remixer:'Fictional Cobalt',Mix:'Extended Remix'};assert.match(await upload(p,tracks,'update'),/^ACTIVE LIBRARY VERIFIED/);await pause(p);await p.evaluate(()=>saveActiveProjectRevision(payloadFromSession(),'saved'));
 async function oldWriter(){
  return p.evaluate(async()=>{
   const before=JSON.stringify((await readProject(activeProject.id)).head),modern=validateProjectHead;let error='';
   try{validateProjectHead=head=>{if(head?.schema!==1)throw Error('Older application refuses newer project metadata.');return modern(head);};await renameStoredProject(activeProject,'Synthetic old writer must refuse');}catch(e){error=e.message;}finally{validateProjectHead=modern;}
   return {error,before,after:JSON.stringify((await readProject(activeProject.id)).head)};
  });
 }
 let check=await oldWriter();t.diagnostic(JSON.stringify({engine,artifactSha256:artifactSha,case:'old project metadata writer',...check}));assert.ok(check.error,'Old writers must refuse metadata for a project containing v2 data');assert.equal(check.after,check.before);
 await p.evaluate(id=>restoreSavedProjectVersion(activeProject.id,id),oldVersion);await pause(p);assert.equal(await p.evaluate(()=>payloadFromSession().version),1);
 assert.ok(await p.evaluate(async()=>{for(const version of activeProject.versions)if((await readProject(activeProject.id,version.id)).payload.version===2)return true;return false;}),'Displaced v2 history must still exist after v1 restoration');
 check=await oldWriter();assert.ok(check.error,'Retained v2 history must keep the project write-protected from v1 applications');assert.equal(check.after,check.before);
});
test('C05 actual accepted old and new applications share a URL without pruning or managing unsupported data',{timeout:120000},async t=>{
 const {p,c}=await open(t),dir=await mkdtemp(join(tmpdir(),'dj-c05-readers-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=join(dir,'Synthetic-shared-application.html'),href=pathToFileURL(file).href;
 await writeFile(file,await readFile(new URL(url)));await p.goto(href);await ready(p);
 const tracks=makeCatalog(36);tracks[0].title+=' (Fictional Cobalt Remix)';await upload(p,tracks);await pause(p);
 await p.evaluate(()=>manualChange(['1','2','3','4','5','6','7'],'Synthetic shared reader'));
 const v1=await p.evaluate(()=>payloadFromSession());await p.evaluate(()=>saveProjectAs('Synthetic protected project'));const first=await p.evaluate(()=>activeProject.current.id);
 tracks[0].xml={Remixer:'Fictional Cobalt',Mix:'Extended Remix'};await upload(p,tracks,'update');await pause(p);
 await p.evaluate(async()=>{await saveActiveProjectRevision(payloadFromSession(),'saved');await cacheSession();});
 const before=await exact(p),head=await p.evaluate(()=>activeProject),checkpoint=await p.evaluate(()=>storeRecoveryPayload(payloadFromSession(),'Synthetic v2 protected'));
 assert.equal(head.schema,2);
 await writeFile(file,c05LegacyHtml());const old=await c.newPage();await old.goto(href);await ready(old);await pause(old);
 assert.equal(await old.evaluate(()=>typeof validateVersionEvidence),'undefined','The older tab runs actual accepted pre-C05 code');
 await old.evaluate(v=>sessionTransaction(()=>applyPortableSession(v,true)),v1);
 const exercise=async expected=>old.evaluate(async expected=>{
  const out={};
  for(const operation of ['rename','delete','save'])try{
   if(operation==='rename')await renameStoredProject(expected,'Synthetic unsupported rename');
   if(operation==='delete')await deleteStoredProject(expected);
   if(operation==='save')await writeProjectRevision(await packProjectRevision(payloadFromSession()),expected,'Synthetic unsupported save');
   out[operation]='allowed';
  }catch(e){out[operation]=e.message;}
  return out;
 },expected);
 let refused=await exercise(head);for(const value of Object.values(refused))assert.notEqual(value,'allowed');
 // Interleave actual old v1 and new v2 writers. Each has its own queue and
 // live connection; neither can prune the other's incompatible format domain.
 await Promise.all([
  old.evaluate(async()=>{for(let i=0;i<7;i++)await storeRecoveryPayload(payloadFromSession(),'Synthetic accepted old writer');await cacheSession();}),
  p.evaluate(async()=>{for(let i=0;i<3;i++)await storeRecoveryPayload(payloadFromSession(),'Synthetic current writer');})
 ]);
 assert.equal(await p.evaluate(async id=>!!await readRecoveryRecord(id),checkpoint.id),true);
 assert.equal(await p.evaluate(async()=>{const data=localStorage.getItem(SESSION_CACHE_V2_KEY+collectionScope());return JSON.parse(data).version;}),2);
 assert.equal(await p.evaluate(async()=>{const state=(await readProject(activeProject.id)).payload;delete state.integrity;return JSON.stringify(state);}),before);
 // Old global catalog GC must fail closed on the schema2 head, even when
 // invoked by deleting an unrelated v1 project in the same database.
 await old.evaluate(async()=>{const h=await writeProjectRevision(await packProjectRevision(payloadFromSession()),{id:projectId(),token:null},'Synthetic old independent set');await deleteStoredProject(h);});
 assert.equal(await p.evaluate(async()=>{const state=(await readProject(activeProject.id)).payload;delete state.integrity;return JSON.stringify(state);}),before);
 await p.evaluate(id=>restoreSavedProjectVersion(activeProject.id,id),first);await pause(p);assert.equal(await p.evaluate(()=>payloadFromSession().version),1);const restored=await p.evaluate(()=>activeProject);assert.equal(restored.schema,2);
 refused=await exercise(restored);for(const value of Object.values(refused))assert.notEqual(value,'allowed');
 assert.ok(await p.evaluate(async()=>{for(const v of activeProject.versions)if((await readProject(activeProject.id,v.id)).payload.version===2)return true;return false;}));
 const listed=await p.evaluate(()=>listRecoveryCheckpoints({summaries:false}));assert.equal(listed.invalid,0);assert.equal(listed.valid.filter(v=>v.payload.version===1).length,5);assert.equal(listed.valid.filter(v=>v.payload.version===2).length,4);
 t.diagnostic(JSON.stringify({engine,artifactSha256:artifactSha,acceptedOldCommit:C05_BASELINE,actualSameUrl:true,retainedV2Checkpoint:true,oldRenameDeleteSaveRefused:true,retainedV2HistoryAfterV1Restore:true,requests:0}));
});
test('C05 v2 browser cache resists an old writer and explicit restore keeps its exact editing state',async t=>{
 const {p}=await open(t);await upload(p,versionCatalog());await pause(p);
 await p.evaluate(async()=>{undoState=null;manualChange(['1','2','3','4','5','6','7'],'Synthetic cache order');setSongLock('1','keep');setTrackEnergy('1','8');await cacheSession();});
 const before=await exact(p);await freeMove(p);
 await p.evaluate(()=>localStorage.setItem(SESSION_CACHE_KEY+collectionScope(),'{old writer damaged data'));
 await p.evaluate(()=>restoreBrowserSession());await pause(p);const restored=await exact(p);if(restored!==before){const changes=[];function diff(a,b,path=''){if(JSON.stringify(a)===JSON.stringify(b))return;if(a&&b&&typeof a==='object'&&typeof b==='object')for(const key of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[key],b[key],path+'/'+key);else changes.push({path,before:a,after:b});}diff(JSON.parse(before),JSON.parse(restored));t.diagnostic(JSON.stringify(changes));}assert.equal(restored,before);assert.match(await p.locator('#sessionPersistenceStatus').textContent(),/restored explicitly/);
 await p.evaluate(()=>localStorage.setItem(SESSION_CACHE_V2_KEY+collectionScope(),'{corrupt v2'));
 await p.evaluate(()=>restoreBrowserSession());assert.equal(await exact(p),before);assert.match(await p.locator('#sessionPersistenceStatus').textContent(),/failed.*Current session unchanged/);
});
test('C05 v2 corrupt checkpoints cannot evict the last valid checkpoint or pass a forged v1 group',{timeout:120000},async t=>{
 const {p}=await open(t);await upload(p,versionCatalog());await pause(p);
 const result=await p.evaluate(async()=>{
  const data=payloadFromSession(),first=await storeRecoveryPayload(data,'Synthetic known-good'),text=(await readRecoveryRecord(first.id)).text;
  for(let i=0;i<4;i++){
   const next=await storeRecoveryPayload(data,'Synthetic later corrupt');
   await recoveryTransaction('readwrite',(s,done)=>{const get=s.get(next.id);get.onsuccess=()=>{s.put({...get.result,text:'{corrupt'});done();};});
  }
  await storeRecoveryPayload(data,'Synthetic next good');const retained=(await readRecoveryRecord(first.id))?.text===text;
  const row=await readRecoveryRecord(first.id);let message='';try{await validateRecoveryRecord({...row,group:recoveryGroup(row.workspace,row.scope,1)});}catch(e){message=e.message;}
  const choices=await listRecoveryCheckpoints();return {retained,message,valid:choices.valid.length,invalid:choices.invalid};
 });assert.equal(result.retained,true);assert.match(result.message,/format mismatch/);assert.equal(result.valid,2);assert.equal(result.invalid,4);
});
test('C05 v2 capability publication rolls back quota and abort failures without changing a v1 project',{timeout:120000},async t=>{
 const {p}=await open(t);await upload(p,makeCatalog(36));await pause(p);await p.evaluate(()=>manualChange(['1','2','3','4','5','6','7'],'Synthetic v1 durable'));await p.evaluate(()=>saveProjectAs('Synthetic upgrade durability'));
 const before=await p.evaluate(async()=>JSON.stringify(await readProject(activeProject.id)));
 await p.evaluate(async()=>{library[0].versionEvidence={version:1,source:'rekordbox-xml',remixer:'Fictional Cobalt',mix:'Extended Remix'};libraryInfo.revision=await catalogRevision(library);});const working=await exact(p);
 for(const mode of ['quota','abort']){
  const out=await p.evaluate(async mode=>{
   const put=IDBObjectStore.prototype.put;let message='';try{IDBObjectStore.prototype.put=function(...args){if(this.name==='projects'){if(mode==='quota')throw new DOMException('Synthetic upgrade quota','QuotaExceededError');this.transaction.abort();}return put.apply(this,args);};await saveActiveProjectRevision(payloadFromSession(),'saved');}catch(e){message=e.message;}finally{IDBObjectStore.prototype.put=put;}
   return {message,head:activeProject.schema,stored:JSON.stringify(await readProject(activeProject.id))};
  },mode);assert.ok(out.message);assert.equal(out.head,1);assert.equal(out.stored,before);assert.equal(await exact(p),working);
 }
 await p.evaluate(()=>saveActiveProjectRevision(payloadFromSession(),'saved'));assert.equal(await p.evaluate(()=>activeProject.schema),2);
});
