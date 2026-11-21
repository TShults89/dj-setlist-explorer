import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,rm,copyFile,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {build} from '../../scripts/build-offline.mjs';
import {alphaCatalog,makeCatalog,toXml} from '../helpers/synthetic.mjs';
let browser,url,temp;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
before(async()=>{url=(await build()).href;temp=await mkdtemp(join(tmpdir(),'dj-autosave-synthetic-'));browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});});
after(async()=>{await browser?.close();await rm(temp,{recursive:true,force:true});});
async function wireContext(t,context){
 const errors=[],requests=[];
 context.setDefaultTimeout(15000);await context.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
 const attach=page=>{page.on('pageerror',error=>errors.push(error.message));page.on('dialog',async dialog=>{if(page.listenerCount('dialog')>1)return;if(dialog.type()==='beforeunload')await dialog.accept();else await dialog.dismiss();});};
 context.on('page',attach);context.pages().forEach(attach);
 t.after(async()=>{await context.close();assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);});return context;
}
async function open(t,{context,target=url,denied=false,localDenied=false,unresponsive=false}={}){
 if(!context){context=await wireContext(t,await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1440,height:900}}));
  if(denied||localDenied||unresponsive)await context.addInitScript(({denied,localDenied,unresponsive})=>{if(unresponsive)Object.defineProperty(window,'indexedDB',{value:{open(){return {};}}});if(denied)Object.defineProperty(window,'indexedDB',{get(){throw Error('synthetic IndexedDB disabled');}});if(denied||localDenied)Object.defineProperty(window,'localStorage',{get(){throw Error('synthetic localStorage disabled');}});},{denied,localDenied,unresponsive});
 }
 const page=await context.newPage();await page.goto(target);await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');return page;
}
async function importTracks(page,tracks=alphaCatalog()){
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-autosave.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});await page.waitForFunction(n=>library.length===n&&!importBusy,tracks.length);
}
const exact=page=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
async function saved(page){await page.evaluate(()=>flushAutoSave());await page.waitForFunction(()=>autoLastSaved&&!autoDirty&&!autoSaving);return page.evaluate(()=>autoLastSaved.id);}
async function choose(page,id){await page.locator('#refreshRecoveryChoices').click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');await page.locator('#recoveryChoices').selectOption(String(id));await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving);}
async function portable(page,name){const event=page.waitForEvent('download');await page.locator('#saveUpdatedHtml').click();const path=join(temp,name);await(await event).saveAs(path);return path;}

test('autosave: final read-back failure retains all older verified checkpoints',async t=>{
 const page=await open(t);
 await importTracks(page,makeCatalog(80));
 await saved(page);
 const earlier=await page.evaluate(async()=>{
  for(let i=0;i<4;i++)await storeRecoveryPayload(payloadFromSession());
  return (await listRecoveryCheckpoints()).valid.map(entry=>entry.record.id);
 });
 assert.equal(earlier.length,5);
 await page.evaluate(()=>{window.verifyRead=readRecoveryRecord;window.verifyReads=0;
  readRecoveryRecord=async id=>{
   const record=await verifyRead(id);
   if(++verifyReads===2)return {...record,text:'{corrupted final read'};
   return record;
  };
 });
 await page.locator('#reroll').click();
 assert.equal(await page.evaluate(()=>flushAutoSave()),false);
 assert.match(await page.locator('#autoSaveStatus').textContent(),/Save Failed/);
 const preserved=await page.evaluate(async()=>{
  readRecoveryRecord=verifyRead;
  const data=await listRecoveryCheckpoints({summaries:true});
  const assertRecoverySummary=data.valid.map(entry=>!('payload' in entry)&&!('text' in entry.record));
  return {ids:data.valid.map(entry=>entry.record.id),compact:assertRecoverySummary.every(Boolean)};
 });
 assert.equal(preserved.compact,true);
 for(const id of earlier)assert.ok(preserved.ids.includes(id));
});

for(const count of [1,4])test(`autosave: ${count} corrupt newer checkpoint(s) cannot displace an intact older version`,async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));await saved(page);
 const records=await page.evaluate(async count=>{
  const payload=payloadFromSession();
  for(let version=1;version<=5;version++){
   payload.session.frame.cfg.setName='Synthetic earlier set '+version;
   await storeRecoveryPayload(payload);
  }
  const {valid}=await listRecoveryCheckpoints();
  const intact=valid.slice(count).map(entry=>entry.record.id),oldest=intact.at(-1);
  for(const {record} of valid.slice(0,count)){
   const damaged=JSON.parse(record.text);
   damaged.session.frame.cfg.setName='Synthetic corruption with stale checksum';
   await recoveryTransaction('readwrite',(store,done)=>{store.put({...record,text:JSON.stringify(damaged)});done();});
  }
  const {id:unused,...stage}=valid[0].record;
  const pending=await recoveryTransaction('readwrite',(store,done)=>{
   const expired=store.add({...stage,verified:false,savedAt:Date.now()-120000});
   const fresh=store.add({...stage,verified:false,savedAt:Date.now()});
   fresh.onsuccess=()=>done({expired:expired.result,fresh:fresh.result});
  });
  const before=await listRecoveryCheckpoints();
  payload.session.frame.cfg.setName='Synthetic newest set';
  const saved=await storeRecoveryPayload(payload);
  const after=await listRecoveryCheckpoints();
  return {intact,oldest,before:before.valid.map(entry=>entry.record.id),invalid:before.invalid,
   healthy:after.valid.map(entry=>entry.record.id),newest:saved.id,
   expiredRemoved:!await readRecoveryRecord(pending.expired),freshRetained:!!await readRecoveryRecord(pending.fresh)};
 },count);
 assert.deepEqual(records.before,records.intact);
 assert.equal(records.invalid,count);
 assert.deepEqual(records.healthy,[records.newest,...records.intact]);
 assert.equal(records.expiredRemoved,true);
 assert.equal(records.freshRetained,true);
 const reopened=await open(t,{context:page.context()});
 await choose(reopened,records.oldest);
 assert.equal(await reopened.evaluate(()=>cfg.setName),'Synthetic earlier set 1');
});

