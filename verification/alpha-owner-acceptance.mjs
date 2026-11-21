import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
const source=resolve(process.env.DJ_SOURCE||'.');
const {chromium,firefox,webkit}=await import(pathToFileURL(join(source,'node_modules/playwright/index.mjs')));
const {makeCatalog,toXml,placementCatalog}=await import(pathToFileURL(join(source,'tests/helpers/synthetic.mjs')));

const html=resolve(process.env.DJ_HTML||'../owner/DJ_Setlist_Explorer_Clean_Alpha_Corrections.html');
const url=pathToFileURL(html).href;
const digest=async()=>createHash('sha256').update(await readFile(html)).digest('hex');
const sha=await digest();
const scratch=await mkdtemp(join(tmpdir(),'dj-owner-'));
const ready=page=>page.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
const payload=page=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
const order=page=>page.evaluate(()=>playlist.map(track=>track.id));
const nav=(page,screen)=>page.locator('.application-nav [data-application-screen="'+screen+'"]').click();

async function contextFor(browser,engine){
 const context=await browser.newContext({offline:engine!=='WebKit',proxy:{server:'http://127.0.0.1:9'},acceptDownloads:true,viewport:{width:1050,height:800}});
 context.setDefaultTimeout(20000);
 const requests=[],errors=[];
 await context.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
 context.on('page',page=>{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
 });
 return {context,requests,errors};
}
async function importXml(page,size){
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-acceptance.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(size)))});
 await page.waitForFunction(count=>library.length===count&&!importBusy,size);
}
async function open(context,target=url){
 const page=await context.newPage();
 await page.goto(target);await ready(page);return page;
}
async function smoke(browser,engine){
 const {context,requests,errors}=await contextFor(browser,engine);
 try{
  const page=await open(context);
  assert.equal(await page.locator('#sessionData').textContent(),'null');
  assert.deepEqual(await page.evaluate(()=>[library.length,playlist.length]),[0,0]);
  assert.equal(await page.locator('#studioProfile option').count(),11);
  await page.locator('[data-home-task="homeImportDialog"]').click();
  await importXml(page,3206);
  await page.locator('#homeImportDialog [data-editor-close]').click();
  await page.locator('#homeContinue').click();
  const before=await order(page),excluded=before[5];
  await page.locator('[data-studio-select="'+excluded+'"]').click();
  await page.locator('#editorTrackMore').click();
  await page.locator('#editorExclusionActions summary').click();
  await page.locator('#editorExclusionActions [data-exclusion-mode="track"]').click();
  await page.keyboard.press('Escape');
  assert.deepEqual(await order(page),before);
  await page.locator('#refreshOrder').click();
  await page.waitForFunction(()=>!refreshBusy);
  assert.ok(!(await order(page)).includes(excluded));
  await page.locator('#editorMore').click();
  await page.locator('[data-editor-command="restoreFullSet"]').click();
  assert.deepEqual(await order(page),before);
  assert.deepEqual(await page.evaluate(()=>currentExclusions().entries.map(item=>item.key)),[excluded]);
  const expected=await payload(page);
  await page.evaluate(()=>flushAutoSave());
  await page.waitForFunction(()=>!autoSaving&&!autoDirty&&autoLastSaved);
  await nav(page,'home');
  await page.locator('[data-home-task="homeBackupsDialog"]').click();
  const file=page.waitForEvent('download');
  await page.locator('#homeBackupsDialog [data-save-session]').click();
  const portable=join(scratch,engine+'-synthetic-portable.html');
  await (await file).saveAs(portable);
  const reopened=await open(context,pathToFileURL(portable).href);
  assert.equal(await payload(reopened),expected);
  await reopened.close();
  await page.reload();await ready(page);
  assert.equal(await page.evaluate(()=>library.length),0);
  await page.locator('#homeOpenRecovery').click();
  await page.locator('#resumeLastSession').click();
  await page.waitForFunction(()=>!autoRecovering&&applicationView.screen==='editor');
  assert.equal(await payload(page),expected);
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  assert.equal(await digest(),sha);
  console.log(JSON.stringify({type:'smoke',engine,version:browser.version(),sha256:sha,appHttpRequests:0,cleanStart:true,xmlTracks:3206,exactRestore:true}));
 }finally{await context.close();}
}
async function benchmark(browser,size){
 const {context,requests,errors}=await contextFor(browser,'Chromium');
 try{
  const page=await open(context),cdp=await context.newCDPSession(page);
  const heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');return (await cdp.send('Runtime.getHeapUsage')).usedSize;};
  await page.locator('#appCompatibility').click();await importXml(page,size);
  await page.evaluate(async()=>{if(autoSaving)await autoSaving;autoSaveReady=false;});
  const workload=await page.evaluate(async()=>{
   const started=performance.now();
   for(let i=0;i<8;i++){refreshEntireSet();while(refreshBusy)await new Promise(resolve=>setTimeout(resolve,10));}
   const refreshMs=performance.now()-started;
   const rerollStarted=performance.now();
   for(let i=0;i<15;i++)document.getElementById('reroll').click();
   const rerollMs=performance.now()-rerollStarted;
   const undoStarted=performance.now();
   for(let i=0;i<8;i++)undoManualEdit();
   const undoMs=performance.now()-undoStarted;
   const session=payloadFromSession();
   const text=await encodeProjectFile('Synthetic benchmark',session);
   await decodeProjectFile(text);
   const prepared=await packProjectRevision(session);
   for(let i=0;i<40;i++)await writeProjectRevision(prepared,{id:projectId(),token:null},'Synthetic Set '+i,{kind:'saved'});
   let head=await writeProjectRevision(prepared,{id:projectId(),token:null},'Synthetic History',{kind:'saved'});
   for(let i=0;i<10;i++)head=await writeProjectRevision(prepared,head,head.name,{kind:'checkpoint'});
   const projects=(await listProjects()).projects;
   for(const row of projects.slice(0,8)){
    const {payload}=await readProject(row.id);
    if(payload.session.frame.playlist.join()!==session.session.frame.playlist.join())throw Error('Project changed track order');
    sessionTransaction(()=>applyPortableSession(payload,true));
   }
   for(const version of head.versions.slice(0,3))await readProject(head.id,version.id);
   const checkpoint=await storeRecoveryPayload(session),row=await readRecoveryRecord(checkpoint.id);
   await recoveryTransaction('readwrite',(store,done)=>{
    for(let i=0;i<16;i++){
     const workspace='synthetic file '+i,{id,...copy}=row;
     store.add({...copy,workspace,group:recoveryGroup(workspace,row.scope)});
    }
    done();
   });
   return {refreshMs,rerollMs,undoMs,projects:projects.length,versions:head.versions.length,checkpointId:checkpoint.id};
  });
  const beforeHeap=await heap();
  const listing=await page.evaluate(async()=>{
   const started=performance.now();
   window.benchmarkListed=await listRecoveryCheckpoints({summaries:true});
   return {listMs:performance.now()-started,records:window.benchmarkListed.valid.length};
  });
  const retainedHeap=await heap()-beforeHeap;
  await page.evaluate(()=>{delete window.benchmarkListed;});
  const expected=await payload(page),download=page.waitForEvent('download'),portableStarted=performance.now();
  await page.locator('#saveUpdatedHtml').click();
  const backup=join(scratch,'synthetic-benchmark-'+size+'.html');
  await (await download).saveAs(backup);
  const reopened=await open(context,pathToFileURL(backup).href);
  assert.equal(await payload(reopened),expected);
  const portableSaveReopenMs=performance.now()-portableStarted;
  const resumed=await open(context);
  await resumed.locator('#homeOpenRecovery').click();
  await resumed.locator('#recoveryChoices').selectOption(String(workload.checkpointId));
  await resumed.locator('#resumeLastSession').click();
  await resumed.waitForFunction(()=>!autoRecovering&&!autoSaving&&!autoDirty&&applicationView.screen==='editor');
  assert.equal(await payload(resumed),expected);
  await resumed.evaluate(()=>{autoSaveReady=false;document.getElementById('reroll').click();});
  assert.notEqual(await payload(resumed),expected);
  await resumed.evaluate(async id=>{
   await refreshRecoveryChoices();
   document.getElementById('recoveryChoices').value=String(id);
  },workload.checkpointId);
  const protectedStarted=performance.now();
  await resumed.evaluate(()=>resumeRecoveryCheckpoint());
  const protectedResumeMs=performance.now()-protectedStarted;
  assert.equal(await payload(resumed),expected);
  await resumed.close();await reopened.close();
  const retention=await page.evaluate(async()=>{
   const payload=payloadFromSession(),saves=[];
   for(let i=0;i<7;i++){
    const started=performance.now(),saved=await storeRecoveryPayload(payload);
    if(saved.cleanupPending)throw Error('Checkpoint cleanup unexpectedly deferred');
    saves.push(performance.now()-started);
   }
   const {valid}=await listRecoveryCheckpoints({summaries:true,active:[]});
   return {saturatedSaveMs:saves.slice(-3),retained:valid.filter(({record})=>record.workspace===recoveryWorkspace()).length};
  });
  assert.equal(workload.projects,41);
  assert.equal(workload.versions,10);
  assert.equal(listing.records,17);
  assert.equal(retention.retained,5);
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  assert.equal(await digest(),sha);
  console.log(JSON.stringify({type:'benchmark',size,...workload,...listing,retainedHeap,portableSaveReopenMs,protectedResumeMs,...retention,exactRecovery:true,appHttpRequests:0}));
 }finally{await context.close();}
}

