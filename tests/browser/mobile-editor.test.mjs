import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';

test('coarse editor controls, modal focus and exact validated edits at phone and desktop dimensions',async t=>{
 const browser=await chromium.launch();
 t.after(()=>browser.close());
 const html=process.env.DJ_W5_MOBILE_HTML?pathToFileURL(process.env.DJ_W5_MOBILE_HTML):await build();
 const digest=createHash('sha256').update(await readFile(html)).digest('hex');
 for(const [width,height,touch] of [[320,568,true],[390,844,true],[844,390,true],[1050,850,false]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,offline:true});
  const requests=[],page=await context.newPage();
  await context.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});
  const activate=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
  try{
   await page.goto(html.href);
   await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
   await activate('[data-home-task="homeImportDialog"]');
   await page.locator('#newXmlFile').setInputFiles({name:'synthetic-mobile.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(180)))});
   await page.waitForFunction(()=>!importBusy&&library.length===180);
   await activate('#homeImportDialog [data-editor-close]');
   const savedId=await page.evaluate(async()=>{
    await saveProjectAs('Synthetic phone set');
    return activeProject.id;
   });
   const durable=(target=page)=>target.evaluate(async id=>JSON.stringify((await readProject(id)).payload),savedId);
   const durableBefore=await durable();
   await activate('.application-nav [data-application-screen="editor"]');
   const initial=await page.evaluate(()=>playlist.map(t=>t.id));
   const row=id=>'[data-studio-select="'+id+'"]';
   await activate(row(initial[0]));
   const payload=()=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
   const frame=await payload();
   const layout=await page.evaluate(()=>{
    const buttons=[...document.querySelectorAll('#editorToolbar button,#editorTrackBar button')].filter(control=>control.checkVisibility());
    const rects=buttons.map(control=>[control.getBoundingClientRect().width,control.getBoundingClientRect().height]);
    return {minWidth:Math.min(...rects.map(v=>v[0])),minHeight:Math.min(...rects.map(v=>v[1])),
     viewport:document.documentElement.clientWidth,pageWidth:document.documentElement.scrollWidth,
     listHeight:document.getElementById('studioList').getBoundingClientRect().height};
   });
   if(touch){assert.ok(layout.minWidth>=44,JSON.stringify(layout));assert.ok(layout.minHeight>=44,JSON.stringify(layout));}
   assert.equal(layout.pageWidth,layout.viewport);
   assert.ok(layout.listHeight>=70,JSON.stringify(layout));
   assert.match(await page.getByRole('group',{name:/^#1 · Synthetic Track/}).getAttribute('aria-labelledby'),/editorSelectedTitle/);
   await activate('#editorTrackMore');
   assert.ok(await page.getByRole('dialog',{name:'More track actions'}).isVisible());
   assert.match(await page.locator('#editorTrackDialog').getAttribute('aria-describedby'),/studioTrackTitle/);
   await page.keyboard.press('Escape');
   await page.waitForFunction(()=>document.activeElement.id==='editorTrackMore');
   await activate('#editorTrackMore');
   const adjacent=await page.evaluate(()=>new Promise(resolve=>{
    const dialog=document.getElementById('editorTrackDialog');
    dialog.addEventListener('close',()=>resolve(document.activeElement.id),{once:true});
    dialog.close();
    document.getElementById('editorMove').focus();
   }));
   assert.equal(adjacent,'editorMove','a queued close must preserve an intentional next control');
   await page.locator('#editorMove').focus();
   await page.keyboard.press('Enter');
   await page.waitForFunction(()=>document.activeElement.id==='studioPosition');
   await activate('#editorTrackDialog [data-editor-close]');
   await page.waitForFunction(()=>document.activeElement.id==='editorMove');
   assert.equal(await payload(),frame);
   assert.equal(await durable(),durableBefore);
   await activate('#editorProtection');
   await page.locator('#studioLock').selectOption('position');
   await activate('#editorTrackDialog [data-editor-close]');
   const protectedFrame=await payload();
   assert.ok(await page.locator('#editorSwap').isDisabled());
   await activate('#editorMove');
   assert.ok(await page.locator('#studioPosition').isDisabled());
   await page.keyboard.press('Escape');
   assert.equal(await payload(),protectedFrame);
   await activate('#editorProtection');
   await page.locator('#studioLock').selectOption('none');
   await activate('#editorTrackDialog [data-editor-close]');
   await activate('#editorMove');
   await page.locator('#studioPosition').selectOption('3');
   await activate('#editorTrackDialog [data-editor-close]');
   assert.deepEqual(await page.evaluate(()=>playlist.map(t=>t.id)),[...initial.slice(1,4),initial[0],...initial.slice(4)]);
   const movedFrame=await payload();
   assert.notEqual(movedFrame,protectedFrame);
   assert.equal(await page.evaluate(()=>flushAutoSave(true)),true);
   assert.equal(await durable(),movedFrame);
   await activate('#undoOrder');
   assert.deepEqual(await page.evaluate(()=>playlist.map(t=>t.id)),initial);
   assert.equal(await page.evaluate(()=>flushAutoSave(true)),true);
   const undoneFrame=await payload();
   assert.equal(await durable(),undoneFrame);
   const reopened=await context.newPage();
   await reopened.goto(html.href);
   await reopened.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
   assert.equal(await reopened.evaluate(id=>openSavedProject(id),savedId),true);
   assert.equal(await reopened.evaluate(()=>JSON.stringify(payloadFromSession())),undoneFrame);
   assert.equal(await durable(reopened),undoneFrame);
   assert.deepEqual(requests,[]);
   console.log(JSON.stringify({width,height,touch,artifactSha256:digest,...layout,exactUntouchedPayload:true,protectedMoveRefused:true,protectedSwapDisabled:true,moveUndoExact:true,exactIndexedDBAndNamedReopen:true}));
  }finally{await context.close();}
 }
});