test('autosave: cleanup cancels when a concurrent tab changes a checkpoint in the validated retention set',async t=>{
 const first=await open(t);await importTracks(first,makeCatalog(60));await saved(first);
 const previous=await first.evaluate(async()=>{
  for(let i=0;i<4;i++)await storeRecoveryPayload(payloadFromSession());
  const {valid}=await listRecoveryCheckpoints();
  return valid.map(entry=>entry.record.id);
 });
 assert.equal(previous.length,5);
 const second=await open(t,{context:first.context()});
 await first.evaluate(()=>{
  const transaction=recoveryTransaction;
  let writes=0;
  recoveryTransaction=async(mode,action)=>{
   if(mode==='readwrite'&&++writes===3)await new Promise(resolve=>{window.finishPruning=resolve;});
   return transaction(mode,action);
  };
  window.checkpointSave=storeRecoveryPayload(payloadFromSession());
 });
 await first.waitForFunction(()=>typeof window.finishPruning==='function');
 await second.evaluate(async id=>{
  const row=await readRecoveryRecord(id);
  await recoveryTransaction('readwrite',(store,done)=>{store.put({...row,text:'{intervening corruption'});done();});
 },previous[0]);
 const checkpoint=await first.evaluate(()=>{window.finishPruning();return window.checkpointSave;});
 assert.equal(checkpoint.cleanupPending,true);
 const statuses=await first.evaluate(async()=>{
  const {valid,invalid}=await listRecoveryCheckpoints();
  return {ids:valid.map(entry=>entry.record.id),invalid};
 });
 assert.deepEqual(statuses,{ids:[checkpoint.id,...previous.slice(1)],invalid:1});
});

