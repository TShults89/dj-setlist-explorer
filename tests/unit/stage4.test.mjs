import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog} from '../helpers/synthetic.mjs';
const entry=(id,placement='automatic',locked=false,slot=null)=>({id:String(id),placement,locked,slot});
function setup(){const a=makeAlpha();a.headlessRender();a.run('updateSelection()');return a;}
const state='JSON.stringify(payloadFromSession())';
test('stage4: queue several Must-Play choices without planning, then commit exactly once with one undo frame',()=>{
 const a=setup();a.run('render=()=>{};original=selectionFrame();calls=0;planner=planGeneratedSet;planGeneratedSet=()=>{calls++;return planner();}');a.context.batch=[entry(178,'opening',true),entry(179,'closing',true),entry(180,'peak')];
 assert.equal(a.run('stageMustPlay(batch)'),true);assert.equal(a.run('calls'),0);assert.equal(a.run('JSON.stringify(playlist.map(t=>t.id))'),a.run('JSON.stringify(original.playlist)'));assert.equal(a.run('cfg.mustPlay.length'),0);
 assert.equal(a.run('applyMustPlayDraft()'),true);assert.equal(a.run('calls'),1);assert.equal(a.run('playlist[0].id'),'178');assert.equal(a.run('playlist.at(-1).id'),'179');assert.equal(a.run('manualUndo.length'),1);assert.equal(a.run('cfg.mustPlayDraft'),null);
 a.run('undoManualEdit()');assert.equal(a.run('JSON.stringify(selectionFrame())'),a.run('JSON.stringify(original)'));
});
test('stage4: incompatible queued positions retain both the active session and editable batch',()=>{
 const a=setup();a.context.batch=[entry(179,'closing',true),entry(180,'closing',true)];a.run('stageMustPlay(batch)');const before=a.run(state);assert.equal(a.run('applyMustPlayDraft()'),false);assert.equal(a.run(state),before);assert.equal(a.run('cfg.mustPlayDraft.length'),2);assert.equal(a.run('cfg.mustPlay.length'),0);
});
test('stage4: draft duplicate families and invalid references reject atomically; discard does not regenerate',()=>{
 const a=setup(),before=a.run(state);a.context.batch=[entry('missing')];assert.equal(a.run('stageMustPlay(batch)'),false);assert.equal(a.run(state),before);
 a.run(`library[1]={...library[0],id:'2'};`);a.context.batch=[entry(1),entry(2)];assert.equal(a.run('stageMustPlay(batch)'),false);
 const b=setup();b.context.batch=[entry(180)];b.run('stageMustPlay(batch);before=JSON.stringify(playlist);discardMustPlayDraft()');assert.equal(b.run('JSON.stringify(playlist)'),b.run('before'));assert.equal(b.run('cfg.mustPlayDraft'),null);
});
test('stage4: pending choices survive exact serialization and resolve against collection identity without enforcing membership',async()=>{
 const a=setup();a.context.batch=[entry(180,'closing',true)];a.run('stageMustPlay(batch);p=parseSessionPayload(encodeSessionPayload(payloadFromSession()));before=JSON.stringify(p);discardMustPlayDraft();applyPortableSession(p,true)');assert.equal(a.run(state),a.run('before'));
 assert.throws(()=>a.run(`reconcileReferences(library,library.filter(t=>t.id!=='180'),{mustPlayDraft:cfg.mustPlayDraft})`),/Unresolved/);
 a.run(`old=cloneSessionValue(p);function strip(v){if(v&&typeof v==='object'){delete v.mustPlayDraft;Object.values(v).forEach(strip);}}strip(old);`);await a.run('sealSessionPayload(old).then(p=>verifySessionIntegrity(p).then(()=>applyPortableSession(p,true)))');assert.equal(a.run('cfg.mustPlayDraft'),null);
});
test('stage4: explicit current-set backup bypasses excessive history while preserving exact data and active history',()=>{
 const a=setup();a.run(`changeMustPlay([{id:'180',placement:'closing',locked:true,slot:null}]);moveTrack(0,2);stageMustPlay([{id:'180',placement:'closing',locked:true,slot:null},{id:'179',placement:'early',locked:false,slot:null}]);deep={};for(let i=0;i<40;i++)deep={nested:deep};lastFullRefresh=deep;before=JSON.stringify({cfg,playlist,lastFullRefresh,manualUndo});`);
 assert.throws(()=>a.run('encodeSessionPayload(payloadFromSession())'),/complex/);
 a.run('compact=parseSessionPayload(encodeSessionPayload(currentSetBackupPayload()))');assert.equal(a.run('JSON.stringify(compact.session.frame)'),a.run('JSON.stringify(selectionFrame())'));assert.equal(a.run('compact.session.history.manualUndo.length'),0);assert.equal(a.run('compact.importUndo'),null);assert.equal(a.run('JSON.stringify({cfg,playlist,lastFullRefresh,manualUndo})'),a.run('before'));
});
test('stage4: pending plan is cleared for a new collection and restored by import Undo',()=>{
 const a=setup();a.context.batch=[entry(180)];a.run('stageMustPlay(batch);before=JSON.stringify(cfg)');a.context.next=makeCatalog(36);a.run(`applyLibrary(next,{name:'Synthetic second collection'});`);assert.equal(a.run('cfg.mustPlayDraft'),null);a.run('undoLibraryImport()');assert.equal(a.run('JSON.stringify(cfg)'),a.run('before'));
});
