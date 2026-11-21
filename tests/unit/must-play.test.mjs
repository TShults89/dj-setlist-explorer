import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog,alphaCatalog,replacementCatalog,placementCatalog} from '../helpers/synthetic.mjs';
const entry=(id,placement='automatic',locked=false,slot=null)=>({id:String(id),placement,locked,slot});
const state='JSON.stringify(payloadFromSession())';
function setup(tracks=makeCatalog()){const a=makeAlpha(tracks);a.headlessRender();a.run('updateSelection()');return a;}
function requireSongs(a,entries){a.context.entries=entries;return a.run('changeMustPlay(entries)');}

test('Must-Play: all 11 profiles x 60/90/120 minutes retain multiple exact identities, endpoints, pins and families',()=>{
 const a=setup(alphaCatalog());
 a.run(`cfg.mustPlay=[{id:'15',placement:'opening',locked:true,slot:null},{id:'40',placement:'closing',locked:true,slot:null},{id:'80',placement:'peak',locked:false,slot:null},{id:'100',placement:'early',locked:false,slot:null}];`);
 for(const profile of a.run('Object.keys(shapes)'))for(const duration of [60,90,120]){
  a.context.profile=profile;a.context.duration=duration;
  a.run(`cfg.profile=profile;cfg.duration=duration;cfg.pins=[{id:'150',position:.1,slot:2}];result=planGeneratedSet();`);
  assert.equal(a.run('result.tracks[0].id'),'15');assert.equal(a.run('result.tracks.at(-1).id'),'40');assert.equal(a.run('result.tracks[2].id'),'150');
  assert.ok(a.run(`['15','40','80','100'].every(id=>result.tracks.some(t=>t.id===id))`));
  assert.equal(a.run('new Set(result.tracks.map(recordingKey)).size'),a.run('result.tracks.length'));
 }
});
test('Must-Play: 10000-track real planner respects multi-anchor locks and available capacity',()=>{
 const a=setup(makeCatalog(10000));assert.equal(requireSongs(a,[entry('9999','opening',true),entry('10000','closing',true),entry('9001','middle'),entry('9002','peak'),entry('5000','early',true,5)]),true);
 assert.equal(a.run('playlist[0].id'),'9999');assert.equal(a.run('playlist.at(-1).id'),'10000');assert.equal(a.run('playlist[5].id'),'5000');
 assert.equal(a.run('validateSessionPayload(payloadFromSession()).session.frame.cfg.mustPlay.length'),5);
});
test('Must-Play: flexible opening ranks musical fit within its preferred region, exact locks retain the endpoint',()=>{
 const a=setup();
 a.run(`cfg.mustPlay=[{id:'1',placement:'opening',locked:false,slot:null}];movableSongSlotScore=(t,i)=>i===10?100:0;result=planGeneratedSet();`);
 assert.ok(a.run("result.tracks.findIndex(t=>t.id==='1')<3"));
 a.run(`cfg.mustPlay[0].locked=true;result=planGeneratedSet();`);assert.equal(a.run('result.tracks[0].id'),'1');
 a.run(`cfg.mustPlay[0].locked=false;movableSongSlotScore=()=>0;result=planGeneratedSet();`);assert.equal(a.run('result.tracks[0].id'),'1');
 a.run(`cfg.mustPlay[0].placement='peak';cfg.profile='two';`);assert.ok(a.run('mustPlayHome(cfg.mustPlay[0])>.7'));
});
test('Must-Play: sparse libraries retain requirements, fixed endpoints adapt to actual shorter set',()=>{
 const a=setup(makeCatalog(3));assert.equal(requireSongs(a,[entry(3,'closing',true),entry(2,'opening',true)]),true);
 assert.equal(a.run('playlist.length'),3);assert.equal(a.run('playlist.at(-1).id'),'3');a.run(`setSongLock('3','position');result=planGeneratedSet()`);assert.equal(a.run('result.tracks.at(-1).id'),'3');assert.match(a.run('selectionDiagnostics.join(" ")'),/Short set/);
 const before=a.run(state);assert.equal(requireSongs(a,[entry(3,'automatic',true,5)]),false);assert.equal(a.run(state),before);
});
test('Must-Play: duplicate families reject while named remixes and legitimate recordings remain distinct',()=>{
 const a=setup(replacementCatalog());assert.equal(requireSongs(a,[entry(7),entry(8)]),false);
 assert.equal(requireSongs(a,[entry(7),entry(23),entry(25),entry(26),entry(27),entry(30),entry(31),entry(32)]),true);
 assert.equal(a.run('cfg.mustPlay.length'),8);assert.equal(a.run('new Set(playlist.map(recordingKey)).size'),a.run('playlist.length'));
});
test('Must-Play: impossible anchors roll back settings, order and histories, never dropping requirements',()=>{
 const a=setup();a.run(`setSongLock(playlist[0].id,'position');`);const before=a.run(state);
 for(const entries of [[entry(100,'opening',true)],[entry(100,'closing',true),entry(101,'closing',true)],[entry('missing')],[entry(100,'automatic',true,99)]]){
  assert.equal(requireSongs(a,entries),false);assert.equal(a.run(state),before);
 }
 a.run('cfg.duration=30;cfg.interval=5');const short=a.run(state);
 assert.equal(requireSongs(a,Array.from({length:8},(_,i)=>entry(100+i))),false);assert.equal(a.run(state),short);
});
test('Must-Play: existing locks and pins on the same identity merge, conflicting explicit slots reject',()=>{
 const a=setup();a.run(`first=playlist[3].id;setSongLock(first,'position');`);
 assert.equal(requireSongs(a,[entry(a.run('first'))]),true);assert.equal(a.run('playlist[3].id'),a.run('first'));
 const before=a.run(state);assert.equal(requireSongs(a,[entry(a.run('first'),'closing',true)]),false);assert.equal(a.run(state),before);
});
test('Must-Play: add to a manual set, move, refresh, variations and swap/remove safeguards retain mandatory identity',()=>{
 const a=setup();a.run(`moveTrack(0,2);kept=playlist[4].id;setSongLock(kept,'position');pinned=playlist[7].id;cfg.pins=[{id:pinned,position:7/(playlist.length-1),slot:7}];`);
 assert.equal(requireSongs(a,[entry(179,'closing',true),entry(178,'middle')]),true);
 a.run(`from=playlist.findIndex(t=>t.id==='178');to=[from-1,from+1].find(i=>i>=0&&i<playlist.length&&![4,7,playlist.length-1].includes(i));moveTrack(from,to);`);assert.equal(a.run('playlist[to].id'),'178');
 const before=a.run(state);a.run(`removeTrack(to);changePin(to,'177');`);assert.equal(a.run(state),before);
 a.run('refreshEntireSet()');a.flushTimers();assert.equal(a.run('playlist.at(-1).id'),'179');assert.equal(a.run('playlist[4].id'),a.run('kept'));assert.equal(a.run('playlist[7].id'),a.run('pinned'));
 a.run(`cfg.variation++;clearAutoSnapshot();updateAndRender();`);assert.ok(a.run(`playlist.some(t=>t.id==='178')`));assert.equal(a.run('playlist.at(-1).id'),'179');
});
test('Must-Play: requirement removal keeps exact songs, independent lock persists, edit Undo restores full frame',()=>{
 const a=setup();assert.equal(requireSongs(a,[entry(180,'closing',true)]),true);const before=a.run(state);
 a.run(`setSongLock('180','keep')`);const withKeep=a.run(state),ids=a.run('JSON.stringify(playlist.map(t=>t.id))');
 assert.equal(requireSongs(a,[]),true);assert.equal(a.run('JSON.stringify(playlist.map(t=>t.id))'),ids);assert.equal(a.run(`selectedLock('180').mode`),'keep');
 a.run('undoManualEdit()');assert.equal(a.run(state),withKeep);assert.notEqual(before,withKeep);
});
test('Must-Play: exact JSON round-trip includes preferences and every editing history; old version-1 frames default empty',()=>{
 const a=setup();requireSongs(a,[entry(170,'closing',true),entry(171,'early')]);a.run(`moveTrack(2,3);refreshEntireSet()`);a.flushTimers();
 a.run(`payload=JSON.parse(encodeSessionPayload(payloadFromSession()));original=JSON.stringify(payload);cfg.mustPlay=[];applyPortableSession(payload,true);`);assert.equal(a.run(state),a.run('original'));
 a.run(`old=JSON.parse(original);function strip(v){if(!v||typeof v!=='object')return;delete v.mustPlay;Object.values(v).forEach(strip);}strip(old);validateSessionPayload(old);applyPortableSession(old,true);`);assert.equal(a.run('cfg.mustPlay.length'),0);
 const b=JSON.parse(a.run('original'));b.session.frame.cfg.mustPlay[0].slot=-1;a.context.bad=b;assert.throws(()=>a.run('validateSessionPayload(bad)'),/slot/);
});
test('Must-Play: malformed or incomplete snapshots reject before replacing active state',()=>{
 const a=setup();requireSongs(a,[entry(179,'closing',true)]);a.run('payload=payloadFromSession()');
 for(const code of [`payload.session.frame.playlist.pop()`,`payload.session.frame.cfg.mustPlay[0].placement='invalid'`,`payload.session.frame.cfg.mustPlay[0].locked='yes'`,`payload.session.frame.cfg.mustPlay=null`]){
  a.run('bad=cloneSessionValue(payload)');a.run(code.replaceAll('payload.','bad.'));assert.throws(()=>a.run('validateSessionPayload(bad)'),/Must-Play|track|position/);
 }
});
test('Must-Play: same-collection reconciliation includes unselected old history references and new collection clears requirements',()=>{
 const a=setup();requireSongs(a,[entry(179)]);a.run('old=payloadFromSession();cfg.mustPlay=[];playlist=playlist.filter(t=>t.id!=="179");next=library.filter(t=>t.id!=="179")');
 assert.throws(()=>a.run(`reconcileReferences(library,next,{mustPlay:[{id:'179'}]})`),/Unresolved/);
 a.context.newLibrary=makeCatalog(80);a.run(`applyLibrary(newLibrary,{name:'Synthetic second collection'})`);assert.equal(a.run('cfg.mustPlay.length'),0);a.run('undoLibraryImport()');assert.equal(a.run('library.length'),180);
});