test('autosave: Resume preserves working edits if another tab retires the in-flight protection checkpoint',async t=>{
 const first=await open(t);await importTracks(first,makeCatalog(60));const older=await saved(first);
 const second=await open(t,{context:first.context()});
 await first.evaluate(()=>{
  autoSaveReady=false; // Keep the new working edits only in this tab until Resume protects them.
  const prune=pruneRecoveryCheckpoints;
  pruneRecoveryCheckpoints=async checkpoint=>{
   if(checkpoint.reason==='before-recovery'){
    window.protectionId=checkpoint.id;
    await new Promise(resolve=>{window.finishProtection=resolve;});
   }
   return prune(checkpoint);
  };
 });
 await first.locator('#reroll').click();
 const working=await exact(first);
 await first.locator('#refreshRecoveryChoices').click();
 await first.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await first.locator('#recoveryChoices').selectOption(String(older));
 await first.locator('#resumeLastSession').click();
 await first.waitForFunction(()=>typeof window.finishProtection==='function');
 const protectionId=await first.evaluate(()=>window.protectionId);
 const retired=await second.evaluate(async ({older,protectionId})=>{
  const {payload}=await validateRecoveryRecord(await readRecoveryRecord(older));
  for(let update=1;update<=RECOVERY_LIMIT;update++){
   payload.session.frame.cfg.setName='Synthetic concurrent save '+update;
   await storeRecoveryPayload(payload);
  }
  return (await readRecoveryRecord(protectionId))===undefined;
 },{older,protectionId});
 assert.equal(retired,true);
 await first.evaluate(()=>window.finishProtection());
 await first.waitForFunction(()=>!autoRecovering);
 assert.match(await first.locator('#recoveryNotice').textContent(),/Recovery failed:.*checkpoint.*changed or expired/i);
 assert.equal(await exact(first),working);
});

test('autosave: Resume applies before another tab can prune the checkpoint after the final read',async t=>{
 const first=await open(t);await importTracks(first,makeCatalog(60));const older=await saved(first);
 const wanted=await exact(first),second=await open(t,{context:first.context()});
 await first.evaluate(()=>{
  autoSaveReady=false;
  const transaction=recoveryTransaction,prune=pruneRecoveryCheckpoints;
  let confirmNextRead=false;
  pruneRecoveryCheckpoints=async checkpoint=>{
   await prune(checkpoint);
   if(checkpoint.reason==='before-recovery'){
    window.protectionId=checkpoint.id;
    confirmNextRead=true;
   }
  };
  recoveryTransaction=async(mode,action)=>{
   const result=await transaction(mode,action);
   if(confirmNextRead&&mode==='readonly'){
    confirmNextRead=false;
    await new Promise(resolve=>{window.finishProtectionRead=resolve;});
   }
   return result;
  };
 });
 await first.locator('#reroll').click();
 assert.notEqual(await exact(first),wanted);
 await first.locator('#refreshRecoveryChoices').click();
 await first.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await first.locator('#recoveryChoices').selectOption(String(older));
 await first.locator('#resumeLastSession').click();
 await first.waitForFunction(()=>typeof window.finishProtectionRead==='function');
 const stateAtReadCompletion=await exact(first);
 const protectionId=await first.evaluate(()=>window.protectionId);
 const retired=await second.evaluate(async ({older,protectionId})=>{
  const {payload}=await validateRecoveryRecord(await readRecoveryRecord(older));
  for(let update=1;update<=RECOVERY_LIMIT;update++){
   payload.session.frame.cfg.setName='Synthetic post-confirmation save '+update;
   await storeRecoveryPayload(payload);
  }
  return (await readRecoveryRecord(protectionId))===undefined;
 },{older,protectionId});
 await first.evaluate(()=>window.finishProtectionRead());
 await first.waitForFunction(()=>!autoRecovering);
 assert.equal(retired,true);
 assert.equal(stateAtReadCompletion===wanted,true,'Resume must replace the session while the final IndexedDB read transaction still protects it.');
 assert.equal(await exact(first),wanted);
 assert.match(await first.locator('#recoveryNotice').textContent(),/Session resumed explicitly/);
});

