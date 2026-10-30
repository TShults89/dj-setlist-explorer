// Refresh is always actionable; the previous running order can be restored.
// An inline status is displayed next to BOTH refresh buttons so nothing appears to be inert.
let refreshBusy=false;
function showRefreshStatus(message,state='success'){
 for(const id of ['refreshResult','refreshResultOrder']){
  const el=document.getElementById(id);
  if(el){el.textContent=message;el.dataset.state=state;}
 }
}
function refreshEntireSet(){
 if(refreshBusy)return;
 if(!playlist.length){showRefreshStatus('Nothing to refresh yet. Import a library or generate a set first.','warning');return;}
 const before=playlist.map(t=>String(t.id));
 const protectedIds=new Set([...lockSnapshot(),...pinSnapshot()].map(l=>String(l.id)));
 const unlocked=before.filter(id=>!protectedIds.has(id)).length;
 if(unlocked===0){
  const msg='All '+before.length+' songs are protected. To replace tracks, change at least one lock to “Not locked” and press Refresh again. Your set has not changed.';
  showRefreshStatus(msg,'warning');document.getElementById('notify').textContent=msg;
  return;
 }
 refreshBusy=true;
 for(const id of ['refreshAll','refreshOrder']){
  const b=document.getElementById(id);b.disabled=true;b.textContent='Refreshing…';
 }
 showRefreshStatus('Generating new selections for '+unlocked+' unlocked positions. Your protected songs and mixing settings will stay.','loading');
 // Defer generation one frame to let the browser paint the loading state.
 window.setTimeout(()=>{
  const oldSet={playlist:[...before],discovery:cfg.discovery,refreshHistory:(cfg.refreshHistory||[]).map(a=>[...a]),locks:lockSnapshot(),lockUndo:lockUndo.map(x=>({locks:x.locks.map(v=>({...v})),pins:x.pins.map(v=>({...v}))})),manualOrder:Array.isArray(cfg.manualOrder)?[...cfg.manualOrder]:null,pins:pinSnapshot(),variation:cfg.variation,refreshAvoid:[...(cfg.refreshAvoid||[])],manualUndo:manualUndo.map(v=>Array.isArray(v)?[...v]:null),swapUndo:swapUndo.map(v=>({pins:v.pins.map(p=>({...p})),locks:(v.locks||[]).map(p=>({...p})),manualOrder:Array.isArray(v.manualOrder)?[...v.manualOrder]:null}))};
  const priorFullRefresh=lastFullRefresh;
  const priorMoveAssist=moveAssist,priorLastReflow=lastReflow;
  const wasManual=Array.isArray(cfg.manualOrder);
  try{
   lastFullRefresh=oldSet;
   moveAssist=null;lastReflow=null;
   cfg.manualOrder=null;
   clearAutoSnapshot();
   cfg.refreshAvoid=before;
   cfg.refreshHistory=[before,...(Array.isArray(cfg.refreshHistory)?cfg.refreshHistory:[])].slice(0,8);
   cfg.variation++;
   manualUndo=[];lockUndo=[];swapUndo=[];
   keepSwaps();saveManualOrder();
   optimizeSoftPositions=true;
   try{render();}finally{optimizeSoftPositions=false;}
   cfg.locks=lockSnapshot().map(l=>{const i=playlist.findIndex(t=>String(t.id)===l.id);return i<0?l:{...l,position:i/Math.max(1,playlist.length-1),slot:i};});
   saveSongLocks();
   const prev=new Set(before),kept=playlist.filter(t=>prev.has(String(t.id))).length;
   const newCount=playlist.length-kept;
   const changedSlots=playlist.filter((t,i)=>before[i]!==String(t.id)).length;
   const keptMoved=oldSet.locks.filter(l=>l.mode==='keep').filter(l=>{
    const oldIndex=before.indexOf(String(l.id));
    const nextIndex=playlist.findIndex(t=>String(t.id)===String(l.id));
    return oldIndex>=0&&nextIndex>=0&&oldIndex!==nextIndex;
   }).length;
   const protectedCount=playlist.filter(t=>protectedIds.has(String(t.id))).length;
   updateDiscoveryInfo();
   const message=newCount>0
    ?'Refreshed! '+newCount+' new songs; '+kept+' retained ('+protectedCount+' protected). '+keptMoved+' kept song(s) repositioned. '+changedSlots+' positions changed.'+(wasManual?' Your previous manual arrangement was saved for Restore.':'')+' Click Restore Previous Set to undo.'
    :'Refresh completed, but the generator found no new eligible songs under your current settings. Try expanding Library scope or unlocking more tracks. Restore Previous Set is available.';
   showRefreshStatus(message,newCount>0?'success':'warning');
   document.getElementById('notify').textContent=message;
   document.getElementById('restoreFullSet').disabled=false;
  }catch(err){
   cfg.manualOrder=oldSet.manualOrder;cfg.pins=oldSet.pins;cfg.locks=oldSet.locks;
   cfg.variation=oldSet.variation;cfg.refreshAvoid=oldSet.refreshAvoid;cfg.discovery=oldSet.discovery;cfg.refreshHistory=oldSet.refreshHistory;
   manualUndo=oldSet.manualUndo;lockUndo=oldSet.lockUndo;swapUndo=oldSet.swapUndo;
   lastFullRefresh=priorFullRefresh;moveAssist=priorMoveAssist;lastReflow=priorLastReflow;
   saveSongLocks();keepSwaps();saveManualOrder();
   const message='Refresh failed; your original set has been preserved. '+(err&&err.message?err.message:'Please retry.');
   showRefreshStatus(message,'error');document.getElementById('notify').textContent=message;
   console.error('DJ set refresh failed',err);
  }finally{
   refreshBusy=false;
   for(const id of ['refreshAll','refreshOrder']){
    const b=document.getElementById(id);b.disabled=false;b.textContent='↻ Refresh unlocked songs';
   }
  }
 },25);
}
function restoreLastFullSet(){
 if(!lastFullRefresh)return;
 const old=lastFullRefresh;lastFullRefresh=null;
 cfg.manualOrder=old.manualOrder;
   cfg.pins=old.pins;cfg.locks=old.locks||[];lockUndo=old.lockUndo||[];saveSongLocks();
  cfg.variation=old.variation;
 cfg.refreshAvoid=old.refreshAvoid;cfg.discovery=old.discovery||cfg.discovery;cfg.refreshHistory=old.refreshHistory||[];document.getElementById('discoveryMode').value=cfg.discovery;
 if(!Array.isArray(cfg.manualOrder)&&Array.isArray(old.playlist))adoptAutoSnapshot(old.playlist);
 manualUndo=old.manualUndo;
 swapUndo=old.swapUndo;
 keepSwaps();saveManualOrder();
 render();
   document.getElementById('notify').textContent='Previous set restored with its exact order, manual edits, and song locks.';
 updateDiscoveryInfo();
 showRefreshStatus('Previous set restored. Song locks, manual moves, and original track order are back.','success');
}
