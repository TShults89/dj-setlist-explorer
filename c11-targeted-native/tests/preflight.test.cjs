'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {createHash}=require('node:crypto');
const os=require('node:os');
const path=require('node:path');
const {prepareInventory}=require('../src/preflight.cjs');
const {indexReleaseEvidence}=require('../src/corroboration.cjs');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

test('preflight checks authorized bytes and provenance, excludes unsupported claims, and fails closed on conflicting editions',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'c11-originals-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const asset='generated exact release',proof='generated independently catalogued edition';
 await fs.writeFile(path.join(root,'track.wav'),asset);
 await fs.writeFile(path.join(root,'edition.json'),proof);
 await fs.symlink('/etc/hosts',path.join(root,'outside'));
 const row={reviewed:true,reviewer:'Generated reviewer fixture',rights:'Synthetic rehearsal',
   source:'publisher-release',asset:'track.wav',proof:'edition.json',assetSha256:digest(asset),proofSha256:digest(proof),
   recordingId:'Exact Cut 1',edition:'Original',origin:'https://publisher.invalid/original',evidence:'Generated edition proof'};
 const {manifest,counts}=await prepareInventory(root,{schema:1,records:[
   row,{...row,edition:'Contradictory edit'},{...row,asset:'outside'},{...row,proofSha256:'f'.repeat(64)},
   {...row,origin:'https://unapproved:credential@publisher.invalid/'},{...row,reviewed:false}]});
 assert.deepEqual(counts,{proposed:6,verified:0,conflicting:1,excluded:{
   'source unavailable or outside authorized root':1,
   'source or evidence bytes do not match the reviewed edition':1,
   'invalid publisher origin':1,
   'insufficient independently reviewed provenance':1}});
 assert.equal(indexReleaseEvidence(manifest)[row.assetSha256].state,'conflicting');
 const purchase=await prepareInventory(root,{schema:1,records:[{...row,source:'documented-purchase',
   origin:'Authorized local purchase record',evidence:'Reviewed receipt and verified original delivery'}]});
 assert.equal(purchase.counts.verified,1);
 assert.equal(indexReleaseEvidence(purchase.manifest)[row.assetSha256].recordingId,row.recordingId);
});
