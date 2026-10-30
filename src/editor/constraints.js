

// Pin a chosen track to its relative slot. Relative positions keep intent across different set lengths.
const SWAPS_STORAGE_KEY='offline_dj_set_track_swaps_v2';
let currentPinSlots=new Map(),swapUndo=[],swapSlot=null,swapTab='suggested',swapPreviousFocus=null;
function pinSnapshot(){return (Array.isArray(cfg.pins)?cfg.pins:[]).map(p=>({id:String(p.id),position:Number(p.position)}));}
function keepSwaps(){try{localStorage.setItem(SWAPS_STORAGE_KEY,JSON.stringify(pinSnapshot()));}catch{}}
function loadSwaps(){try{const data=JSON.parse(localStorage.getItem(SWAPS_STORAGE_KEY)||'null');if(Array.isArray(data)&&!cfg.pins.length&&!(EMBEDDED_CONTROLS&&Array.isArray(EMBEDDED_CONTROLS.pins)))cfg.pins=data.filter(p=>p&&p.id!=null&&Number.isFinite(Number(p.position))).slice(0,70).map(p=>({id:String(p.id),position:minMax(Number(p.position),0,1)}));}catch{}}
// Song locks: "keep" reserves the track, but does not fix its position. "position" fixes both.
let optimizeSoftPositions=false;
const SONG_LOCK_STORAGE='offline_dj_set_song_locks_v1';
function lockSnapshot(){return (Array.isArray(cfg.locks)?cfg.locks:[]).filter(v=>v&&v.id!=null).map(v=>({id:String(v.id),mode:v.mode==='position'?'position':'keep',position:minMax(Number(v.position)||0,0,1),slot:Number.isInteger(Number(v.slot))?Math.max(0,Number(v.slot)):null}));}
function saveSongLocks(){try{localStorage.setItem(SONG_LOCK_STORAGE,JSON.stringify(lockSnapshot()));}catch{}}
function loadSongLocks(){try{if(EMBEDDED_CONTROLS&&Array.isArray(EMBEDDED_CONTROLS.locks))return;const list=JSON.parse(localStorage.getItem(SONG_LOCK_STORAGE)||'null');if(Array.isArray(list))cfg.locks=list.filter(x=>x&&x.id!=null&&['keep','position'].includes(x.mode)&&Number.isFinite(Number(x.position))).slice(0,70).map(x=>({id:String(x.id),mode:x.mode,position:minMax(Number(x.position),0,1),slot:Number.isInteger(Number(x.slot))?Math.max(0,Number(x.slot)):null}));}catch{}}
function selectedLock(id){const x=lockSnapshot().find(l=>l.id===String(id));if(x)return x;return pinSnapshot().some(p=>p.id===String(id))?{id:String(id),mode:'position',legacy:true}:null;}
function syncChosenPositions(ids){const n=ids.length;const lookup=new Map(ids.map((id,i)=>[String(id),i]));cfg.locks=lockSnapshot().map(l=>lookup.has(l.id)?{...l,position:lookup.get(l.id)/Math.max(1,n-1),slot:lookup.get(l.id)}:l);cfg.pins=pinSnapshot().map(l=>lookup.has(l.id)?{...l,position:lookup.get(l.id)}:l);saveSongLocks();keepSwaps();}
function setSongLock(id,mode){id=String(id);const ix=playlist.findIndex(t=>String(t.id)===id);if(ix<0)return;const title=playlist[ix].title;if(mode!=='keep'&&mode!=='position'&&mode!=='none')return;
 const before=lockSnapshot();const priorPins=pinSnapshot();cfg.locks=before.filter(l=>l.id!==id);cfg.pins=priorPins.filter(p=>p.id!==id);
 if(mode!=='none')cfg.locks.push({id,mode,position:ix/Math.max(1,playlist.length-1),slot:ix});
 saveSongLocks();keepSwaps();render();document.getElementById('notify').textContent=mode==='keep'?'Kept “'+title+'”. Refresh may move it to fit the mix.':mode==='position'?'Locked “'+title+'” at track #'+(ix+1)+'.':'Unlocked song. It may be replaced on refresh.';
}
function lockStats(){const locks=lockSnapshot(),legacy=pinSnapshot().filter(p=>!locks.some(l=>l.id===p.id));const keep=locks.filter(l=>l.mode==='keep').length,fix=locks.filter(l=>l.mode==='position').length+legacy.length;const el=document.getElementById('locksCount');if(el)el.textContent=keep+' kept · '+fix+' fixed';const clear=document.getElementById('clearSongLocks');if(clear)clear.disabled=(keep+fix===0);}
function resolvedPinSlots(count,pool){
 const byId=new Map(library.map(t=>[String(t.id),t])),slots=new Map(),occupied=new Set(),reservedIds=new Set(),reservedNames=new Set(),softLocks=[];
 const locks=lockSnapshot();let req=[...locks];
 for(const p of pinSnapshot())if(!req.some(l=>l.id===p.id))req.push({...p,mode:'position',legacy:true});
 const available=req.filter(l=>byId.has(String(l.id))&&count>0);
 function place(l,at){const t=byId.get(l.id);if(!t)return;slots.set(at,{track:t,pin:l,mode:l.mode});occupied.add(at);reservedIds.add(String(t.id));reservedNames.add(normalize(t));}
 // Only Position locks and legacy pinned swaps reserve a fixed slot.
 for(const l of available.filter(l=>l.mode==='position')){
  if(reservedIds.has(l.id)||occupied.size>=count)continue;
  const home=Number.isInteger(l.slot)?Math.min(count-1,l.slot):Math.round(minMax(l.position,0,1)*(count-1));let at=-1;
  for(let d=0;d<count&&at<0;d++)for(const i of d?[home-d,home+d]:[home])if(i>=0&&i<count&&!occupied.has(i)){at=i;break;}
  if(at>=0)place(l,at);
 }
 for(const l of available.filter(l=>l.mode==='keep')){
  if(reservedIds.has(l.id)||occupied.size+softLocks.length>=count)continue;
  const t=byId.get(l.id);if(!t)continue;
  if(optimizeSoftPositions){
   // During Refresh, Keep Song reserves ONLY its identity, never its former slot.
   // First build the new unlocked set, then evaluate its actual neighboring tracks.
   reservedIds.add(String(t.id));reservedNames.add(normalize(t));softLocks.push(l);
  }else{
   // Changing a lock dropdown by itself must not rearrange the current set.
   const home=Math.round(minMax(l.position,0,1)*(count-1));let at=-1;
   for(let d=0;d<count&&at<0;d++)for(const i of d?[home-d,home+d]:[home])if(i>=0&&i<count&&!occupied.has(i)){at=i;break;}
   if(at>=0)place(l,at);
  }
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
 const byId=new Map(library.map(t=>[String(t.id),t]));
 const frozen=new Set(pins.slots.keys());
 // Most constrained songs get first choice among available slots.
 const requests=pins.softLocks.map(l=>{
  const t=byId.get(l.id);
  const scores=set.map((_,i)=>frozen.has(i)?-Infinity:movableSongSlotScore(t,i,set));
  const valid=scores.filter(Number.isFinite).sort((a,b)=>b-a);
  return {l,t,spread:(valid[0]??0)-(valid[Math.min(valid.length-1,4)]??0)};
 }).sort((a,b)=>b.spread-a.spread);
 for(const {l,t} of requests){
  if(!t)continue;
  let best=-Infinity,bestSlot=-1;
  for(let i=0;i<set.length;i++){
   if(frozen.has(i))continue;
   const score=movableSongSlotScore(t,i,set);
   if(score>best){best=score;bestSlot=i;}
  }
  if(bestSlot<0)continue;
  set[bestSlot]=t;
  pins.slots.set(bestSlot,{track:t,pin:l,mode:'keep'});
  frozen.add(bestSlot);
 }
}
