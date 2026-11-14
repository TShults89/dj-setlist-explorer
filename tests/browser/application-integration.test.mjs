import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';

let browser,url;
before(async()=>{
 url=(await build()).href;
 browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
});
after(async()=>await browser?.close());

async function open(t,width,height,blockStorage=false){
 const context=await browser.newContext({offline:true,acceptDownloads:true,hasTouch:width===390,viewport:{width,height}});
 context.setDefaultTimeout(15000);
 const errors=[],requests=[];
 if(blockStorage)await context.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw Error('Synthetic storage unavailable');}}));
 await context.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
 context.on('page',page=>{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.type()==='beforeunload'?dialog.accept():dialog.dismiss());
 });
 t.after(async()=>{await context.close();assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);});
 const page=await context.newPage();
 await page.goto(url);
 await ready(page);
 return page;
}
const ready=page=>page.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
const task=(page,id)=>page.locator('[data-home-task="'+id+'"]').click();
const done=(page,id)=>page.locator('#'+id+' [data-editor-close]').click();
const nav=(page,screen)=>page.locator('.application-nav [data-application-screen="'+screen+'"]').click();
const exact=page=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
const ids=page=>page.evaluate(()=>playlist.map(track=>track.id));
async function uploadXml(page,tracks,name){
 await page.locator('#homeImportDialog #newXmlFile').setInputFiles({name,mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});
 await page.waitForFunction(()=>!importBusy);
}
async function portable(t,page,selector){
 const directory=await mkdtemp(join(tmpdir(),'dj-final-integration-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const event=page.waitForEvent('download');
 await page.locator(selector).click();
 const file=join(directory,'synthetic-portable-session.html');
 await(await event).saveAs(file);
 return file;
}
async function restoreHtml(page,name,buffer){
 await page.locator('#homeBackupsDialog #oldHtmlFile').setInputFiles({name,mimeType:'text/html',buffer});
 await page.waitForFunction(()=>!importBusy);
}

for(const [width,height] of [[1440,900],[1050,800],[390,844]]){
 for(const count of [3206,10000]){
  test('four-screen integration '+width+'×'+height+', '+count+' tracks',async t=>{
   const page=await open(t,width,height);
   assert.equal(await page.locator('.application-nav [data-application-screen]').count(),4);
   assert.ok(await page.locator('#homeContinue').isDisabled());
   await task(page,'homeImportDialog');
   assert.equal(await page.locator('#xmlImportMode').inputValue(),'new');
   await uploadXml(page,makeCatalog(count),'synthetic-integration.xml');
   assert.match(await page.locator('#homeImportDialog .home-task-notice').innerText(),/ACTIVE LIBRARY VERIFIED/);
   await done(page,'homeImportDialog');
   await page.locator('#homeContinue').click();
   await page.locator('[data-studio-select]').nth(2).click();
   const before=await exact(page);
   const view=await page.evaluate(()=>captureStudioView());
   await nav(page,'insights');
   assert.ok(await page.locator('#insightEnergySlot #chart').isVisible());
   assert.equal(await page.locator('#studioBpmChart polyline').count(),2);
   assert.equal(await page.locator('#insightLedgerDetails').getAttribute('open'),null);
   await nav(page,'home');
   assert.match(await page.locator('#homeTrackCount').innerText(),new RegExp(count.toLocaleString()));
   await task(page,'homeVerifyDialog');
   assert.match(await page.locator('#libraryAuditSignature').innerText(),/Catalog signature: [A-F0-9]{8}/);
   await page.keyboard.press('Escape');
   await page.waitForFunction(()=>document.activeElement.id==='homeVerify');
   await page.locator('#homeContinue').click();
   assert.equal(await page.evaluate(()=>studioSelectedId),view.id);
   assert.equal(await page.locator('#studioList').evaluate(list=>list.scrollTop),view.scroll);
   assert.ok(await page.locator('#studioList').evaluate(list=>list.clientHeight>=300));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.equal(await exact(page),before);
  });
 }
}

test('Home preserves work on a failed update and restores exact data from Import Undo and portable HTML',async t=>{
 const page=await open(t,1440,900);
 const tracks=makeCatalog(3206);
 await task(page,'homeImportDialog');
 await uploadXml(page,tracks,'synthetic-first.xml');
 await done(page,'homeImportDialog');
 await page.locator('#appStartNewSet').click();
 await page.locator('#buildSetName').fill('Synthetic opening set');
 await page.locator('[data-build-open="buildTracks"]').click();
 await page.locator('#buildTrackSearch').fill('Track 03100');
 await page.locator('[data-build-add-track="3100"]').click();
 await page.locator('#buildTracks [data-build-close]').click();
 await page.locator('[data-build-track="3100"][data-placement-field="placement"]').selectOption('opening');
 await page.locator('[data-build-track="3100"][data-placement-field="locked"]').check();
 await page.locator('#buildGenerate').click();
 assert.equal((await ids(page))[0],'3100');
 await nav(page,'home');
 const before=await exact(page),order=await ids(page);
 await task(page,'homeBackupsDialog');
 const file=await portable(t,page,'#homeBackupsDialog [data-save-session]');
 const saved=await page.context().newPage();
 await saved.goto(pathToFileURL(file).href);
 await ready(saved);
 assert.equal(await exact(saved),before);
 assert.equal(await saved.locator('dialog[open]').count(),0);
 assert.equal(await saved.locator('#homeImportDialog #newXmlFile').count(),1);
 assert.match(await saved.locator('#homeSetName').innerText(),/Synthetic opening set/);
 await saved.close();
 await done(page,'homeBackupsDialog');
 await task(page,'homeImportDialog');
 assert.equal(await page.locator('#xmlImportMode').inputValue(),'update');
 const unrelated=tracks.map(track=>({...track,title:'Unrelated Fictional '+track.title}));
 await uploadXml(page,unrelated,'synthetic-unrelated.xml');
 assert.match(await page.locator('#homeImportDialog .home-task-notice').innerText(),/No corroborated TrackIDs/);
 assert.equal(await exact(page),before);
 const update=tracks.map(track=>track.id==='3206'?{...track,label:'Fictional Updated Label'}:track);
 const scope=await page.evaluate(()=>collectionScope());
 await uploadXml(page,update,'synthetic-updated.xml');
 assert.deepEqual(await ids(page),order);
 assert.equal(await page.evaluate(()=>collectionScope()),scope);
 assert.match(await page.locator('#homeImportDialog .home-task-notice').innerText(),/exact prior set retained/);
 await page.locator('#undoXmlImport').click();
 await page.waitForFunction(()=>!importBusy);
 assert.deepEqual(await ids(page),order);
 assert.equal(await page.evaluate(()=>libraryInfo.name),'synthetic-first.xml');
 await done(page,'homeImportDialog');
 await task(page,'homeBackupsDialog');
 await restoreHtml(page,'synthetic-invalid.html',Buffer.from('<html><title>No saved session</title></html>'));
 assert.match(await page.locator('#homeBackupsDialog .home-task-notice').innerText(),/Could not restore/);
 assert.deepEqual(await ids(page),order);
 await restoreHtml(page,'synthetic-portable-session.html',await readFile(file));
 assert.deepEqual(await ids(page),order);
 assert.equal(await page.evaluate(()=>cfg.mustPlay[0].id),'3100');
 await done(page,'homeBackupsDialog');
 assert.equal(await page.locator('#homeSetName').innerText(),'Synthetic opening set');
});

test('Insights warning focuses the exact row, preserves navigation, and legacy rating is available from Editor',async t=>{
 const page=await open(t,1050,800);
 await task(page,'homeImportDialog');
 await uploadXml(page,makeCatalog(10000),'synthetic-keys.xml');
 await done(page,'homeImportDialog');
 await page.locator('#homeContinue').click();
 await page.locator('[data-studio-select]').nth(4).click();
 await page.locator('#studioList').evaluate(list=>{list.scrollTop=170;});
 const before=await exact(page),view=await page.evaluate(()=>captureStudioView());
 await nav(page,'insights');
 const warningCount=await page.locator('#studioWarnings [data-warning-kind]').count();
 assert.ok(warningCount>0);
 assert.match(await page.locator('#flowCheck strong').textContent(),new RegExp(' '+warningCount+' potential issue'));
 await page.locator('#insightWarningFilter').selectOption('key');
 const warning=page.locator('[data-warning-kind="key"]').last();
 const track=await warning.locator('[data-insight-track]').getAttribute('data-insight-track');
 assert.match(await warning.innerText(),/Review key/);
 await page.locator('#studioInsights a[href="#studioWorkspace"]').click();
 assert.equal(await page.evaluate(()=>studioSelectedId),view.id);
 assert.equal(await page.locator('#studioList').evaluate(list=>list.scrollTop),view.scroll);
 await nav(page,'insights');
 assert.equal(await page.locator('#insightWarningFilter').inputValue(),'key');
 await warning.locator('[data-insight-track]').click();
 assert.equal(await page.evaluate(()=>studioSelectedId),track);
 assert.equal(await page.evaluate(()=>document.activeElement.id),'editorTrackMore');
 assert.equal(await exact(page),before);
 await page.locator('#refreshOrder').click();
 await page.waitForFunction(()=>!refreshBusy);
 assert.ok(!(await ids(page)).includes(track));
 await page.locator('#editorMore').click();
 await page.locator('#editorRatePrevious').click();
 assert.equal(await page.evaluate(()=>document.activeElement.id),'studioRating');
 await page.locator('#studioRating').selectOption('7');
 assert.equal(await page.evaluate(track=>cfg.energyRatings[track],track),7);
 await done(page,'editorTrackDialog');
});

test('Home resumes a verified browser checkpoint explicitly and exposes backup when storage is denied',async t=>{
 const page=await open(t,390,844);
 await task(page,'homeImportDialog');
 await uploadXml(page,makeCatalog(3206),'synthetic-recovery.xml');
 await done(page,'homeImportDialog');
 await page.locator('#homeContinue').click();
 const track=await page.locator('[data-studio-select]').nth(3).getAttribute('data-studio-select');
 await page.locator('[data-studio-select="'+track+'"]').click();
 await page.locator('#editorMove').click();
 await page.locator('#studioPosition').selectOption('6');
 await done(page,'editorTrackDialog');
 await page.evaluate(()=>flushAutoSave());
 await page.waitForFunction(()=>!autoDirty&&!autoSaving&&!!autoLastSaved);
 const before=await exact(page);
 await page.reload();
 await ready(page);
 assert.equal(await page.evaluate(()=>library.length),0);
 assert.equal(await page.locator('#homeOpenRecovery').innerText(),'Resume Last Session');
 await page.locator('#openBrowserRecovery').click();
 assert.equal(await page.locator('#homeRecoveryDialog #restoreBrowserSession').count(),1);
 assert.equal(await page.locator('#homeBackupsDialog #restoreBrowserSession').count(),0);
 await page.locator('#resumeLastSession').click();
 await page.waitForFunction(()=>!autoRecovering&&applicationView.screen==='editor');
 assert.equal(await exact(page),before);
 await nav(page,'home');
 await task(page,'homeImportDialog');
 await page.locator('#xmlImportMode').selectOption('new');
 const unrelated=makeCatalog(3206).map(track=>({...track,title:'Unrelated Fictional '+track.title}));
 await uploadXml(page,unrelated,'synthetic-different-collection.xml');
 await done(page,'homeImportDialog');
 const different=await exact(page);
 await page.locator('#homeOpenRecovery').click();
 await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 const old=page.locator('#recoveryChoices option').filter({hasText:'synthetic-recovery.xml'}).first();
 assert.ok(await old.isDisabled());
 assert.equal(await exact(page),different);
 await done(page,'homeRecoveryDialog');
 const denied=await open(t,390,844,true);
 assert.match(await denied.locator('#homeRecoverySummary').innerText(),/storage needs attention/);
 await denied.locator('#openBrowserRecovery').click();
 assert.match(await denied.locator('#recoveryNotice').innerText(),/unavailable/);
 assert.ok(await denied.locator('#resumeLastSession').isDisabled());
 await done(denied,'homeRecoveryDialog');
 await task(denied,'homeBackupsDialog');
 assert.ok(await denied.locator('#homeBackupsDialog [data-save-session]').isEnabled());
});
