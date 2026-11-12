import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
let browser,url;
before(async()=>{url=(await build()).href;browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});});
after(async()=>await browser?.close());
for(const [width,height,count] of [[1440,900,3206],[1050,800,10000],[390,844,3206]])test(`application shell ${width}x${height}: real library, navigation and exact session preservation`,async()=>{
 const context=await browser.newContext({offline:true,viewport:{width,height},acceptDownloads:true});const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await context.route(/^https?:\/\//,r=>r.abort());
 try{
 await page.goto(url);await page.waitForFunction(()=>document.body.dataset.sessionReady==='true');
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-foundation.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(count)))});await page.waitForFunction(n=>library.length===n&&!importBusy,count);
 await page.locator('.application-nav [data-application-screen="editor"]').first().click();await page.locator('[data-studio-select]').first().click();
 await page.evaluate(()=>document.getElementById('studioList').scrollTop=130);
 const prior=await page.evaluate(()=>({data:JSON.stringify(payloadFromSession()),selected:studioSelectedId,scroll:document.getElementById('studioList').scrollTop}));
 for(const screen of ['build','insights','home','editor']){await page.locator(`.application-nav [data-application-screen="${screen}"]`).first().click();assert.equal(await page.locator('.application-screen:visible').count(),1);assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),prior.data);}
 assert.equal(await page.evaluate(()=>studioSelectedId),prior.selected);assert.equal(await page.locator('#studioList').evaluate(e=>e.scrollTop),prior.scroll);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('.application-nav [data-application-screen=insights]').click();const review=page.locator('[data-insight-track]').first(),reviewId=await review.getAttribute('data-insight-track');await review.click();await page.waitForFunction(id=>applicationView.screen==='editor'&&studioSelectedId===id,reviewId);assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),prior.data);
 await page.locator('.application-nav [data-application-screen=home]').click();
 await page.locator('#appCompatibility').click();assert.ok(await page.locator('.studio-nav').isVisible());assert.ok(await page.locator('#studioTracks tr').count()>0);
 await page.locator('#applicationCompatNotice button').click();assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),prior.data);
 await page.locator('.application-nav [data-application-screen="home"]').click();await page.locator('[data-home-task="homeBackupsDialog"]').click();const download=page.waitForEvent('download');await page.locator('#homeBackupsDialog [data-save-session]').click();const dir=await mkdtemp(join(tmpdir(),'dj-foundation-'));const file=join(dir,'synthetic-session.html');await(await download).saveAs(file);const saved=await context.newPage();await saved.goto('file://'+file);await saved.waitForFunction(()=>document.body.dataset.sessionReady==='true');assert.equal(await saved.evaluate(()=>JSON.stringify(payloadFromSession())),prior.data);assert.equal(await saved.locator('#applicationShell').count(),1);assert.equal(await saved.locator('#studioWorkspace').count(),1);assert.deepEqual(errors,[]);await rm(dir,{recursive:true,force:true});
 }finally{await context.close();}
});
