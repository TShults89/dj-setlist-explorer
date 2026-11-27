

// Pinned replacements preserve exact slots; relative positions adapt legacy saved data.
const SWAPS_STORAGE_KEY='offline_dj_set_track_swaps_v2';
let currentPinSlots=new Map(),swapUndo=[],swapSlot=null,swapTab='suggested',swapPreviousFocus=null;
function pinSnapshot(){return (Array.isArray(cfg.pins)?cfg.pins:[]).map(p=>({id:String(p.id),position:Number(p.position),...(p.slot!=null?{slot:p.slot}:{})}));}
function keepSwaps(){try{writeTrackStorage(SWAPS_STORAGE_KEY,JSON.stringify(pinSnapshot()));}catch{}}
function loadSwaps(){try{const data=JSON.parse(readTrackStorage(SWAPS_STORAGE_KEY)||'null');if(Array.isArray(data)&&!cfg.pins.length&&!(EMBEDDED_CONTROLS&&Array.isArray(EMBEDDED_CONTROLS.pins)))cfg.pins=data.filter(p=>p&&p.id!=null&&Number.isFinite(Number(p.position))).slice(0,70).map(p=>({id:String(p.id),position:minMax(Number(p.position),0,1)}));}catch{}}
// Song locks: "keep" reserves the track, but does not fix its position. "position" fixes both.
let optimizeSoftPositions=false;
const SONG_LOCK_STORAGE='offline_dj_set_song_locks_v1';
function lockSnapshot(){return (Array.isArray(cfg.locks)?cfg.locks:[]).filter(v=>v&&v.id!=null).map(v=>({id:String(v.id),mode:v.mode==='position'?'position':'keep',position:minMax(Number(v.position)||0,0,1),slot:v.slot!=null&&Number.isInteger(Number(v.slot))?Math.max(0,Number(v.slot)):null}));}
function saveSongLocks(){try{writeTrackStorage(SONG_LOCK_STORAGE,JSON.stringify(lockSnapshot()));}catch{}}
function loadSongLocks(){try{if(EMBEDDED_CONTROLS&&Array.isArray(EMBEDDED_CONTROLS.locks))return;const list=JSON.parse(readTrackStorage(SONG_LOCK_STORAGE)||'null');if(Array.isArray(list))cfg.locks=list.filter(x=>x&&x.id!=null&&['keep','position'].includes(x.mode)&&Number.isFinite(Number(x.position))).slice(0,70).map(x=>({id:String(x.id),mode:x.mode,position:minMax(Number(x.position),0,1),slot:x.slot!=null&&Number.isInteger(Number(x.slot))?Math.max(0,Number(x.slot)):null}));}catch{}}
function explicitSelectedLock(id){const x=lockSnapshot().find(l=>l.id===String(id));if(x)return x;return pinSnapshot().some(p=>p.id===String(id))?{id:String(id),mode:'position',legacy:true}:null;}
function selectedLock(id){const explicit=explicitSelectedLock(id),required=mustPlayRequests().find(v=>v.id===String(id));return required?.mode==='position'?required:explicit||required||null;}
function syncChosenPositions(ids){const n=ids.length;const lookup=new Map(ids.map((id,i)=>[String(id),i]));cfg.locks=lockSnapshot().map(l=>lookup.has(l.id)?{...l,position:lookup.get(l.id)/Math.max(1,n-1),slot:lookup.get(l.id)}:l);cfg.pins=pinSnapshot().map(l=>lookup.has(l.id)?{...l,position:lookup.get(l.id)/Math.max(1,n-1),slot:lookup.get(l.id)}:l);}
function setSongLock(id,mode){return runEditorCommand(()=>{id=String(id);const ix=playlist.findIndex(t=>String(t.id)===id);if(ix<0)return;const title=playlist[ix].title;if(mode!=='keep'&&mode!=='position'&&mode!=='none')return;
 const before=lockSnapshot();const priorPins=pinSnapshot();cfg.locks=before.filter(l=>l.id!==id);cfg.pins=priorPins.filter(p=>p.id!==id);
 if(mode!=='none')cfg.locks.push({id,mode,position:ix/Math.max(1,playlist.length-1),slot:ix});
 if(!Array.isArray(cfg.manualOrder))adoptAutoSnapshot(playlist.map(t=>String(t.id)));updateAndRender();document.getElementById('notify').textContent=mode==='keep'?'Kept “'+title+'”. Refresh may move it to fit the mix.':mode==='position'?'Locked “'+title+'” at track #'+(ix+1)+'.':(cfg.mustPlay||[]).some(v=>v.id===id)?'Additional lock removed. Must-Play membership and its configured position remain; change them in Configure → Must-Play Tracks.':'Unlocked song. It may be replaced on refresh.';
});}

