import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog} from '../helpers/synthetic.mjs';
function setup(){const a=makeAlpha(makeCatalog(60));a.headlessRender();a.run('library=library.map(t=>({...t,collectionId:"synthetic-a"}));libraryInfo={name:"Synthetic recovery library",collectionId:"synthetic-a",importedAt:null};cfg.manualOrder=["1","2","3"];updateSelection()');return a;}
async function record(a){await a.run('(async()=>{saved=await sealSessionPayload(payloadFromSession());checkpoint={id:1,schema:1,workspace:"synthetic/studio.html",scope:collectionScope(saved.library),savedAt:1000,verified:true,text:encodeSessionPayload(saved)};checkpoint.group=recoveryGroup(checkpoint.workspace,checkpoint.scope);})()');}
test('recovery workspace excludes navigation/query while grouping separates file and collection',()=>{
 const a=setup();assert.equal(a.run('recoveryWorkspace("synthetic/a.html?view=x#studio")'),'synthetic/a.html');assert.notEqual(a.run('recoveryGroup("a","one")'),a.run('recoveryGroup("a","two")'));assert.notEqual(a.run('recoveryGroup("a","one")'),a.run('recoveryGroup("b","one")'));assert.equal(a.run('RECOVERY_LIMIT'),5);
});
test('sealed checkpoint validation preserves the exact portable payload and rejects altered data',async()=>{
 const a=setup();await record(a);const before=a.run('JSON.stringify(payloadFromSession())');await a.run('validateRecoveryRecord(checkpoint)');assert.equal(a.run('JSON.stringify(payloadFromSession())'),before);
 a.run('tampered=JSON.parse(checkpoint.text);tampered.session.frame.cfg.energy=8;checkpoint.text=JSON.stringify(tampered)');await assert.rejects(a.run('validateRecoveryRecord(checkpoint)'),/integrity/);
});
test('unverified, incompatible-version and wrong-collection envelopes cannot be resumed',async()=>{
 const a=setup();await record(a);a.run('checkpoint.verified=false');await assert.rejects(a.run('validateRecoveryRecord(checkpoint)'),/Invalid recovery/);await a.run('validateRecoveryRecord(checkpoint,true)');
 a.run('checkpoint.verified=true;checkpoint.schema=2');await assert.rejects(a.run('validateRecoveryRecord(checkpoint)'),/Invalid recovery/);
 a.run('checkpoint.schema=1;checkpoint.scope="unrelated"');await assert.rejects(a.run('validateRecoveryRecord(checkpoint)'),/collection mismatch/);
});
test('compatibility permits empty bootstrap and exact collection, refuses unrelated overlapping IDs',async()=>{
 const a=setup();await record(a);assert.equal(a.run('recoveryCompatibility(saved,[]).replaceCatalog'),true);assert.equal(a.run('recoveryCompatibility(saved).replaceCatalog'),false);
 a.run('other=library.map(t=>({...t,collectionId:"synthetic-b"}))');assert.equal(a.run('recoveryCompatibility(saved,other).compatible'),false);assert.match(a.run('recoveryCompatibility(saved,other).reason'),/Different collection/);
});
test('updated active catalogs keep additions but missing selected or historical IDs reject recovery',async()=>{
 const a=setup();a.run('manualChange(["1","2","3","60"],"add");removeTrack(3)');await record(a);
 a.run('active=[...library,{...library[0],id:"extra",title:"Synthetic Added"}]');assert.equal(a.run('recoveryCompatibility(saved,active).compatible'),true);
 const before=a.run('JSON.stringify(active)');assert.equal(a.run('recoveryCompatibility(saved,active.filter(t=>t.id!=="60")).compatible'),false);assert.equal(a.run('recoveryCompatibility(saved,active.filter(t=>t.id!=="1")).compatible'),false);assert.equal(a.run('JSON.stringify(active)'),before);
});
test('autosave observation includes preferences, ratings and histories but excludes transient workspace views',()=>{
 const a=setup(),initial=a.run('autosaveStamp()');a.run('studioSelectedId="2";discoveryView.page=3');assert.equal(a.run('autosaveStamp()'),initial);
 a.run('cfg.influence=0');assert.notEqual(a.run('autosaveStamp()'),initial);const pref=a.run('autosaveStamp()');a.run('cfg.energyRatings={"1":8}');assert.notEqual(a.run('autosaveStamp()'),pref);
 const rating=a.run('autosaveStamp()');a.run('manualUndo.push({frame:selectionFrame()})');assert.notEqual(a.run('autosaveStamp()'),rating);
 a.run('undoState={portable:{}}');const first=a.run('autosaveStamp()');a.run('undoState={portable:{}}');assert.notEqual(a.run('autosaveStamp()'),first);
});
test('invalid numeric metadata and future payloads never pass checkpoint validation',async()=>{
 const a=setup();await record(a);a.run('checkpoint.savedAt=NaN');await assert.rejects(a.run('validateRecoveryRecord(checkpoint)'),/Invalid recovery/);
 a.run('checkpoint.savedAt=1000;future=JSON.parse(checkpoint.text);future.version=999;checkpoint.text=JSON.stringify(future)');await assert.rejects(a.run('validateRecoveryRecord(checkpoint)'),/Unsupported/);
});

test('legacy checksum collisions never authorize a different catalog, and recovery grouping uses a full digest',async()=>{
 const a=setup();a.run('library=library.map(t=>{const copy={...t};delete copy.collectionId;return copy;});delete libraryInfo.collectionId;saved=payloadFromSession();other=library.map(t=>({...t}));other[40].title="Synthetic Different Unselected Recording";collectionScope=()=>"legacy-forced-collision"');
 assert.equal(a.run('recoveryCompatibility(saved).compatible'),true);assert.equal(a.run('recoveryCompatibility(saved,other).compatible'),false);
 assert.notEqual(await a.run('recoveryStoreScope(library)'),await a.run('recoveryStoreScope(other)'));
});
