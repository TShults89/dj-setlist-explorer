import assert from 'node:assert/strict';
import test from 'node:test';
import {chromium} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';

async function open(t){
 const browser=await chromium.launch();
 t.after(()=>browser.close());
 const context=await browser.newContext({offline:true});
 const requests=[],errors=[];
 await context.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(error.message));
 t.after(()=>{assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});
 await page.goto((await build()).href);
 await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-c13.xml',mimeType:'text/xml',
  buffer:Buffer.from(toXml(makeCatalog(180)))});
 await page.waitForFunction(()=>!importBusy&&library.length===180);
 return page;
}

test('WA-DIR-01 Build states the actual Festival opening target and updates it from pending settings',async t=>{
 const page=await open(t);
 await page.locator('#appStartNewSet').click();
 await page.locator('#buildProfile').selectOption('festival');
 await page.locator('[data-build-open="buildAdvanced"]').click();
 await page.locator('[data-build-field="start"]').fill('120');
 await page.locator('[data-build-field="peak"]').fill('140');
 assert.match(await page.locator('#buildAdvanced').innerText(),/Opening target: 126 BPM/);
 await page.locator('[data-build-field="peak"]').fill('130');
 assert.match(await page.locator('#buildAdvanced').innerText(),/Opening target: 123 BPM/);
 assert.equal(await page.evaluate(()=>cfg.start),122,'preview leaves committed settings alone');
 await page.locator('#buildAdvanced [data-build-close]').click();
 await page.locator('#buildProfile').selectOption('steady');
 assert.match(await page.locator('#buildProfileHint').innerText(),/Opening target: 120 BPM/);
});

test('UX-RESET Compatibility Reset restores DJ-led without replacing a saved style during reopen',async t=>{
 const page=await open(t);
 await page.locator('#appCompatibility').click();
 await page.evaluate(()=>{changeSettings(()=>{cfg.style='blend';});
  localStorage.setItem('c13-synthetic-saved-style',JSON.stringify(payloadFromSession()));});
 await page.evaluate(()=>document.querySelector('#reset').click());
 assert.equal(await page.evaluate(()=>cfg.style),'auto');
 await page.evaluate(()=>applyPortableSession(JSON.parse(localStorage.getItem('c13-synthetic-saved-style')),true));
 assert.equal(await page.evaluate(()=>cfg.style),'blend','explicitly saved style survives the existing restore path');
});
