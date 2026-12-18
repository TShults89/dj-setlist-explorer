import assert from 'node:assert/strict';
import test from 'node:test';
import {chromium} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';

test('Q01 Insights observes the exact rendered legacy consumer and an independent shadow',async t=>{
 const browser=await chromium.launch();
 t.after(()=>browser.close());
 for(const count of [3206,10000]){
  const context=await browser.newContext({offline:true});
  try{
  const requests=[],page=await context.newPage();
  await context.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});
  await page.goto((await build()).href);
  await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
  const tracks=makeCatalog(count);
  Object.assign(tracks[0],{id:'0007',bpm:0,key:'',genre:'House / Rock',artist:'Fictional Pair & Other',title:'Synthetic Écho (Fictional Cobalt Remix)'});
  Object.assign(tracks[1],{id:'9007199254740993',bpm:126,key:'8A'});
  Object.assign(tracks[2],{bpm:128,key:'8B'});
  Object.assign(tracks[3],{bpm:132,key:'2B'});
  const bytes=toXml(tracks).replace('TrackID="0007"','TrackID="0007" Remixer="Fictional Cobalt" Mix="Remix"');
  await page.locator('[data-home-task="homeImportDialog"]').click();
  await page.locator('#newXmlFile').setInputFiles({name:'q01-fictional.xml',mimeType:'application/xml',buffer:Buffer.from(bytes)});
  await page.waitForFunction(size=>!importBusy&&library.length===size,count);
  await page.locator('#homeImportDialog [data-editor-close]').click();
  await page.evaluate(()=>{
   cfg.manualOrder=['0007','9007199254740993','3','4'];
   cfg.energyRatings={'0007':8};
   cfg.locks=[{id:'0007',mode:'position',slot:0,position:0}];
   cfg.preferredArtists=['Fictional Missing Artist'];
   updateAndRender();
  });
  await page.locator('.application-nav [data-application-screen="insights"]').click();
  const record=await page.evaluate(()=>{
   const before=JSON.stringify(payloadFromSession()), exportBefore=csv(), storage=Object.entries(localStorage);
   const original=insightMusicalFacts;
   const domBefore=document.getElementById('studioInsights').innerHTML;
   try{
    insightMusicalFacts=()=>{throw Error('Facts computed without opt-in');};
    renderMusicalInsights();
   }finally{insightMusicalFacts=original;}
   let observation;
   try{
    receiveQ01Insights=(facts,legacy,dom)=>{observation={facts,legacy,dom,frozen:Object.isFrozen(facts.rows[0].track.identity)};};
    renderMusicalInsights();
   }finally{receiveQ01Insights=null;}
   return {...observation, optInRestored:receiveQ01Insights===null, domUnchanged:document.getElementById('studioInsights').innerHTML===domBefore, unchanged:JSON.stringify(payloadFromSession())===before&&csv()===exportBefore&&
    JSON.stringify(Object.entries(localStorage))===JSON.stringify(storage)};
  });
  assert.ok(record.unchanged&&record.frozen&&record.optInRestored&&record.domUnchanged);
  assert.equal(record.facts.version,1);
  assert.ok(record.facts.rows.every(r=>r.track.version===1));
  assert.deepEqual(record.facts.keys,{compatible:1,incompatible:1,unknown:1,known:2});
  assert.deepEqual(record.facts.keys,record.legacy.keys);
  assert.deepEqual(record.facts.rows.map(r=>r.track.identity.sourceTrackId),record.legacy.rows.map(r=>r.track.id));
  for(const [i,row] of record.facts.rows.entries()){
   const legacy=record.legacy.rows[i];
   assert.equal(row.track.tempo.legacy,legacy.track.bpm);
   assert.equal(row.track.energy.legacy,legacy.energy);
   assert.equal(row.target.energy,legacy.target);
   assert.equal(row.target.tempo,legacy.targetBpm);
   assert.equal(row.transition.harmonic,legacy.keyState);
  }
  assert.equal(record.facts.rows[0].track.tempo.observed,null);
  assert.equal(record.facts.rows[0].track.energy.evidence,'personal-rating');
  assert.equal(record.facts.rows[0].track.recording.version.status,'credited');
  assert.equal(record.facts.rows[0].track.recording.evidence.source,'rekordbox-xml');
  assert.deepEqual(record.facts.rows[0].track.recording.credits,['Fictional Pair & Other']);
  assert.equal(record.facts.rows[0].track.genre.canonical.state,'ambiguous');
  assert.equal(record.facts.rows[0].track.identity.collectionId,record.legacy.rows[0].track.collectionId);
  assert.equal(record.facts.rows[1].transition.tempoDelta,null);
  assert.equal(record.facts.rows[2].transition.tempoDelta,2);
  const c=record.facts.capacity;
  assert.equal(record.dom.pool,c.candidates.toLocaleString()+' eligible candidate entries for free slots · '+c.families.toLocaleString()+
   ' distinct recording families including protected songs. '+c.protected+' protected songs, '+c.reserved+
   ' pool entries reserved, '+c.exceptions+' protected exceptions outside ordinary candidacy.');
  assert.match(record.dom.harmonic,/1\/2 compatible adjacent keys · 1 unknown/);
  assert.match(record.dom.constraints,/Fictional Missing Artist/);
  assert.deepEqual(requests,[]);
  console.log(JSON.stringify({count,factsVersion:record.facts.version,optInOnly:true,rows:record.facts.rows.length,keys:record.facts.keys,capacity:c,unchanged:true,zeroOutbound:true}));
 }finally{await context.close();}
 }
});