test('Must-Play: an entirely required sparse set can exchange flexible anchors to improve fit',()=>{
 const a=setup(makeCatalog(3));a.run(`cfg.mustPlay=library.map(t=>({id:t.id,placement:'automatic',locked:false,slot:null}));movableSongSlotScore=(t,i)=>t.id==='1'&&i===2?100:0;result=planGeneratedSet();`);
 assert.equal(a.run('result.tracks[2].id'),'1');assert.equal(a.run('new Set(result.tracks.map(t=>t.id)).size'),3);
});

for(const count of [3206,10000])test('Must-Play: '+count+' tracks keep a 126 BPM closer late in a 125–132 BPM festival set',()=>{
 const a=setup(placementCatalog(count));
 a.run("cfg.duration=90;cfg.interval=3.6;cfg.start=125;cfg.peak=132;cfg.style='auto';cfg.profile='festival';cfg.discovery='deep';cfg.preferredArtists=['Fictional Aster','Fictional Lake'];");
 assert.equal(requireSongs(a,[entry(1,'middle'),entry(2,'closing')]),true);
 assert.equal(a.run('playlist.length'),25);
 assert.ok(a.run("playlist.findIndex(t=>t.id==='2')>=22"));
 assert.ok(a.run("Math.abs(playlist.findIndex(t=>t.id==='1')/24-.5)<=.15"));
 assert.ok(a.run("Math.abs(playlist.at(-2).bpm-playlist.at(-1).bpm)<=6"));
 const before=a.run(state);
 a.run('refreshEntireSet()');a.flushTimers();
 assert.ok(a.run("playlist.findIndex(t=>t.id==='2')>=22"));
 assert.ok(a.run("playlist.some(t=>t.id==='1')"));
 a.run('restoreLastFullSet()');assert.equal(a.run(state),before);
 assert.equal(requireSongs(a,[entry(1,'middle'),entry(2,'closing',true)]),true);
 assert.equal(a.run("playlist.at(-1).id"),'2');
 a.run("refreshEntireSet()");a.flushTimers();
 assert.equal(a.run("playlist.at(-1).id"),'2');
});