test('autosave: real debounced changes, reload, close/reopen and exact 3206-track recovery including histories',async t=>{
 const page=await open(t);await importTracks(page);await page.locator('.studio-nav a[href="#studioWorkspace"]').click();
 await page.locator('#studioProfile').selectOption('build');await page.locator('#studioProfile').selectOption('two');
 const id=await page.evaluate(()=>String(playlist[3].id));await page.locator(`[data-studio-select="${id}"]`).click();await page.locator('#studioPosition').selectOption('5');await page.locator('#studioLock').selectOption('keep');await page.locator('#studioRating').selectOption('8');
 await page.waitForFunction(()=>autoLastSaved&&!autoDirty&&!autoSaving);assert.match(await page.locator('#autoSaveStatus').innerText(),/All Changes Saved/);
 const wanted=await exact(page);await page.reload();await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');assert.equal(await page.evaluate(()=>library.length),0);assert.ok(await page.locator('#studioRecoveryOffer').isVisible());
 await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving&&library.length===3206);assert.equal(await exact(page),wanted);
 const context=page.context();await page.close();const reopened=await open(t,{context});assert.equal(await reopened.evaluate(()=>library.length),0);await reopened.locator('#resumeLastSession').click();await reopened.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving&&library.length===3206);assert.equal(await exact(reopened),wanted);
 await reopened.locator('#undoOrder').click();assert.equal(await reopened.evaluate(id=>cfg.energyRatings[id],id),undefined);
 await reopened.locator('#undoOrder').click();assert.equal(await reopened.evaluate(id=>explicitSelectedLock(id),id),null);
 await reopened.locator('#undoOrder').click();assert.equal(await reopened.evaluate(()=>cfg.manualOrder),null);
});

test('autosave: refresh, swap pins, anchor rebuild, preferences and zero influence recover exactly',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(180));await page.locator('.studio-nav a[href="#studioWorkspace"]').click();
 await page.locator('#studioArtistOptions summary').click();await page.locator('#artistSearch').fill('Fictional Producer 01');await page.locator('#artistAdd').click();await page.locator('#influence').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('[data-studio-select]').first().click();await page.locator('#studioSwap').click();await page.locator('#swapResults [data-use-track]:not([disabled])').first().click();
 const anchor=await page.evaluate(()=>String(playlist[4].id));await page.locator(`[data-studio-select="${anchor}"]`).click();await page.locator('#studioPosition').selectOption('6');
 await page.locator('#suggestMoveNeighbors').click();page.once('dialog',d=>d.accept());await page.locator('#reflowAroundMoved').click();
 await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);const wanted=await exact(page);await saved(page);
 await page.reload();await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving&&library.length===180);assert.equal(await exact(page),wanted);assert.equal(await page.evaluate(()=>cfg.influence),0);
 await page.locator('#restoreFullSet').click();assert.ok(await page.evaluate(()=>!!lastReflow));await page.locator('#restoreReflow').click();assert.equal(await page.evaluate(()=>lastReflow),null);
});

test('autosave: five verified timestamped checkpoints preserve an older accidental-change recovery',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(60));const first=await saved(page);const original=await exact(page);
 const checkpoints=[first];for(let i=0;i<3;i++){await page.locator('#reroll').click();checkpoints.push(await saved(page));}
 assert.equal(await page.evaluate(async()=>{const data=await listRecoveryCheckpoints();return data.valid.length;}),4);
 await choose(page,first);assert.equal(await exact(page),original);
 for(let i=0;i<3;i++){await page.locator('#reroll').click();await saved(page);}
 const metadata=await page.evaluate(async()=>{const {valid}=await listRecoveryCheckpoints();return valid.map(v=>({id:v.record.id,time:v.record.savedAt,scope:v.record.scope}));});assert.equal(metadata.length,5);assert.equal(new Set(metadata.map(r=>r.id)).size,5);assert.ok(metadata.every(r=>Number.isFinite(r.time)&&r.time>0));
});

test('autosave: recovery delayed by storage never replaces a newer edit and saves it afterward',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(60));const first=await saved(page),firstState=await exact(page);
 await page.locator('#reroll').click();await saved(page);
 await page.locator('#refreshRecoveryChoices').click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await page.locator('#recoveryChoices').selectOption(String(first));
 await page.evaluate(()=>{
  const read=readRecoveryRecord;
  readRecoveryRecord=async id=>{
   readRecoveryRecord=read;
   await new Promise(resolve=>{window.finishRecoveryRead=resolve;});
   return read(id);
  };
 });
 await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>autoRecovering&&window.finishRecoveryRead);
 await page.locator('#applicationCompatNotice [data-application-screen="editor"]').click();
 await page.locator('.application-nav [data-application-screen="build"]').click();
 await page.locator('#buildSetName').fill('Synthetic draft entered during recovery');
 const wanted=await exact(page);assert.equal(JSON.parse(wanted).session.frame.cfg.buildDraft.settings.setName,'Synthetic draft entered during recovery');
 await page.evaluate(()=>window.finishRecoveryRead());await page.waitForFunction(()=>!autoRecovering);
 assert.match(await page.locator('#recoveryNotice').textContent(),/Working changes arrived during recovery/);
 assert.equal(await exact(page),wanted);await saved(page);
 const checkpoints=await page.evaluate(async()=>{
  const {valid}=await listRecoveryCheckpoints();return Object.fromEntries(valid.map(({record,payload})=>{delete payload.integrity;return [record.id,JSON.stringify(payload)];}));
 });
 assert.equal(checkpoints[first],firstState);assert.ok(Object.values(checkpoints).includes(wanted));
});

