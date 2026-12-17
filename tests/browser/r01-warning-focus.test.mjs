import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {chromium, firefox, webkit} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';

test('warning keyboard activation reveals the exact track and focuses its actions at both widths', async t => {
 const engine = process.env.DJ_R01_ENGINE || 'chromium';
 const browser=await {chromium,firefox,webkit}[engine].launch();
 t.after(()=>browser.close());
 const html=await build();
 const hash=createHash('sha256').update(await readFile(html)).digest('hex');
 for(const width of [390,1050]){
  const context=await browser.newContext({offline:engine!=='webkit',viewport:{width,height:850}});
  const requests=[];
  await context.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
  const page=await context.newPage();
  try{
   await page.goto(html.href);
   await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
   await page.locator('[data-home-task="homeImportDialog"]').click();
   const tracks=makeCatalog(180);
   Object.assign(tracks[0],{bpm:126,key:'8A'});
   Object.assign(tracks[1],{bpm:126,key:'2B'});
   await page.locator('#newXmlFile').setInputFiles({name:'synthetic-focus.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});
   await page.waitForFunction(()=>!importBusy&&library.length===180);
   await page.locator('#homeImportDialog [data-editor-close]').click();
   await page.evaluate(()=>{cfg.manualOrder=['1','2','3'];updateAndRender();});
   const payload=()=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
   const before=await payload();
   await page.locator('.application-nav [data-application-screen="insights"]').click();
   const warning=page.getByRole('button',{name:'Review Synthetic Track 00002',exact:true}).first();
   assert.ok(await warning.isVisible());
   await warning.focus();
   await page.keyboard.press('Enter');
   assert.equal(await page.evaluate(()=>studioSelectedId),'2');
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'editorTrackMore');
   assert.ok(await page.locator('#editorTrackMore').isVisible());
   await page.locator('#editorSwap').click();
   await page.waitForFunction(()=>!document.getElementById('swapBackdrop').hidden && document.activeElement?.id==='closeSwap');
   await page.locator('#closeSwap').click();
   await page.waitForFunction(()=>document.activeElement?.id==='editorSwap');
   await page.locator('#editorMove').focus();
   await page.keyboard.press('Enter');
   assert.ok(await page.locator('#editorTrackDialog').isVisible());
   await page.keyboard.press('Escape');
   assert.ok(!await page.locator('#editorTrackDialog').isVisible());
   await page.locator('[data-application-screen="home"]').click();
   await page.locator('#appCompatibility').click();
   assert.ok(await page.locator('#applicationCompatNotice').isVisible());
   assert.ok(!await page.locator('#editorTrackMore').isVisible());
   await page.locator('#applicationCompatNotice [data-application-screen="editor"]').click();
   assert.equal(await page.evaluate(()=>studioSelectedId),'2');
   assert.equal(await payload(),before);
   assert.deepEqual(requests,[]);
   console.log(JSON.stringify({engine,browser:browser.version(),width,sha256:hash,selected:'2',exactPayload:true}));
  }finally{await context.close();}
 }
});
