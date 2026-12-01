let refreshBusy=false;
const REFRESH_RESTORE_LIMIT=8;
function showRefreshStatus(message,state='success'){
 for(const id of ['refreshResult','refreshResultOrder']){const el=document.getElementById(id);if(el){el.textContent=message;el.dataset.state=state;}}
}
function refreshEntireSet(){
 if(refreshBusy||importBusy||projectBusy||autoRecovering)return;
 if(!playlist.length){showRefreshStatus('Nothing to refresh yet. Import a library or generate a set first.','warning');return;}
 const before=playlist.map(t=>String(t.id)),protectedIds=new Set(protectedRequests().map(l=>String(l.id)));
 if(before.every(id=>protectedIds.has(id))){showRefreshStatus('All '+before.length+' songs are protected. Unlock a song before refreshing. Your set has not changed.','warning');return;}
 const fingerprint=JSON.stringify(cfg);
 const old={frame:selectionFrame(),history:historyFrame()};
 let oldest=old;
 for(let i=1;i<REFRESH_RESTORE_LIMIT&&oldest.history.lastFullRefresh;i++)oldest=oldest.history.lastFullRefresh;
 const expired=!!oldest.history.lastFullRefresh;
 if(expired)oldest.history.lastFullRefresh=null;
 // Other embedded editing histories have their own depth and byte limits.
 if(JSON.stringify(old).length>8000000){showRefreshStatus('Refresh history is too large. Save your session before starting a new one.','warning');return;}
 refreshBusy=true;
 for(const id of ['refreshOrder']){const b=document.getElementById(id);b.disabled=true;b.textContent='Refreshing…';}
 showRefreshStatus('Generating new selections for unlocked positions.','loading');
 window.setTimeout(()=>{
  try{
   if(JSON.stringify(cfg)!==fingerprint||pointerReorder||dragOrigin!==null||JSON.stringify(playlist.map(t=>String(t.id)))!==JSON.stringify(before)){
    showRefreshStatus('Settings or edits changed while refresh was pending. Refresh cancelled; your newer edits were kept.','warning');return;
   }
   applySessionChange(rollback=>{
   lastFullRefresh={...old,editOrder:nextEditOrder(),editLabel:'refresh'};moveAssist=null;lastReflow=null;cfg.manualOrder=null;clearAutoSnapshot();
   rememberSelectionForRotation(rollback.playlist);cfg.variation++;
   manualUndo=[];lockUndo=[];swapUndo=[];
   optimizeSoftPositions=true;try{updateAndRender();}finally{optimizeSoftPositions=false;}
   cfg.locks=lockSnapshot().map(l=>{const i=playlist.findIndex(t=>String(t.id)===l.id);return i<0||l.mode==='position'?l:{...l,position:i/Math.max(1,playlist.length-1),slot:i};});
   encodeSessionPayload(payloadFromSession());
   saveSongLocks();keepSwaps();saveManualOrder();
   const count=playlist.filter(t=>!before.includes(String(t.id))).length;
   const notes=selectionDiagnostics.filter(message=>message.startsWith('Discovery: ')||message.startsWith('Could not include')||message.startsWith('Recommendation exclusions')||message.startsWith('Must-Play'));
   showRefreshStatus(['Refreshed: '+count+' changed selections.',...notes,'Restore Previous Set undoes this refresh.'].join(' ')+
    (expired?' The oldest refresh restore expired. The last '+REFRESH_RESTORE_LIMIT+' remain available.':''),count?'success':'warning');
   document.getElementById('restoreFullSet').disabled=false;
   });
   finishRecommendationCycle('next');
  }catch(err){showRefreshStatus('Refresh failed; exact previous session preserved. '+err.message,'error');}
  finally{refreshBusy=false;for(const id of ['refreshOrder']){const b=document.getElementById(id);b.disabled=false;b.textContent='↻ Refresh for new songs';}}
 },25);
}
function restoreLastFullSet(){
 if(!lastFullRefresh)return;
 try{
  restoreEditorHistory(()=>{
   const saved=cloneSessionValue(lastFullRefresh),h=saved.history;
   if(!saved.frame)throw Error('This old refresh history cannot restore an exact session.');
   manualUndo=h.manualUndo;lockUndo=h.lockUndo;swapUndo=h.swapUndo;lastFullRefresh=h.lastFullRefresh;lastReflow=h.lastReflow;moveAssist=h.moveAssist;
   applySelectionFrame(saved.frame);
  });
  saveSongLocks();keepSwaps();saveManualOrder();showRefreshStatus('Previous set restored with exact settings, selections and editing history.','success');
  renderUndoAction();return true;
 }catch(err){showRefreshStatus('Restore failed; current session unchanged. '+err.message,'error');}
 return false;
}
