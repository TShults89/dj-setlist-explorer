import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAlpha } from '../helpers/alpha-vm.mjs';
function setup(){const a=makeAlpha();a.headlessRender();a.run('playlist=generate();');return a;}
test('versioned payload round-trip preserves exact automatic order, zero influence, ratings and histories',async()=>{
 const a=setup();a.run(`cfg.influence=0;cfg.energyRatings={[playlist[0].id]:8};adoptAutoSnapshot(playlist.map(t=>t.id));moveTrack(0,4);`);
 const before=a.run('JSON.stringify({cfg,ids:playlist.map(t=>t.id),manualUndo,swapUndo})');
 a.run('payload=parseSessionPayload(encodeSessionPayload(payloadFromSession()));cfg.influence=70;cfg.manualOrder=null;manualUndo=[];applyPortableSession(payload,true);');
 assert.equal(a.run('JSON.stringify({cfg,ids:playlist.map(t=>t.id),manualUndo,swapUndo})'),before);
 await a.run('sealSessionPayload(payload).then(p=>verifySessionIntegrity(p))');
});
test('A02: inert JSON escapes closing scripts and retains literal replacement tokens',()=>{
 const a=setup();a.run(`library[0].title='Synthetic </script> $& $$';`);
 const raw=a.run('encodeSessionPayload(payloadFromSession())');assert.equal(raw.includes('</script>'),false);
 a.context.raw=raw;assert.equal(a.run('parseSessionPayload(raw).library[0].title'),'Synthetic </script> $& $$');
});
test('integrity rejection and unsupported versions never mutate active session',async()=>{
 const a=setup(),before=a.run('JSON.stringify({cfg,library,playlist})');
 await assert.rejects(a.run('sealSessionPayload(payloadFromSession()).then(p=>{p.session.frame.cfg.influence=20;return verifySessionIntegrity(p);})'),/integrity/);
 assert.throws(()=>a.run('validateSessionPayload({...payloadFromSession(),version:999})'),/version/);
 assert.equal(a.run('JSON.stringify({cfg,library,playlist})'),before);
});
test('invalid/missing selected tracks and history references are rejected before restore',()=>{
 const a=setup();for(const mutation of [`p.session.frame.playlist[0]='missing'`,`p.session.history.manualUndo=['broken']`,`p.session.history.moveAssist={id:'missing',index:0,show:false}`,`delete p.session.frame.cfg.profile`]){
  a.run('p=payloadFromSession()');a.run(mutation);assert.throws(()=>a.run('validateSessionPayload(p)'));
 }
});
test('manual undo retains a saved automatic snapshot after changed variation',()=>{
 const a=setup();a.run('savedIds=playlist.map(t=>t.id).reverse();adoptAutoSnapshot(savedIds);render();moveTrack(0,4);cfg.variation++;undoManualEdit();');
 assert.equal(a.run('JSON.stringify(playlist.map(t=>t.id))'),a.run('JSON.stringify(savedIds)'));
 assert.equal(a.run('cfg.manualOrder'),null);
});
test('refresh restore includes complete settings and exact previous automatic snapshot',()=>{
 const a=setup();a.run('cfg.influence=0;savedIds=playlist.map(t=>t.id).reverse();adoptAutoSnapshot(savedIds);render();before=JSON.stringify({cfg,ids:playlist.map(t=>t.id),manualUndo});refreshEntireSet();');
 a.flushTimers();a.run('cfg.duration=120;restoreLastFullSet();');
 assert.equal(a.run('JSON.stringify({cfg,ids:playlist.map(t=>t.id),manualUndo})'),a.run('before'));
});
test('failed refresh restores memory, undo histories and exact automatic order',()=>{
 const a=setup();a.run('adoptAutoSnapshot(playlist.map(t=>t.id).reverse());render();before=JSON.stringify({cfg,playlist,autoSnapshot,manualUndo,lastFullRefresh});render=()=>{playlist=[];throw Error("synthetic render failure")};refreshEntireSet();');
 a.flushTimers();assert.equal(a.run('JSON.stringify({cfg,playlist,autoSnapshot,manualUndo,lastFullRefresh})'),a.run('before'));
});
test('pending refresh preserves edits made before its delayed generation runs',()=>{
 const a=setup();a.run('refreshEntireSet();cfg.influence=0;changed=JSON.stringify({cfg,playlist});');a.flushTimers();
 assert.equal(a.run('JSON.stringify({cfg,playlist})'),a.run('changed'));
});
