import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog} from '../helpers/synthetic.mjs';
for(const size of[180,3206])test('C04 '+size+': mixed Keep/Must-Play planner contracts across '+(size===180?'all 11 profiles and 60/90/120 minutes':'the original Progressive Build case'),()=>{
 const a=makeAlpha(makeCatalog(size));a.headlessRender();
 for(const profile of size===180?a.run('Object.keys(shapes)'):['build'])for(const duration of size===180?[60,90,120]:[60]){
  a.context.profile=profile;a.context.duration=duration;
  const out=a.run(`cfg={...DEFAULT_SETTINGS,profile,duration,locks:[{id:'4',mode:'keep',position:.3,slot:7}],mustPlay:[{id:'1',placement:'opening',locked:true,slot:null},{id:'2',placement:'closing',locked:true,slot:null},{id:'3',placement:'middle',locked:false,slot:null}]};result=planGeneratedSet();({ids:result.tracks.map(t=>t.id),families:result.tracks.map(recordingKey),reserved:[...result.pins.values()].map(v=>v.track.id),middle:result.tracks.findIndex(t=>t.id==='3')/(result.tracks.length-1),locks:cfg.locks})`);
  assert.equal(out.ids[0],'1');assert.equal(out.ids.at(-1),'2');for(const id of['1','2','3','4']){assert.ok(out.ids.includes(id));assert.ok(out.reserved.includes(id));}assert.equal(new Set(out.families).size,out.ids.length);assert.ok(out.middle>=.35&&out.middle<=.65);assert.equal(out.locks[0].mode,'keep');
 }
});
test('C04 ordinary Keep displaced by a flexible anchor is re-reserved at its actual slot, not converted to fixed',()=>{
 const a=makeAlpha(makeCatalog(80));a.headlessRender();
 const out=a.run(`cfg={...DEFAULT_SETTINGS,duration:30,interval:5,locks:[{id:'4',mode:'keep',position:.2,slot:1}],mustPlay:[{id:'1',placement:'opening',locked:true,slot:null},{id:'2',placement:'closing',locked:true,slot:null},{id:'3',placement:'automatic',locked:false,slot:null}]};
  testSet=['1','4','5','3','6','7','2'].map(id=>library.find(t=>t.id===id));pins=resolvedPinSlots(7,filterPool());
  // Arrange a valid initial reservation explicitly to isolate the bookkeeping
  // contract. The score stub forces a swap; it is not a musical-quality claim.
  pins.slots=new Map([[0,{track:testSet[0],pin:{id:'1',mode:'position',mustPlay:true,placement:'opening'},mode:'position'}],[6,{track:testSet[6],pin:{id:'2',mode:'position',mustPlay:true,placement:'closing'},mode:'position'}],[1,{track:testSet[1],pin:{id:'4',mode:'keep'},mode:'keep'}],[3,{track:testSet[3],pin:{id:'3',mode:'keep',mustPlay:true,placement:'automatic'},mode:'keep'}]]);
  pins.softLocks=[pins.slots.get(3).pin];movableSongSlotScore=(track,slot)=>slot===1?100:0;
  placeMovableSongs(testSet,pins);
  ({ids:testSet.map(t=>t.id),slots:[...pins.slots].map(([slot,v])=>({slot,id:v.track.id,mode:v.mode})),soft:pins.softLocks.map(v=>v.id)})`);
 assert.equal(out.ids[0],'1');assert.equal(out.ids.at(-1),'2');assert.equal(out.ids[1],'3');assert.equal(out.ids[3],'4');assert.ok(out.slots.some(v=>v.slot===3&&v.id==='4'&&v.mode==='keep'));assert.deepEqual(Array.from(out.soft),['3']);
});
test('C04 final protection/family postconditions still reject real violations and ordinary Keep is not a fixed slot',()=>{
 const a=makeAlpha(makeCatalog(80));a.headlessRender();
 a.run(`cfg={...DEFAULT_SETTINGS,locks:[{id:'4',mode:'keep',position:.3,slot:7}],mustPlay:[{id:'1',placement:'opening',locked:true,slot:null},{id:'2',placement:'closing',locked:true,slot:null},{id:'3',placement:'middle',locked:false,slot:null}]};tracks=['1','4','3','5','6','7','2'].map(id=>library.find(t=>t.id===id));`);
 assert.doesNotThrow(()=>a.run('assertProtectedSet(tracks)'));
 assert.throws(()=>a.run(`assertProtectedSet(tracks.filter(t=>t.id!=='4'))`),/Protected song 4 would disappear/);
 assert.throws(()=>a.run('assertProtectedSet([...tracks].reverse())'),/locked slot/);
 assert.throws(()=>a.run('assertProtectedSet([...tracks,tracks[1]])'),/duplicate/);
 a.run(`cfg.mustPlay.push({id:'8',placement:'opening',locked:true,slot:null})`);assert.throws(()=>a.run('planGeneratedSet()'),/Conflicting/);
});