test('autosave: verified recovery keeps newer exclusions after local rule storage hits quota',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(60));
 assert.equal(await page.evaluate(()=>setRecommendationExclusion(library[3],'track')),true);
 await saved(page);
 const latest=await page.evaluate(()=>{
  const store=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(key.startsWith(EXCLUSION_KEY))throw new DOMException('synthetic local quota','QuotaExceededError');
   return store.call(this,key,value);
  };
  return [setRecommendationExclusion(library[7],'track'),setRecommendationExclusion(library[12],'track'),currentExclusions().entries.length];
 });
 assert.deepEqual(latest,[false,false,3]);
 const checkpoint=await saved(page),wanted=await exact(page);
 await page.reload();await page.locator('#appCompatibility').click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await choose(page,checkpoint);
 assert.equal(await exact(page),wanted);
 assert.equal(await page.evaluate(()=>currentExclusions().entries.length),3);
});

test('autosave: opened saved HTML stays exact until explicit resume; recovery metadata is not embedded',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(60));await saved(page);const old=await exact(page),file=await portable(page,'opened-snapshot.html');
 await page.locator('#reroll').click();const latest=await exact(page),id=await saved(page);
 const priorRecords=await page.evaluate(async()=>(await listRecoveryCheckpoints()).valid.map(v=>v.record.id));const reopened=await open(t,{context:page.context(),target:pathToFileURL(file).href});assert.equal(await exact(reopened),old);await reopened.waitForTimeout(800);assert.deepEqual(await reopened.evaluate(async()=>(await listRecoveryCheckpoints()).valid.map(v=>v.record.id)),priorRecords);await choose(reopened,id);assert.equal(await exact(reopened),latest);
 const cleanCopy=await portable(reopened,'recovered-copy.html'),text=await readFile(cleanCopy,'utf8');assert.match(text,/<select id="recoveryChoices"><\/select>/);assert.ok(!text.includes('before-recovery</option>'));
});

test('autosave: unrelated collections stay isolated and same-collection catalog updates retain newer XML',async t=>{
 const page=await open(t);const tracks=makeCatalog(60);await importTracks(page,tracks);const original=await exact(page),a=await saved(page);
 const updated=[...tracks,{...makeCatalog(1)[0],id:'extra',title:'Synthetic Additional Track'}];page.once('dialog',d=>d.accept());await importTracks(page,updated);await saved(page);await choose(page,a);assert.equal(await page.evaluate(()=>library.length),61);assert.ok(await page.evaluate(()=>library.some(t=>t.id==='extra')));assert.equal(await page.evaluate(()=>JSON.stringify(selectionFrame())),JSON.stringify(JSON.parse(original).session.frame));
 // Cancel same-collection confirmation intentionally imports a new namespace.
 page.once('dialog',d=>d.dismiss());await importTracks(page,tracks);await saved(page);const unrelated=await exact(page);
 await page.locator('#refreshRecoveryChoices').click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');assert.ok(await page.locator(`#recoveryChoices option[value="${a}"]`).isDisabled());
 await page.locator('#recoveryChoices').evaluate((el,id)=>el.value=String(id),a);await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering);assert.match(await page.locator('#recoveryNotice').innerText(),/Different collection/);assert.equal(await exact(page),unrelated);
 await page.locator('#undoXmlImport').click();await page.waitForFunction(()=>!importBusy&&library.length===61);const reverted=await exact(page);await saved(page);await page.reload();await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving&&library.length===61);assert.equal(await exact(page),reverted);
});