async function corrections(browser,engine,size){
 const {context,requests,errors}=await contextFor(browser,engine);
 try{
  const page=await open(context);
  await page.locator('[data-home-task="homeImportDialog"]').click();
  await page.locator('#newXmlFile').setInputFiles({name:'synthetic-corrective.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(placementCatalog(size)))});
  await page.waitForFunction(n=>library.length===n&&!importBusy,size);
  await page.locator('#homeImportDialog [data-editor-close]').click();
  await page.locator('#appStartNewSet').click();
  await page.locator('#buildProfile').selectOption('festival');
  await page.locator('[data-build-open="buildAdvanced"]').click();
  await page.locator('[data-build-field="start"]').fill('125');
  await page.locator('[data-build-field="peak"]').fill('132');
  await page.locator('#buildAdvanced [data-build-close]').click();
  await page.locator('[data-build-open="buildTracks"]').click();
  for(const [id,title] of [['1','Synthetic Dotted Signal'],['2','Synthetic Skyline']]){
   await page.locator('#buildTrackSearch').fill(title);
   await page.locator('[data-build-add-track="'+id+'"]').click();
  }
  await page.locator('#buildTracks [data-build-close]').click();
  await page.locator('[data-build-track="1"][data-placement-field="placement"]').selectOption('middle');
  await page.locator('[data-build-track="2"][data-placement-field="placement"]').selectOption('closing');
  const generationStarted=performance.now();
  await page.locator('#buildGenerate').click();
  await page.locator('#application-editor').waitFor();
  const flexibleGenerationMs=performance.now()-generationStarted;
  assert.ok(await page.evaluate(()=>playlist.findIndex(t=>t.id==='2')>=22));
  assert.ok(await page.evaluate(()=>Math.abs(playlist.findIndex(t=>t.id==='1')/24-.5)<=.15));
  const original=await payload(page);
  const selected=await page.evaluate(()=>playlist[3].id);
  await page.locator('[data-studio-select="'+selected+'"]').click();
  await page.locator('#editorMove').click();
  await page.locator('#studioPosition').selectOption('6');
  await page.locator('#editorTrackDialog [data-editor-close]').click();
  const moved=await payload(page),beforeSwap=await order(page);
  const slot=beforeSwap.indexOf(selected);
  const swapStarted=performance.now();
  await page.locator('#editorSwap').click();
  await page.locator('#swapResults [data-use-track]:not([disabled])').first().click();
  const swapMs=performance.now()-swapStarted;
  const swapped=await payload(page),afterSwap=await order(page);
  assert.notEqual(afterSwap[slot],selected);
  assert.deepEqual(afterSwap.filter((_,i)=>i!==slot),beforeSwap.filter((_,i)=>i!==slot));
  await page.locator('#refreshOrder').click();
  await page.waitForFunction(()=>!refreshBusy);
  assert.ok((await order(page)).includes('1')&&(await order(page)).includes('2'));
  assert.equal(await page.locator('#undoOrder').textContent(),'Undo refresh');
  const undoStarted=performance.now();
  await page.locator('#undoOrder').click();assert.equal(await payload(page),swapped);
  await page.locator('#undoOrder').click();assert.equal(await payload(page),moved);
  await page.locator('#undoOrder').click();assert.equal(await payload(page),original);
  const mixedUndoMs=performance.now()-undoStarted;
  await page.locator('#projectSave').click();
  await page.locator('#projectName').fill('Synthetic source');
  await page.locator('#projectNameForm [type=submit]').click();
  await page.waitForFunction(()=>activeProject?.name==='Synthetic source'&&!projectBusy&&!autoSaving&&!autoDirty);
  const source=await page.evaluate(async()=>({id:activeProject.id,record:JSON.stringify(await readProject(activeProject.id))}));
  await page.evaluate(()=>{document.getElementById('reroll').click();document.getElementById('editorSaveAs').click();});
  const branch=await payload(page);
  await page.waitForTimeout(900);
  assert.equal(await page.evaluate(async id=>JSON.stringify(await readProject(id)),source.id),source.record);
  const saveAsStarted=performance.now();
  await page.locator('#projectName').fill('Synthetic variation');
  await page.locator('#projectNameForm [type=submit]').click();
  await page.waitForFunction(()=>activeProject?.name==='Synthetic variation'&&!projectBusy);
  const saveAsMs=performance.now()-saveAsStarted;
  assert.notEqual(await page.evaluate(()=>activeProject.id),source.id);
  assert.equal(await payload(page),branch);
  assert.equal(await page.evaluate(async()=>JSON.stringify((await readProject(activeProject.id)).payload)),branch);
  await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);
  await page.evaluate(()=>flushAutoSave(true));await page.waitForFunction(()=>!autoDirty&&!autoSaving);
  assert.equal(await page.evaluate(async id=>JSON.stringify(await readProject(id)),source.id),source.record);
  const expected=await payload(page);
  await nav(page,'home');await page.locator('[data-home-task="homeBackupsDialog"]').click();
  const download=page.waitForEvent('download');
  await page.locator('#homeBackupsDialog [data-save-session]').click();
  const file=join(scratch,engine+'-'+size+'-corrections.html');await(await download).saveAs(file);
  const restored=await open(context,pathToFileURL(file).href);
  assert.equal(await payload(restored),expected);
  assert.equal(await restored.locator('#editorSaveAs').count(),1);
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  assert.equal(await digest(),sha);
  console.log(JSON.stringify({type:'corrective-smoke',engine,size,sha256:sha,flexiblePlacement:true,selectedSlotOnlySwap:true,mixedExactUndo:true,saveAsIsolation:true,portableRestore:true,flexibleGenerationMs,swapMs,mixedUndoMs,saveAsMs,appHttpRequests:0}));
 }finally{await context.close();}
}

try{
 for(const [name,driver] of [['Chromium',chromium],['Firefox',firefox],['WebKit',webkit]]){
  if(process.env.DJ_ENGINES&&!process.env.DJ_ENGINES.split(',').includes(name))continue;
  const browser=await driver.launch({executablePath:name==='Chromium'?process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:undefined});
  try{await smoke(browser,name);for(const size of [3206,10000])await corrections(browser,name,size);if(name==='Chromium')for(const size of [3206,10000])await benchmark(browser,size);}
  finally{await browser.close();}
 }
}finally{await rm(scratch,{recursive:true,force:true});}

