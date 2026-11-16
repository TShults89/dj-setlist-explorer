// Mandatory identities extend the existing protection planner. No new candidate
// scoring or duplicate-family rules are introduced for automatic selections.
const MUST_PLAY_PLACEMENTS={automatic:'Automatic',opening:'Opening',early:'Early Set',middle:'Middle',peak:'Peak-Time',late:'Late Set',closing:'Closing'};
function validateMustPlay(list){
 if(!Array.isArray(list)||list.length>70)throw Error('Must-Play supports at most 70 songs.');
 const seen=new Set();
 for(const v of list){
  if(!v||typeof v.id!=='string'||!v.id||v.id.length>128||seen.has(v.id)||typeof v.placement!=='string'||!Object.hasOwn(MUST_PLAY_PLACEMENTS,v.placement)||typeof v.locked!=='boolean')throw Error('Invalid or duplicate Must-Play selection.');
  if(v.slot!==null&&(!Number.isInteger(v.slot)||v.slot<0||v.slot>119))throw Error('Invalid Must-Play exact slot.');
  if(v.locked&&!['opening','closing'].includes(v.placement)&&v.slot===null)throw Error('Choose an exact slot when Lock Position is enabled.');
  seen.add(v.id);
 }
 return list;
}
function mustPlayRequests(){
 return validateMustPlay(cfg.mustPlay||[]).map(v=>({id:v.id,mustPlay:true,placement:v.placement,mode:v.locked?'position':'keep',position:mustPlayHome(v),...(v.locked?(['opening','closing'].includes(v.placement)?{endpoint:v.placement}:{slot:v.slot}):{})}));
}
function validateMustPlayFrame(settings,ids,items,index=null){
 const entries=validateMustPlay(settings.mustPlay||[]);if(!entries.length)return;
 const byId=index||collectionTrackIndex(items),families=new Set();
 for(const entry of entries){
  const track=byId.get(entry.id),index=ids.indexOf(entry.id);
  if(!track||index<0)throw Error('Saved Must-Play song '+entry.id+' is missing from the running order.');
  const family=recordingKey(track);if(ids.filter(id=>recordingKey(byId.get(id))===family).length>1)throw Error('Saved Must-Play recording is duplicated in the running order.');if(families.has(family))throw Error('Saved Must-Play songs contain equivalent recordings.');families.add(family);
  const slot=entry.placement==='opening'?0:entry.placement==='closing'?ids.length-1:entry.slot;
  if(entry.locked&&index!==slot)throw Error('Saved Must-Play position does not match the exact selected order.');
 }
}
function mustPlayHome(v){
 if(v.placement==='peak'){
  let best=-Infinity,home=.5;for(let i=0;i<=100;i++){const p=i/100,e=desiredEnergy(p);if(e>best){best=e;home=p;}}return home;
 }
 return ({opening:0,early:.2,middle:.5,late:.8,closing:1})[v.placement]??.5;
}
function mustPlayPlacementPenalty(request,slot,count){
 if(!request.mustPlay||request.placement==='automatic')return 0;
 // A small, bounded soft preference; a compatible BPM/key/energy neighborhood
 // can outweigh it. Explicit position locks never enter this optimization.
 return Math.abs(slot/Math.max(1,count-1)-mustPlayHome(request))*18;
}
function mergeMustPlayRequests(requests){
 const result=requests.map(v=>({...v})),byId=new Map(result.map(v=>[v.id,v]));
 for(const required of mustPlayRequests()){
  const existing=byId.get(required.id);
  if(!existing){result.push(required);byId.set(required.id,required);continue;}
  if(existing.mode==='position'){
   if(required.mode==='position')existing.mustFixed=required;
   existing.mustPlay=true;existing.placement=required.placement;
  }else Object.assign(existing,required);
 }
 return result;
}
function mustPlayEligibility(track,settings=cfg){
 if(!track)return 'Track is missing from this collection.';
 if(!Number.isFinite(track.bpm)||track.bpm<=0)return 'A usable BPM is required.';
 if(track.stream&&!settings.allowStreams)return 'Apple Music references are excluded.';
 if((track.sample||track.seconds<100)&&!settings.allowSamples)return 'Short / sampler tracks are excluded.';
 return '';
}
function changeMustPlay(list){const changed=runEditorCommand(()=>{
 validateMustPlay(list);
 const byId=new Map(library.map(t=>[String(t.id),t]));
 for(const entry of list){const reason=mustPlayEligibility(byId.get(entry.id));if(reason)throw new ConstraintError('Cannot require '+entry.id+': '+reason);}
 pushManualUndo();const previous=cfg.mustPlay||[];cfg.mustPlay=cloneSessionValue(list);
 // Removing a requirement alone retains the user's exact current selections.
 const onlyRemoved=list.every(v=>previous.some(p=>JSON.stringify(p)===JSON.stringify(v)));
 if(onlyRemoved){if(!Array.isArray(cfg.manualOrder))adoptAutoSnapshot(playlist.map(t=>String(t.id)));}
 else{cfg.manualOrder=null;clearAutoSnapshot();moveAssist=null;lastReflow=null;}
 updateAndRender();
 if(!onlyRemoved)finishRecommendationCycle('next');
 document.getElementById('notify').textContent=onlyRemoved?'Must-Play updated. Current selections retained; Undo edit restores the change.':'Built around '+list.length+' Must-Play song(s), retaining existing locks and pins. Undo edit restores the exact previous set and requirements.';
 });
 if(!changed&&typeof renderMustPlay==='function')renderMustPlay();
 return changed;
}
