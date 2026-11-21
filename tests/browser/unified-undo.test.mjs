import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';

let browser,url;
before(async()=>{
 url=(await build()).href;
 browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
});
after(async()=>browser?.close());
const exact=page=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
async function open(t){
 const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1050,height:800}});
 const errors=[],requests=[];
 await context.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
 context.on('page',page=>{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
 });
 t.after(async()=>{await context.close();assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);});
 const page=await context.newPage();await page.goto(url);
 await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await page.locator('[data-home-task="homeImportDialog"]').click();
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-unified-undo.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(3206)))});
 await page.waitForFunction(()=>library.length===3206&&!importBusy);
 await page.locator('#homeImportDialog [data-editor-close]').click();
 await page.locator('#homeContinue').click();
 return page;
}

test('editor primary Undo reverses mixed move, swap and refresh, including exact project persistence',async t=>{
 const page=await open(t),original=await exact(page);
 const id=await page.evaluate(()=>playlist[3].id);
 await page.locator('[data-studio-select="'+id+'"]').click();
 await page.locator('#editorMove').click();
 await page.locator('#studioPosition').selectOption('6');
 await page.locator('#editorTrackDialog [data-editor-close]').click();
 assert.equal(await page.locator('#undoOrder').textContent(),'Undo move');
 const moved=await exact(page);
 await page.locator('#editorSwap').click();
 await page.locator('#swapResults [data-use-track]:not([disabled])').first().click();
 assert.equal(await page.locator('#undoOrder').textContent(),'Undo swap');
 const swapped=await exact(page);
 await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);
 assert.equal(await page.locator('#undoOrder').textContent(),'Undo refresh');
 const refreshed=await exact(page);
 await page.locator('#projectSave').click();
 await page.locator('#projectName').fill('Synthetic undo chronology');
 await page.locator('#projectNameForm [type=submit]').click();
 await page.waitForFunction(()=>activeProject?.name==='Synthetic undo chronology'&&!projectBusy);
 await page.reload();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await page.getByRole('button',{name:'Open Synthetic undo chronology',exact:true}).click();
 await page.locator('#application-editor').waitFor();
 assert.equal(await exact(page),refreshed);
 await page.locator('#undoOrder').click();assert.equal(await exact(page),swapped);
 await page.locator('#undoOrder').click();assert.equal(await exact(page),moved);
 await page.locator('#undoOrder').click();assert.equal(await exact(page),original);
 await page.waitForFunction(()=>!autoDirty&&!autoSaving);
 assert.equal(await page.evaluate(async()=>JSON.stringify((await readProject(activeProject.id)).payload)),original);
});

test('valid XML TrackIDs named like history markers remain durably saveable',async t=>{
 const page=await open(t);
 const tracks=makeCatalog(80);tracks[0].id='editOrder';tracks[1].id='editLabel';
 await page.locator('.application-nav [data-application-screen="home"]').click();
 await page.locator('[data-home-task="homeImportDialog"]').click();
 await page.locator('#xmlImportMode').selectOption('new');
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-marker-ids.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});
 await page.waitForFunction(()=>library.length===80&&!importBusy);
 await page.locator('#homeImportDialog [data-editor-close]').click();
 await page.locator('#homeContinue').click();
 await page.evaluate(()=>{setTrackEnergy('editOrder','9');setTrackEnergy('editLabel','8');moveTrack(3,5);});
 const saved=await page.evaluate(()=>flushAutoSave());
 assert.equal(saved,true,await page.locator('#autoSaveStatus').textContent());
 assert.equal(await page.evaluate(async()=>{
  const {payload}=await validateRecoveryRecord(await readRecoveryRecord(autoLastSaved.id));
  return JSON.stringify(payload.session)===JSON.stringify(payloadFromSession().session);
 }),true);
});
