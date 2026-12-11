import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {chromium,firefox,webkit} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';

async function open(t){
 const engine=process.env.DJ_C13_ENGINE||'chromium';
 const browser=await {chromium,firefox,webkit}[engine].launch();
 t.after(()=>browser.close());
 const context=await browser.newContext({offline:engine!=='webkit',viewport:{width:1250,height:850}});
 const outbound=[],errors=[];
 await context.route(/^https?:\/\//,route=>{outbound.push(route.request().url());return route.abort();});
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(error.message));
 t.after(()=>{assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);});
 const html=await build();
 await page.goto(html.href);
 await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 const rows=makeCatalog(180);
 rows[0].artist='Fictional Amber & Fictional Ash';
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-c13-followup.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(rows))});
 await page.waitForFunction(()=>!importBusy&&library.length===180);
 console.log(JSON.stringify({engine,browser:browser.version(),htmlSha256:createHash('sha256').update(await readFile(html)).digest('hex')}));
 return page;
}

test('WA-COUNT-01 shows requested and bounded targets and requires a fresh confirmation', async t=>{
 const page=await open(t), before=await page.evaluate(()=>playlist.map(t=>t.id));
 let accept=false;
 const dialogs=[];
 page.on('dialog',dialog=>{
  if(dialog.type()!=='confirm')return dialog.dismiss();
  dialogs.push(dialog.message());
  return accept?dialog.accept():dialog.dismiss();
 });
 await page.locator('#appStartNewSet').click();
 const duration=page.locator('[data-build-field="duration"]');
 const interval=page.locator('[data-build-field="interval"]');
 await duration.fill('1');
 await page.locator('[data-build-open="buildAdvanced"]').click();
 await interval.fill('120');
 await page.locator('#buildAdvanced [data-build-close]').click();
 assert.match(await page.locator('#buildCountPreview').textContent(),/Requested 0.*effective target is 7/);
 await page.locator('#buildGenerate').click();
 await page.waitForFunction(()=>document.querySelector('#buildError').textContent.includes('Bounded generation cancelled'));
 assert.deepEqual(await page.evaluate(()=>playlist.map(t=>t.id)),before);
 assert.match(dialogs[0], /Requested 0.*effective target is 7/);
 accept=true;
 await page.locator('#buildGenerate').click();
 await page.locator('#application-editor').waitFor();
 assert.deepEqual(await page.evaluate(()=>[cfg.duration,cfg.interval,playlist.length]),[1,120,7]);
 await page.locator('.application-nav [data-application-screen="home"]').click();
 await page.locator('#appStartNewSet').click();
 await duration.fill('120');
 await page.locator('[data-build-open="buildAdvanced"]').click();
 await interval.fill('0.1');
 await page.locator('#buildAdvanced [data-build-close]').click();
 assert.match(await page.locator('#buildCountPreview').textContent(),/Requested 1200.*effective target is 70/);
 await page.locator('#buildGenerate').click();
 await page.locator('#application-editor').waitFor();
 assert.deepEqual(await page.evaluate(()=>[cfg.duration,cfg.interval,playlist.length]),[120,0.1,70]);
 assert.match(dialogs.at(-1),/Requested 1200.*effective target is 70/);
});

test('INS-TIMING keeps exact manual order and saved spacing input across edits and Refresh', async t=>{
 const page=await open(t);
 const read=()=>page.evaluate(()=>({ids:playlist.map(track=>track.id),interval:cfg.interval,duration:cfg.duration,description:document.querySelector('#studioTimingDefinitions').textContent}));
 const previous=await read();
 const extra=await page.evaluate(()=>library.find(track=>!playlist.includes(track)&&!playlist.some(item=>recordingKey(item)===recordingKey(track))).id);
 await page.evaluate(id=>{openAddPicker(id);document.getElementById('addPosition').value='0';confirmAddPicker();},extra);
 const added=await read();
 assert.deepEqual(added.ids,[extra,...previous.ids]);
 assert.equal(added.interval,previous.interval);
 assert.match(added.description,/Actual performance timing is unknown/);
 assert.match(added.description,new RegExp((added.duration/added.ids.length).toFixed(2)));
 await page.evaluate(()=>removeTrack(0));
 assert.deepEqual((await read()).ids,previous.ids);
 await page.evaluate(()=>refreshEntireSet());
 await page.waitForFunction(()=>!refreshBusy);
 const latest=await read();
 assert.equal(latest.ids.length,Math.round(previous.duration/previous.interval));
 assert.equal(latest.interval,previous.interval);
 assert.equal(latest.duration,previous.duration);
});

test('WA-INS-09 stays current and legacy peak remains exact through reopen, ratings and locks', async t=>{
 const page=await open(t);
 await page.evaluate(()=>{
  cfg.manualOrder=playlist.map(track=>track.id);
  cfg.preferredArtists=['Fictional Amber'];cfg.energy=1;
  updateAndRender();
 });
 const read=()=>page.evaluate(()=>({peak:cfg.energy,ids:playlist.map(track=>track.id),issue:document.querySelector('#studioCurrentConstraints').textContent}));
 const before=await read(), first=before.ids[0];
 assert.match(before.issue,/unresolved artist credit/i);
 await page.evaluate(id=>setTrackEnergy(id,1),first);
 await page.evaluate(id=>changeSettings(()=>{cfg.locks=[{id,mode:'keep',position:0,slot:0}];}),first);
 assert.deepEqual(await read(),before);
 await page.evaluate(()=>undoManualEdit());
 assert.deepEqual(await read(),before);
 const payload=await page.evaluate(()=>JSON.stringify(payloadFromSession()));
 await page.reload();
 await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await page.evaluate(value=>applyPortableSession(JSON.parse(value),true),payload);
 assert.deepEqual(await read(),before);
 await page.evaluate(()=>refreshEntireSet());
 await page.waitForFunction(()=>!refreshBusy);
 assert.match(await page.locator('#refreshResult').textContent(),/saved planning peak is below 2.8/);
 assert.deepEqual(await read(),before);
 await page.evaluate(()=>changeSettings(()=>{cfg.preferredArtists=[];}));
 assert.equal((await read()).issue,'');
 assert.deepEqual((await read()).ids,before.ids);
 await page.evaluate(id=>setTrackEnergy(id,10),first);
 assert.equal(await page.evaluate(id=>cfg.energyRatings[id],first),10);
});

test('active artist and capacity evidence follows temporary exclusion changes and consumption', async t=>{
 const page=await open(t);
 const before=await page.evaluate(()=>{
  cfg.preferredArtists=['Fictional Producer 18'];
  cfg.manualOrder=library.filter(track=>track.artist!==cfg.preferredArtists[0]).slice(0,7).map(track=>track.id);
  updateAndRender();
  return JSON.stringify(payloadFromSession());
 });
 const status=page.locator('#studioCurrentConstraints');
 const pool=page.locator('#planningPoolDetails');
 const originalIssue=await status.textContent(),originalPool=await pool.textContent();
 assert.match(originalIssue,/Fictional Producer 18/);
 await page.evaluate(()=>library.filter(t=>preferredDirectIds.has(t.id)).forEach(t=>notThisTime(t,'next')));
 assert.match(await status.textContent(),/no credited recordings pass the current generation filters/);
 assert.notEqual(await pool.textContent(),originalPool);
 await page.evaluate(()=>finishRecommendationCycle('next'));
 assert.equal(await status.textContent(),originalIssue);
 assert.equal(await pool.textContent(),originalPool);
 assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),before);
});