test('autosave: 10000-track checkpoints work with localStorage denied and reopen exactly',async t=>{
 const page=await open(t,{localDenied:true});const tracks=makeCatalog(10000).map(t=>({...t,title:t.title+' '+('x'.repeat(180))}));await importTracks(page,tracks);await page.locator('#reroll').click();const wanted=await exact(page);await saved(page);assert.match(await page.locator('#autoSaveStatus').innerText(),/All Changes Saved/);
 assert.ok(await page.evaluate(async()=>{const {valid}=await listRecoveryCheckpoints();return valid[0].record.text.length>5000000;}));
 for(let i=0;i<2;i++){await page.locator('#reroll').click();await saved(page);}const latest=await exact(page);assert.equal(await page.evaluate(async()=>(await listRecoveryCheckpoints()).valid.length),3);
 await page.reload();await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving&&library.length===10000);assert.equal(await exact(page),latest);
});

test('autosave: unavailable storage warns while portable HTML still saves and reopens',async t=>{
 const page=await open(t,{denied:true});assert.match(await page.locator('#autoSaveStatus').innerText(),/Save Failed/);await importTracks(page,makeCatalog(36));await page.locator('#reroll').click();await page.evaluate(()=>flushAutoSave());assert.match(await page.locator('#autoSaveDetail').innerText(),/Download Save session HTML/);
 const wanted=await exact(page),path=await portable(page,'storage-denied-autosave.html'),reopened=await open(t,{denied:true,target:pathToFileURL(path).href});assert.equal(await exact(reopened),wanted);
});

test('autosave: quota and read-back failures retain every previously verified checkpoint',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(60));await saved(page);await page.locator('#reroll').click();await saved(page);
 const prior=await page.evaluate(async()=>(await listRecoveryCheckpoints()).valid.map(v=>v.record.id));
 await page.evaluate(()=>{normalRecoveryTransaction=recoveryTransaction;recoveryTransaction=(mode,action)=>mode==='readwrite'?Promise.reject(new DOMException('synthetic quota','QuotaExceededError')):normalRecoveryTransaction(mode,action);});
 await page.locator('#reroll').click();assert.equal(await page.evaluate(()=>flushAutoSave()),false);assert.match(await page.locator('#autoSaveStatus').innerText(),/Save Failed.*quota/);assert.deepEqual(await page.evaluate(async()=>(await listRecoveryCheckpoints()).valid.map(v=>v.record.id)),prior);
 const unsaved=await exact(page);await page.locator('#refreshRecoveryChoices').click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');await page.locator('#recoveryChoices').selectOption(String(prior[0]));await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering);assert.equal(await exact(page),unsaved);assert.match(await page.locator('#recoveryNotice').innerText(),/Recovery failed.*quota/);
 await page.evaluate(()=>{recoveryTransaction=normalRecoveryTransaction;normalRecoveryRead=readRecoveryRecord;readRecoveryRecord=async id=>({...await normalRecoveryRead(id),text:'{synthetic corrupt readback'});});
 assert.equal(await page.evaluate(()=>flushAutoSave()),false);assert.deepEqual(await page.evaluate(async()=>(await listRecoveryCheckpoints()).valid.map(v=>v.record.id)),prior);
 await page.evaluate(()=>readRecoveryRecord=normalRecoveryRead);await saved(page);assert.match(await page.locator('#autoSaveStatus').innerText(),/All Changes Saved/);
});

test('autosave: interrupted promotion and corrupt snapshots are skipped; older verified state remains resumable',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(60));const first=await saved(page),wanted=await exact(page);await page.locator('#reroll').click();const second=await saved(page);
 await page.evaluate(()=>{normalRecoveryTransaction=recoveryTransaction;writeCount=0;recoveryTransaction=(mode,action)=>{if(mode==='readwrite'&&++writeCount===2)return Promise.reject(Error('synthetic interrupted promotion'));return normalRecoveryTransaction(mode,action);};});
 await page.locator('#reroll').click();assert.equal(await page.evaluate(()=>flushAutoSave()),false);await page.evaluate(()=>recoveryTransaction=normalRecoveryTransaction);
 await page.evaluate(async id=>{await recoveryTransaction('readwrite',(store,done)=>{const req=store.get(id);req.onsuccess=()=>{store.put({...req.result,text:'{corrupt'});done();};});},second);
 const reopened=await open(t,{context:page.context()});assert.match(await reopened.locator('#recoveryNotice').innerText(),/corrupted.*ignored/);assert.match(await reopened.locator('#recoveryNotice').innerText(),/interrupted.*ignored/);await choose(reopened,first);assert.equal(await exact(reopened),wanted);
});

