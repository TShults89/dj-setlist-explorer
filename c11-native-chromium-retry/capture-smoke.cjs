'use strict';
const {chromium} = require('playwright');
const {capture,sha} = require('../c11-validation-native/src/adapter.cjs');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');

const row = (role, number) => ({caseId:role+'-'+number,role,trackId:String(number),
  sourceSha256:sha('fictional '+number),title:'Generated pilot track',artist:'Fictional reference',bpm:124,
  inputs:{energy:true,fit:true},version:{state:'verified',method:'synthetic fixture',evidence:'Generated demonstration'}});
async function run() {
  const browser=await chromium.launch();
  try {
    const artifact=await fs.readFile('c11-validation-native/tests/contract-fixture.html');
    const freeze={buildSha256:sha(artifact),evidenceVersion:'Synthetic contract v1'};
    const data={schema:2,rubric:'C11-Rev2',synthetic:true,round:1,
      references:[row('reference',1),row('reference',2)],
      rows:Array.from({length:18},(_,i)=>row(i<12?'heldOut':'supplement',i+3))};
    const bundle=await capture(browser,artifact,{manifest:{...data,digest:sha(JSON.stringify(data))},freeze},{synthetic:true});
    assert.equal(bundle.observations.length,18);
    assert.equal(bundle.capture.loadedSha256,freeze.buildSha256);
    assert.equal(bundle.capture.zeroOutbound,true);
    assert.equal(bundle.ratingControls.length,2);
    assert.ok(bundle.ratingControls.every(x=>x.passed));
    console.log(JSON.stringify({nativePlatform:process.platform,nativeArch:process.arch,browser:browser.version(),
      observations:bundle.observations.length,artifact:freeze.buildSha256,transcript:bundle.capture.transcriptSha256}));
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
