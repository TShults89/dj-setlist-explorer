// Mandatory identities extend the existing planner. Without Must-Play requests,
// automatic scoring is unchanged; recording-family rules remain shared.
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
function mustPlayHome(v,settings=cfg){
 if(v.placement==='peak'){
  let best=-Infinity,home=.5;for(let i=0;i<=100;i++){const p=i/100,e=2.8+(settings.energy-2.8)*interpolate(shapes[settings.profile],p);if(e>best){best=e;home=p;}}return home;
 }
 return ({opening:0,early:.2,middle:.5,late:.8,closing:1})[v.placement]??.5;
}
function mustPlayPlacementPenalty(request,slot,count){
 if(!request.mustPlay||request.placement==='automatic')return 0;
 // Break musical ties within the preferred region. Exact locks are separate.
 return Math.abs(slot/Math.max(1,count-1)-mustPlayHome(request))*18;
}
function mustPlayPreferredSlots(request,count){
 const width=Math.max(1,Math.ceil(count*.12));
 if(request.placement==='opening')return Array.from({length:width},(_,i)=>i);
 if(request.placement==='closing')return Array.from({length:width},(_,i)=>count-width+i);
 const home=mustPlayHome(request),radius=request.placement==='middle'?.15:.12;
 const slots=Array.from({length:count},(_,i)=>i).filter(i=>Math.abs(i/Math.max(1,count-1)-home)<=radius);
 return slots.length?slots:[Math.round(home*Math.max(0,count-1))];
}
function requiredNeighborBpm(slot,count,pins){
 const base=desiredBpm(slot/Math.max(1,count-1)),span=Math.max(2,Math.round(count*.12));
 let offset=0,weights=0;
 for(const [at,value] of pins.slots){
  if(!value.pin.mustPlay||value.pin.placement==='automatic')continue;
  const distance=Math.abs(at-slot);
  if(!distance||distance>span)continue;
  const weight=(span+1-distance)/(span+1);
  offset+=(value.track.bpm-desiredBpm(at/Math.max(1,count-1)))*weight;
  weights+=weight;
 }
 return base+offset/Math.max(1,weights);
}
function fitMustPlayNeighbors(set,pins,pool,recency){
 if(!(cfg.mustPlay||[]).some(entry=>entry.placement!=='automatic'))return;
 const locked=new Set(pins.slots.keys()),families=new Set(set.map(recordingKey));
 const anchors=[...pins.slots].filter(([,value])=>value.pin.mustPlay&&value.pin.placement!=='automatic').map(([at])=>at);
 const distance=slot=>Math.min(...anchors.map(at=>Math.abs(at-slot)));
 const positions=Array.from({length:set.length},(_,i)=>i).filter(i=>!locked.has(i)&&distance(i)<=Math.max(2,Math.round(set.length*.12)));
 positions.sort((a,b)=>distance(a)-distance(b)||a-b);
 // Rebuild outwards with the existing pool, recording rules and musical terms.
 for(const slot of positions){
  const prior=set[slot],family=recordingKey(prior),bpm=requiredNeighborBpm(slot,set.length,pins);
  const energy=desiredEnergy(slot/Math.max(1,set.length-1));
  const score=track=>quality(track)*.85+preferenceImpact(track)*.8-
   Math.abs(track.bpm-bpm)*4.8-Math.abs(energyGuess(track)-energy)*14.5-
   (transitionPenalty(set[slot-1],track)+transitionPenalty(track,set[slot+1]))*1.25-
   recordingRecencyCost(recency.get(recordingKey(track)));
  let chosen=prior,best=score(prior);
  for(const track of pool){
   const key=recordingKey(track);
   if((families.has(key)&&String(track.id)!==String(prior.id))||(!cfg.featureArtists&&preferredDirectIds.has(track.id)))continue;
   const value=score(track);if(value>best){best=value;chosen=track;}
  }
  families.delete(family);set[slot]=chosen;families.add(recordingKey(chosen));
 }
}
function mustPlayPlacementFeedback(set){
 const notes=[];
 for(const entry of cfg.mustPlay||[]){
  if(entry.placement==='automatic'&&!entry.locked)continue;
  const slot=set.findIndex(track=>String(track.id)===entry.id),track=set[slot];
  if(!entry.locked&&!mustPlayPreferredSlots(entry,set.length).includes(slot)){
   notes.push('Must-Play placement: “'+track.title+'” is at #'+(slot+1)+' outside '+MUST_PLAY_PLACEMENTS[entry.placement]+
    ' because protected songs occupy the preferred region. Free a nearby slot or choose another placement; use Lock Position for an exact slot.');
  }
  const neighbors=[set[slot-1],set[slot+1]].filter(Boolean);
  if(neighbors.some(other=>{
   const change=tempoDelta(other,track);
   return (change!==null&&Math.abs(change)>6)||keyTransition(other,track).state==='incompatible';
  })){
   notes.push('Must-Play transition: audition “'+track.title+'” at #'+(slot+1)+
    '. The selected neighboring tracks have a tempo or key mismatch. Swap a neighbor, adjust BPM settings or change the preferred region.');
  }
 }
 return notes;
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