function lockStats(){const locks=lockSnapshot(),legacy=pinSnapshot().filter(p=>!locks.some(l=>l.id===p.id));const keep=locks.filter(l=>l.mode==='keep').length,fix=locks.filter(l=>l.mode==='position').length+legacy.length;const el=document.getElementById('locksCount');if(el)el.textContent=keep+' kept · '+fix+' fixed';const clear=document.getElementById('clearSongLocks');if(clear)clear.disabled=(keep+fix===0);}
function resolvedPinSlots(count,pool){
 const byId=new Map(library.map(t=>[String(t.id),t])),slots=new Map(),reservedIds=new Set(),reservedNames=new Set(),softLocks=[];
 const req=protectedRequests();
 function place(lock,slot){const track=byId.get(lock.id);if(!track)throw new ConstraintError('Missing protected track '+lock.id+'.');slots.set(slot,{track,pin:lock,mode:lock.mode});reservedIds.add(lock.id);reservedNames.add(recordingKey(track));}
 for(const lock of req.filter(l=>l.mode==='position')){
  const slot=fixedSlot(lock,count);if(slot>=count||slots.has(slot))throw new ConstraintError('Conflicting or unavailable locked slot '+(slot+1)+'. No locks were moved.');
  place(lock,slot);
 }
 for(const lock of req.filter(l=>l.mode==='keep')){
  const home=Math.min(count-1,Math.round(minMax(Number(lock.position)||0,0,1)*Math.max(0,count-1)));
  let slot=-1;for(let d=0;d<count&&slot<0;d++)for(const at of d?[home-d,home+d]:[home])if(at>=0&&at<count&&!slots.has(at)){slot=at;break;}
  if(slot<0)throw new ConstraintError('Not enough slots for all kept songs.');
  place(lock,slot);if(optimizeSoftPositions||lock.mustPlay)softLocks.push(lock);
 }
 return {slots,reservedIds,reservedNames,softLocks};
}
// Fit a protected song against the newly generated tracklist on BOTH sides.
// No old-slot bonus: "Keep Song" retains identity, not position.
function movableSongSlotScore(track,slot,set){
 const p=slot/Math.max(1,set.length-1);
 let score=-Math.abs(track.bpm-desiredBpm(p))*6.5-Math.abs(energyGuess(track)-desiredEnergy(p))*7.5;
 for(const neighbor of [set[slot-1],set[slot+1]])if(neighbor){
  if(match(track.key,neighbor.key))score+=10;
  else if(camel(track.key)&&camel(neighbor.key))score-=7;
  else score-=3;
  score-=Math.max(0,Math.abs(track.bpm-neighbor.bpm)-1.2)*6.5;
  score-=Math.max(0,Math.abs(energyGuess(track)-energyGuess(neighbor))-2)*1.7;
 }
 return score;
}
function placeMovableSongs(set,pins){
 if(!pins.softLocks.length)return;
 // softLocks is the optimization worklist, not the complete protection list.
 // Ordinary Keeps may be absent from it, or displaced by an anchor's swap.
 const kept=[...pins.slots.values()].filter(value=>value.mode==='keep');
 const frozen=new Set([...pins.slots].filter(([,v])=>v.mode==='position').map(([i])=>i));
 // Evaluate existing neighboring metadata, retaining every kept identity by
 // swapping into a free position rather than overwriting another kept song.
 for(const lock of pins.softLocks){
  const from=set.findIndex(t=>String(t.id)===lock.id);if(from<0)throw new ConstraintError('Kept song '+lock.id+' was not selected.');
  let best=-Infinity,slot=from;
  const available=Array.from({length:set.length},(_,i)=>i).filter(i=>{
   if(frozen.has(i))return false;
   const occupant=pins.softLocks.find(l=>l.id===String(set[i].id));
   return i===from||!occupant||lock.mustPlay&&occupant.mustPlay;
  });
  const preferred=lock.mustPlay&&lock.placement!=='automatic'?mustPlayPreferredSlots(lock,set.length):available;
  const inRegion=available.filter(i=>preferred.includes(i));
  const nearest=Math.min(...available.map(i=>Math.min(...preferred.map(at=>Math.abs(at-i)))));
  const candidates=inRegion.length?inRegion:available.filter(i=>Math.min(...preferred.map(at=>Math.abs(at-i)))===nearest);
  for(const i of candidates){
   if(frozen.has(i))continue;
   const occupant=pins.softLocks.find(l=>l.id===String(set[i].id));
   if(i!==from&&occupant&&!(lock.mustPlay&&occupant.mustPlay))continue;
   const score=movableSongSlotScore(set[from],i,set)-mustPlayPlacementPenalty(lock,i,set.length);if(score>best){best=score;slot=i;}
  }
  [set[from],set[slot]]=[set[slot],set[from]];frozen.add(slot);
 }
 for(const [slot,value] of [...pins.slots])if(value.mode==='keep')pins.slots.delete(slot);
 for(const value of kept){
  const slot=set.findIndex(t=>String(t.id)===value.pin.id);
  if(slot<0||pins.slots.has(slot))throw new ConstraintError('Kept song '+value.pin.id+' could not retain a valid slot.');
  pins.slots.set(slot,{...value,track:set[slot]});
 }
}
