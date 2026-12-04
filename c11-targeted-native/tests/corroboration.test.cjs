'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {indexReleaseEvidence}=require('../src/corroboration.cjs');
const {versionState}=require('../src/logic.js');
const proof={state:'verified',sourceSha256:'a'.repeat(64),recordingId:'synthetic-release-version-01',
  method:'rights-cleared release asset',edition:'Synthetic extended edit',
  provenance:'Independent generated-asset inventory',evidence:'Exact fixture bytes from the lawful generator'};
const build=(...records)=>indexReleaseEvidence({schema:1,records});
test('offline evidence joins only an independently documented exact version',()=>{
 const result=build(proof);
 assert.equal(versionState(proof.sourceSha256,result[proof.sourceSha256],false).state,'verified');
 assert.equal(versionState('b'.repeat(64),result['b'.repeat(64)],false).state,'unverified');
 assert.throws(()=>build({...proof,edition:'',provenance:'',evidence:''}),/independent proof/);
 assert.throws(()=>build({...proof,method:'path duration and checksum'}),/independent proof/);
});
test('conflicting independent editions remain conflicting in either import order',()=>{
 const alternative={...proof,edition:'Synthetic radio edit'};
 for(const records of [[proof,alternative],[alternative,proof],[proof,{...proof,state:'conflicting'}]]){
  assert.equal(versionState(proof.sourceSha256,build(...records)[proof.sourceSha256],false).state,'conflicting');
 }
 assert.equal(Object.keys(build({...proof,state:'unverified'})).length,0);
});
