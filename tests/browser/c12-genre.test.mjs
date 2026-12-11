import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import test from 'node:test';
import {chromium,firefox,webkit} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {replacementCatalog,toXml} from '../helpers/synthetic.mjs';

test('C12 exact XML and Suggested Swap expose explicit Explore candidates without mutating the set',async t=>{
 const name=process.env.DJ_C12_ENGINE||'chromium';
 const browser=await {chromium,firefox,webkit}[name].launch();
 t.after(()=>browser.close());
 const html=process.env.DJ_C12_HTML?pathToFileURL(process.env.DJ_C12_HTML):await build();
 const digest=createHash('sha256').update(await readFile(html)).digest('hex');
 if(process.env.DJ_C12_HTML_SHA256)assert.equal(digest,process.env.DJ_C12_HTML_SHA256);
 const context=await browser.newContext({offline:name!=='webkit'});
 const requests=[],errors=[];
 await context.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
 const page=await context.newPage();
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(html.href);
 await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await page.locator('.application-nav [data-application-screen="home"]').click();
 await page.locator('[data-home-task="homeImportDialog"]').click();
 await page.locator('#xmlImportMode').selectOption('new');
 const genres=['Tech House','Tech House','Tech House','Techno','Trance','Drum & Bass','Trance / Rock','Country','Country','Country',''];
 const tracks=replacementCatalog().slice(0,genres.length).map((track,i)=>({
  ...track,id:String(i+1),genre:genres[i],title:'Synthetic Explore case '+i,bpm:126,
 }));
 const xml=toXml(tracks).replace('TrackID="9"','TrackID="9" Remixer="Fictional Remixer" Mix="Tech House Mix"')
  .replace('TrackID="10"','TrackID="10" Remixer="Fictional Remixer" Mix="Extended Remix"');
 await page.locator('#newXmlFile').setInputFiles({
  name:'synthetic-c12-explicit.xml',mimeType:'text/xml',buffer:Buffer.from(xml),
 });
 await page.waitForFunction(()=>!importBusy&&libraryInfo.name==='synthetic-c12-explicit.xml');
 await page.locator('#homeImportDialog [data-editor-close]').click();
 await page.locator('.application-nav [data-application-screen="editor"]').click();
 await page.evaluate(()=>{cfg.style='explore';cfg.allGenres=true;cfg.manualOrder=['1','2','3'];updateAndRender();});
 const snapshot=()=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
 const before=await snapshot();
 await page.locator('[data-studio-select="2"]').click();
 await page.locator('#editorSwap').click();
 const options=await page.locator('#swapResults [data-use-track]').evaluateAll(nodes=>nodes.map(node=>node.dataset.useTrack).sort());
 assert.deepEqual(options,['11','4','5','6','9']);
 assert.deepEqual(await page.evaluate(()=>Array.from(lastPool,t=>t.id).sort()),['1','11','2','3','4','5','6','9']);
 await page.locator('[data-swap-tab="manual"]').click();
 await page.locator('#findTrack').fill('Synthetic Explore case 6');
 const ambiguous=page.locator('#catalogue [data-discovery-id="7"]');
 assert.match(await ambiguous.innerText(),/Genre uncertain/);
 assert.equal(await ambiguous.locator('[data-discover-action="swap"]').isEnabled(),true);
 assert.equal(await snapshot(),before);
 assert.deepEqual(errors,[]);
 assert.deepEqual(requests,[]);
 console.log(JSON.stringify({engine:name,browser:browser.version(),htmlSha256:digest,suggestedIds:options,sessionUnchanged:true,zeroOutbound:true}));
});