test('autosave: failed operations create no partial checkpoint and later changes cannot be marked saved by an older write',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(60));await page.locator('.studio-nav a[href="#studioWorkspace"]').click();await page.locator('[data-studio-select]').first().click();await page.locator('#studioLock').selectOption('position');await saved(page);
 const before=await exact(page),count=await page.evaluate(async()=>(await listRecoveryCheckpoints()).valid.length);await page.locator('#studioDown').click();assert.equal(await exact(page),before);await page.evaluate(()=>flushAutoSave());assert.equal(await page.evaluate(async()=>(await listRecoveryCheckpoints()).valid.length),count);
 await page.evaluate(()=>{originalStoreRecovery=storeRecoveryPayload;delayedOnce=false;storeRecoveryPayload=async(...args)=>{if(!delayedOnce){delayedOnce=true;await new Promise(resolve=>setTimeout(resolve,1000));}return originalStoreRecovery(...args);};});
 await page.locator('#reroll').click();await page.evaluate(()=>{pendingTestSave=flushAutoSave();});await page.locator('#studioProfile').selectOption('waves');const wanted=await exact(page);await page.evaluate(()=>pendingTestSave);assert.ok(await page.evaluate(()=>autoDirty||autoSaving));await saved(page);
 assert.equal(await page.evaluate(async()=>{const {valid}=await listRecoveryCheckpoints();const p=valid[0].payload;delete p.integrity;return JSON.stringify(p);}),wanted);
});

test('autosave: renamed/newer HTML and a restarted persistent Chromium profile can explicitly resume',async t=>{
 const profile=join(temp,'persistent-profile'),renamed=join(temp,'newer-renamed-build.html');await copyFile(new URL(url),renamed);
 const launch=()=>chromium.launchPersistentContext(profile,{headless:true,offline:true,acceptDownloads:true,...(executablePath?{executablePath}:{})});
 let context=await wireContext(t,await launch()),page=await open(t,{context});await importTracks(page,makeCatalog(60));await page.locator('#reroll').click();const wanted=await exact(page);await saved(page);await context.close();
 context=await wireContext(t,await launch());page=await open(t,{context,target:pathToFileURL(renamed).href});assert.equal(await page.evaluate(()=>library.length),0);assert.ok(await page.locator('#studioRecoveryOffer').isVisible());await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving&&library.length===60);assert.equal(await exact(page),wanted);
});

test('autosave: configuration before the first XML can be recovered without a fabricated library',async t=>{
 const page=await open(t);await page.locator('#studioProfile').selectOption('festival');await page.locator('#presets [data-dur="120"]').click();const wanted=await exact(page);await saved(page);
 await page.reload();await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');assert.equal(await page.evaluate(()=>cfg.duration),90);await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving);assert.equal(await exact(page),wanted);assert.equal(await page.evaluate(()=>library.length),0);
});

test('autosave: a real IndexedDB transaction abort rolls back the new checkpoint and retains prior copies',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(60));await saved(page);const prior=await page.evaluate(async()=>(await listRecoveryCheckpoints()).valid.map(v=>v.record.id));
 await page.evaluate(()=>{normalRecoveryTransaction=recoveryTransaction;recoveryTransaction=(mode,action)=>normalRecoveryTransaction(mode,(store,done,abort)=>{if(mode==='readwrite'){store.add({schema:1,workspace:'synthetic',scope:'synthetic',group:'synthetic',verified:false,savedAt:1,text:'incomplete'});abort(Error('synthetic native transaction abort'));}else action(store,done,abort);});});
 await page.locator('#reroll').click();assert.equal(await page.evaluate(()=>flushAutoSave()),false);assert.match(await page.locator('#autoSaveStatus').innerText(),/Save Failed.*abort/);
 await page.evaluate(()=>recoveryTransaction=normalRecoveryTransaction);assert.deepEqual(await page.evaluate(async()=>(await listRecoveryCheckpoints()).valid.map(v=>v.record.id)),prior);assert.equal(await page.evaluate(async()=>{const {pending}=await listRecoveryCheckpoints();return pending;}),0);
});

