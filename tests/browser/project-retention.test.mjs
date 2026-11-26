import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';

const engine=process.env.DJ_C03_ENGINE||'chromium';let browser,url,offline=true;
before(async()=>{
 url=(await build()).href;
 browser=await {chromium,firefox,webkit}[engine].launch({headless:true,...(engine==='chromium'?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
 if(engine==='webkit')for(const mode of[true,false]){
  const c=await browser.newContext({offline:mode});await c.route(/^https?:\/\//,r=>r.abort());
  try{await(await c.newPage()).goto(url);offline=mode;break;}catch(e){if(!mode)throw e;}finally{await c.close();}
 }
});
after(async()=>await browser?.close());
async function open(t,size=80){
 const c=await browser.newContext({offline,viewport:{width:1050,height:800}}),requests=[],errors=[];
 c.setDefaultTimeout(30000);await c.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});
 c.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());});
 t.after(async()=>{await c.close();assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});
 const p=await c.newPage();await p.goto(url);await p.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await p.locator('#newXmlFile').setInputFiles({name:'synthetic-C03.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(size)))});
 await p.waitForFunction(n=>library.length===n&&!importBusy,size);
 await p.evaluate(()=>{autoSaveReady=false;clearTimeout(autoObserveTimer);clearTimeout(autoSaveTimer);});await p.waitForFunction(()=>!autoSaving);
 await p.evaluate(async()=>{
  moveTrack(6,7);setTrackEnergy(playlist[3].id,'8');
  await withProjectAction(()=>saveProjectAs('Synthetic C03 project'));
  window.c03First=activeProject.current.id;
  window.c03Snapshot=async()=>projectTransaction('readonly',(s,done)=>{
   const out={};for(const name of PROJECT_STORES){const q=s[name].getAll();q.onsuccess=()=>{out[name]=q.result;};const k=s[name].getAllKeys();k.onsuccess=()=>{out[name+'Keys']=k.result;};}done(out);
  });
  window.c03Status=async()=>{
   const rows=[];
   for(const summary of[activeProject.current,...activeProject.versions]){
    const record=await projectTransaction('readonly',(s,done)=>{const q=s.revisions.get(summary.id);q.onsuccess=()=>done(q.result);});
    let readable=true,error='';try{await readProject(activeProject.id,summary===activeProject.current?null:summary.id);}catch(e){readable=false;error=e.message;}
    rows.push({id:summary.id,kind:summary.kind,metadataIntegrity:summary.integrity,storedDigest:record?.text?await shaProjectData(record.text):null,readable,error,catalogs:summary.catalogs});
   }return rows;
  };
 });return {p,c};
}
for(const size of[3206,10000])test('C03 '+size+': corrupt recent saved versions cannot evict the only readable earlier revision',{timeout:120000},async t=>{
 const {p}=await open(t,size);
 const out=await p.evaluate(async()=>{
  for(let i=0;i<12;i++){cfg.setName='Synthetic edit '+i;await saveActiveProjectRevision(payloadFromSession(),'saved');}
  const expected=JSON.stringify((await readProject(activeProject.id,c03First)).payload);
  const damaged=[activeProject.current,...activeProject.versions.filter(v=>v.id!==c03First)];
  await projectTransaction('readwrite',(s,done)=>{for(const v of damaged)s.revisions.put({text:'{synthetic-corrupt'},v.id);done();});
  const before=await c03Status();cfg.setName='Synthetic newly durable save';
  await saveActiveProjectRevision(payloadFromSession(),'saved');
  let retained=false,error='',actualDigest=null;try{const actual=JSON.stringify((await readProject(activeProject.id,c03First)).payload);retained=actual===expected;actualDigest=await shaProjectData(actual);}catch(e){error=e.message;}
  return{size:library.length,first:c03First,retained,error,expectedPayloadDigest:await shaProjectData(expected),actualDigest,before,after:await c03Status(),validCurrent:!!(await readProject(activeProject.id)).payload};
 });t.diagnostic(JSON.stringify(out));assert.ok(out.validCurrent);assert.equal(out.before.filter(v=>v.readable).length,1);
 assert.equal(out.retained,true,'An injected corrupt newer history must not delete the sole exact readable fallback');
});
async function atLimit(p){await p.evaluate(async()=>{for(let i=0;i<12;i++){cfg.setName='Synthetic limit '+i;await saveActiveProjectRevision(payloadFromSession(),'saved');}});}
test('C03 fully valid mixed history keeps deterministic five automatic and twelve explicit revisions',{timeout:120000},async t=>{
 const {p}=await open(t);const out=await p.evaluate(async()=>{
  const order=[];for(const kind of[...Array(14).fill('checkpoint'),...Array(7).fill('automatic')]){await saveActiveProjectRevision(payloadFromSession(),kind);order.unshift({id:activeProject.current.id,kind});}
  const prior=order.slice(1),expected=prior.filter(v=>v.kind==='automatic').slice(0,5).concat(prior.filter(v=>v.kind!=='automatic').slice(0,12)).map(v=>v.id);
  return{expected,actual:activeProject.versions.map(v=>v.id),auto:activeProject.versions.filter(v=>v.kind==='automatic').length,explicit:activeProject.versions.filter(v=>v.kind!=='automatic').length,status:await c03Status()};
 });assert.deepEqual([...out.actual].sort(),out.expected.sort());assert.equal(out.auto,5);assert.equal(out.explicit,12);assert.ok(out.status.every(v=>v.readable));
});
for(const mode of['missing','damaged'])test('C03 '+mode+' shared catalog is verified and atomically repaired without deleting readable history',async t=>{
 const {p}=await open(t);await atLimit(p);
 const out=await p.evaluate(async mode=>{
  const key=activeProject.current.catalogs[0],first=c03First;
  const expected=JSON.stringify((await readProject(activeProject.id,first)).payload);
  await projectTransaction('readwrite',(s,done)=>{mode==='missing'?s.catalogs.delete(key):s.catalogs.put('damaged',key);done();});
  await saveActiveProjectRevision(payloadFromSession(),'saved');
  const after=await c03Status();return{key,after,valid:!!(await readProject(activeProject.id)).payload,oldSurvivors:after.filter(v=>v.id!==activeProject.current.id).length};
 },mode);assert.ok(out.valid);assert.ok(out.after.every(v=>v.readable));assert.equal(out.oldSurvivors,12);
});
test('C03 missing historical-only catalog cannot displace another verified fallback',async t=>{
 const {p}=await open(t);const out=await p.evaluate(async()=>{
  const expected=JSON.stringify((await readProject(activeProject.id)).payload);
  const foreign=payloadFromSession();foreign.library=foreign.library.map(t=>({...t,title:'Synthetic historical '+t.title}));foreign.info.revision=await catalogRevision(foreign.library);
  await saveActiveProjectRevision(foreign,'saved');const missing=activeProject.current.catalogs[0];
  for(let i=0;i<11;i++)await saveActiveProjectRevision(payloadFromSession(),'saved');
  await projectTransaction('readwrite',(s,done)=>{s.catalogs.delete(missing);done();});
  // Corrupt every more recent body; only the original remains readable.
  await projectTransaction('readwrite',(s,done)=>{for(const v of[activeProject.current,...activeProject.versions])if(v.id!==c03First)s.revisions.put({text:'broken'},v.id);done();});
  await saveActiveProjectRevision(payloadFromSession(),'saved');
  return{retained:JSON.stringify((await readProject(activeProject.id,c03First)).payload)===expected,history:await c03Status()};
 });assert.ok(out.retained);assert.equal(out.history.length,2);
});
test('C03 hashing failure cancels pruning and preserves the previous durable version, then retry succeeds',async t=>{
 const {p}=await open(t);await atLimit(p);const before=await p.evaluate(()=>c03Snapshot());
 const out=await p.evaluate(async()=>{
  const original=unpackProjectRevision;let calls=0;
  unpackProjectRevision=async(...args)=>{if(++calls===2)throw Error('Synthetic unavailable integrity reader');return original(...args);};
  let error='';try{await saveActiveProjectRevision(payloadFromSession(),'saved');}catch(e){error=e.message;}finally{unpackProjectRevision=original;}
  return{error,snapshot:await c03Snapshot()};
 });assert.match(out.error,/verify project history.*retry/i);assert.ok(JSON.stringify(out.snapshot)===JSON.stringify(before));await p.evaluate(()=>saveActiveProjectRevision(payloadFromSession(),'saved'));
});
for(const mode of['body','catalog','token'])test('C03 concurrent '+mode+' change cancels a stale pruning decision without deleting fallback',async t=>{
 const {p,c}=await open(t);await atLimit(p);
 const target=await p.evaluate(()=>({id:activeProject.id,old:c03First,body:activeProject.current.id,key:activeProject.current.catalogs[0]}));
 await p.evaluate(()=>{window.c03Plan=planProjectRetention;planProjectRetention=async(...args)=>{const v=await c03Plan(...args);await new Promise(resolve=>window.c03Release=resolve);return v;};window.c03Save=saveActiveProjectRevision(payloadFromSession(),'saved').then(()=>'',e=>e.message);});
 await p.waitForFunction(()=>!!window.c03Release);
 const q=await c.newPage();await q.goto(url);await q.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await q.evaluate(async({mode,target})=>{await projectTransaction('readwrite',(s,done)=>{
  if(mode==='body')s.revisions.put({text:'Synthetic concurrent corruption'},target.body);
  if(mode==='catalog')s.catalogs.put('Synthetic concurrent catalog change',target.key);
  if(mode==='token'){const r=s.projects.get(target.id);r.onsuccess=()=>s.projects.put({...r.result,token:projectId(),name:'Synthetic renamed elsewhere'},target.id);}
  done();
 });},{mode,target});
 const before=await p.evaluate(()=>c03Snapshot());
 const error=await p.evaluate(async()=>{planProjectRetention=c03Plan;c03Release();return c03Save;});assert.match(error,/changed.*(?:retry|reopen)/i);
 assert.ok(JSON.stringify(await p.evaluate(()=>c03Snapshot()))===JSON.stringify(before));
 await p.evaluate(async()=>{activeProject=(await listProjects()).projects.find(x=>x.id===activeProject.id);await saveActiveProjectRevision(payloadFromSession(),'saved');});
 assert.equal(await p.evaluate(()=>!!activeProject.versions.find(v=>v.id===c03First)),mode!=='token'&&mode!=='catalog');
});
for(const mode of['quota','abort'])test('C03 '+mode+' during publication rolls back new head, pruning and catalog writes together',async t=>{
 const {p}=await open(t);await atLimit(p);const before=await p.evaluate(()=>c03Snapshot());
 const error=await p.evaluate(async mode=>{
  const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){if(this.name==='projects'){if(mode==='quota')throw new DOMException('Synthetic project quota','QuotaExceededError');this.transaction.abort();}return put.apply(this,args);};
  let error='';try{await saveActiveProjectRevision(payloadFromSession(),'saved');}catch(e){error=e.message;}finally{IDBObjectStore.prototype.put=put;}return error;
 },mode);assert.ok(error.length>0,'Publication must reject, not report success');assert.ok(JSON.stringify(await p.evaluate(()=>c03Snapshot()))===JSON.stringify(before));
 await p.evaluate(()=>saveActiveProjectRevision(payloadFromSession(),'saved'));
});
test('C03 damaged head metadata and invalid new payload cannot delete historical data',async t=>{
 const {p}=await open(t);await atLimit(p);
 const invalid=await p.evaluate(async()=>{const x=await packProjectRevision(payloadFromSession());x.text='tampered';try{await writeProjectRevision(x,activeProject,activeProject.name);}catch(e){return e.message;}});assert.match(invalid,/integrity/);
 await p.evaluate(()=>projectTransaction('readwrite',(s,done)=>{s.projects.put({...activeProject,name:''},activeProject.id);done();}));const before=await p.evaluate(()=>c03Snapshot());
 const message=await p.evaluate(async()=>{try{await saveActiveProjectRevision(payloadFromSession(),'saved');}catch(e){return e.message;}});assert.match(message,/project name|metadata/i);assert.ok(JSON.stringify(await p.evaluate(()=>c03Snapshot()))===JSON.stringify(before));
});
test('C03 restored version retains displaced state and shared catalogs across independent branches and garbage collection',async t=>{
 const {p}=await open(t);const out=await p.evaluate(async()=>{
  const source=activeProject.id,first=activeProject.current.id,initial=JSON.stringify((await readProject(source)).payload);
  await withProjectAction(()=>saveProjectAs('Synthetic independent branch'));const branch=activeProject.id;
  moveTrack(7,8);const modified=JSON.stringify(payloadFromSession());await saveActiveProjectRevision(payloadFromSession(),'saved');
  const displaced=activeProject.current.id,old=activeProject.versions[0].id;
  await withProjectAction(()=>restoreSavedProjectVersion(branch,old));
  const exact=JSON.stringify(payloadFromSession())===initial,prior=JSON.stringify((await readProject(branch,displaced)).payload)===modified;
  const sourceExact=JSON.stringify((await readProject(source)).payload)===initial;
  await deleteStoredProject((await readProject(source)).head);
  return{exact,prior,sourceExact,branchReadable:!!(await readProject(branch)).payload};
 });assert.deepEqual(out,{exact:true,prior:true,sourceExact:true,branchReadable:true});
});
test('C03 one corrupt automatic version does not consume a verified retention slot',async t=>{
 const {p}=await open(t);const out=await p.evaluate(async()=>{
  activeProject=await writeProjectRevision(await packProjectRevision(payloadFromSession()),{id:projectId(),token:null},'Synthetic automatic',{kind:'automatic'});
  const first=activeProject.current.id;for(let i=0;i<5;i++){cfg.setName='Synthetic auto '+i;await saveActiveProjectRevision(payloadFromSession(),'automatic');}
  const expected=JSON.stringify((await readProject(activeProject.id,first)).payload);
  await projectTransaction('readwrite',(s,done)=>{s.revisions.put({text:'corrupt'},activeProject.current.id);done();});
  await saveActiveProjectRevision(payloadFromSession(),'automatic');
  let retained=false;try{retained=JSON.stringify((await readProject(activeProject.id,first)).payload)===expected;}catch{}
  return{retained,versions:await c03Status()};
 });assert.equal(out.retained,true,'Corrupt automatic history must not crowd out the fifth valid prior version');assert.equal(out.versions.filter(v=>v.kind==='automatic'&&v.readable).length,6);
});