test('Must-Play: fixed slots can relax a preferred window with an actionable explanation',()=>{
 const a=setup(placementCatalog(80));
 a.run("cfg.start=125;cfg.peak=132;cfg.mustPlay=[{id:'1',placement:'closing',locked:false,slot:null}];cfg.locks=[22,23,24].map((slot,i)=>({id:String(10+i),mode:'position',slot,position:slot/24}));result=planGeneratedSet();");
 assert.equal(a.run("result.tracks.findIndex(t=>t.id==='1')"),21);
 assert.match(a.run("result.diagnostics.join(' ')"),/outside Closing.*Free a nearby slot/);
 const before=a.run(state);
 assert.equal(requireSongs(a,[entry(1,'closing',true)]),false);
 assert.equal(a.run(state),before);
});

test('Must-Play: locked and flexible closers both explain an unavoidable poor transition',()=>{
 const tracks=placementCatalog(100).map(track=>({...track,bpm:132,key:'8A'}));
 Object.assign(tracks[1],{bpm:118,key:'1B'});
 const a=setup(tracks);
 for(const locked of [false,true]){
  a.context.locked=locked;
  a.run("cfg.mustPlay=[{id:'2',placement:'closing',locked,slot:null}];result=planGeneratedSet();");
  assert.match(a.run("result.diagnostics.join(' ')"),/Must-Play transition.*Swap a neighbor/);
  assert.ok(a.run("result.tracks.findIndex(t=>t.id==='2')>=22"));
  if(locked)assert.equal(a.run("result.tracks.at(-1).id"),'2');
 }
});