test('autosave: leaving with pending work warns and staying allows an exact saved reload',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(60));await saved(page);
 await page.evaluate(()=>{normalUnloadStore=storeRecoveryPayload;unloadGate=new Promise(resolve=>releaseUnloadSave=resolve);storeRecoveryPayload=async(...args)=>{await unloadGate;return normalUnloadStore(...args);};});
 await page.locator('#reroll').click();await page.evaluate(()=>{heldUnloadSave=flushAutoSave();});await page.waitForFunction(()=>autoSaving!==null);const wanted=await exact(page);let warned=false;
 page.once('dialog',async dialog=>{warned=dialog.type()==='beforeunload';await dialog.dismiss();});await page.reload({timeout:1500}).catch(()=>{});assert.ok(warned,'Pending work triggers the real browser leave warning');
 await page.evaluate(()=>{releaseUnloadSave();return heldUnloadSave;});await saved(page);await page.reload();await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving&&library.length===60);assert.equal(await exact(page),wanted);
});

test('autosave: unresponsive browser storage times out explicitly and cannot hang a successful XML import',async t=>{
 const page=await open(t,{unresponsive:true});assert.match(await page.locator('#autoSaveStatus').innerText(),/Save Failed.*timed out/);
 await importTracks(page,makeCatalog(36));assert.equal(await page.evaluate(()=>importBusy),false);assert.equal(await page.evaluate(()=>library.length),36);assert.match(await page.locator('#libraryImportMessage').innerText(),/See AutoSave for browser recovery status/);assert.doesNotMatch(await page.locator('#libraryImportMessage').innerText(),/Saved in this browser/);
 assert.equal(await page.evaluate(()=>flushAutoSave()),false);assert.match(await page.locator('#autoSaveStatus').innerText(),/Save Failed.*timed out/);
 const path=await portable(page,'unresponsive-storage.html'),reopened=await open(t,{denied:true,target:pathToFileURL(path).href});assert.equal(await reopened.evaluate(()=>library.length),36);
});

test('autosave: simultaneous tabs never prune each other’s fresh unverified checkpoint',async t=>{
 const first=await open(t);await importTracks(first,makeCatalog(60));await saved(first);
 const second=await open(t,{context:first.context()});await second.locator('#resumeLastSession').click();await second.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving&&library.length===60);
 await first.evaluate(()=>{normalStageRead=readRecoveryRecord;stageHeld=false;stageGate=new Promise(resolve=>releaseStage=resolve);readRecoveryRecord=async id=>{const record=await normalStageRead(id);if(!record.verified&&!stageHeld){stageHeld=true;await stageGate;}return record;};});
 await first.locator('#reroll').click();const expectedFirst=await exact(first);await first.evaluate(()=>{firstTabSave=flushAutoSave();});await first.waitForFunction(()=>stageHeld);
 await second.locator('#studioProfile').selectOption('waves');const expectedSecond=await exact(second),secondId=await saved(second);
 assert.equal(await first.evaluate(()=>{releaseStage();return firstTabSave;}),true);await first.waitForFunction(()=>!autoDirty&&!autoSaving);const firstId=await first.evaluate(()=>autoLastSaved.id);
 const records=await first.evaluate(async()=>{const {valid}=await listRecoveryCheckpoints();return valid.map(v=>{const p=v.payload;delete p.integrity;return {id:v.record.id,text:JSON.stringify(p)};});});
 assert.equal(records.find(r=>r.id===firstId).text,expectedFirst);assert.equal(records.find(r=>r.id===secondId).text,expectedSecond);assert.match(await first.locator('#autoSaveStatus').innerText(),/All Changes Saved/);assert.match(await second.locator('#autoSaveStatus').innerText(),/All Changes Saved/);
});
