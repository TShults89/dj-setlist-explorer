// Chronology metadata extends the existing independent histories. Old entries
// retain their specialist restore controls because their order is unknown.
const EDIT_LABELS=['move','swap','refresh','rebuild','track edit','configuration','re-roll','protection'];
let editSequence=0;
function undoActions(){
 return [
  {kind:'manual',entry:manualUndo.at(-1)},
  {kind:'swap',entry:swapUndo.at(-1)},
  {kind:'refresh',entry:lastFullRefresh},
  {kind:'rebuild',entry:lastReflow}
 ].filter(action=>action.entry);
}
function nextEditOrder(previous=null,retained=null){
 // A writer may already have appended an unnumbered tail. Reopening also
 // resets this ephemeral counter, so inspect every retained action, including
 // histories embedded in specialist refresh/rebuild restores. Do not number
 // legacy entries or persist a second source of chronology. The command's
 // before-snapshot also covers history retired by a writer before allocation.
 const histories=[{manualUndo,swapUndo,lastFullRefresh,lastReflow},previous],seen=new Set();
 let highest=editSequence;
 while(histories.length){
  const history=histories.pop();if(!history||typeof history!=='object'||seen.has(history))continue;
  seen.add(history);
  if(retained&&Object.hasOwn(history,'editLastReflow'))retained.reflowUndo=true;
  const entries=[...(Array.isArray(history.manualUndo)?history.manualUndo:[]),...(Array.isArray(history.swapUndo)?history.swapUndo:[]),history.lastFullRefresh,history.lastReflow,history.editLastReflow];
  for(const entry of entries){
   if(!entry||typeof entry!=='object')continue;
   if(Object.hasOwn(entry,'editOrder')){
    if(!Number.isSafeInteger(entry.editOrder)||entry.editOrder<1)throw Error('Invalid edit sequence. Previous session retained.');
    highest=Math.max(highest,entry.editOrder);
   }
   histories.push(entry,entry.history);
  }
 }
 const next=highest+1;
 if(!Number.isSafeInteger(next))throw Error('Editing history sequence is full. Save a current-set backup before continuing.');
 editSequence=next;return next;
}
function recordEditAction(before,manualTail,swapTail,label){
 const frame={cfg:before.cfg,playlist:before.playlist.map(track=>String(track.id))};
 if(JSON.stringify(frame)===JSON.stringify(selectionFrame())){
  manualUndo=before.manualUndo;lockUndo=before.lockUndo;swapUndo=before.swapUndo;
  lastFullRefresh=before.lastFullRefresh;lastReflow=before.lastReflow;moveAssist=before.moveAssist;
  return;
 }
 const committed=value=>{
  const settings={...value.cfg};delete settings.buildDraft;delete settings.mustPlayDraft;
  return JSON.stringify({cfg:settings,playlist:value.playlist});
 };
 if(committed(frame)===committed(selectionFrame()))return;
 let entry=swapUndo.at(-1)!==swapTail?swapUndo.at(-1):manualUndo.at(-1)!==manualTail?manualUndo.at(-1):null;
 if(!entry){
  entry={frame};
  manualUndo.push(entry);
  lockUndo.push({locks:cloneSessionValue(before.cfg.locks),pins:cloneSessionValue(before.cfg.pins)});
  if(manualUndo.length>60){manualUndo.shift();lockUndo.shift();}
 }
 const retained={},order=nextEditOrder(before,retained);
 Object.assign(entry,{editOrder:order,editLabel:label,editMoveAssist:cloneSessionValue(before.moveAssist)});
 // Transfer the removed specialist record from the transaction's detached
 // snapshot. It predates this entry, so it cannot point back to the new edit.
 if(before.lastReflow&&!lastReflow)entry.editLastReflow=before.lastReflow;
 if(lastReflow&&lastReflow!==before.lastReflow&&label==='rebuild'){
  lastReflow.editOrder=order;lastReflow.editLabel=label;
 }
 // Sessions carrying the optional snapshot must remain portable. Refuse an
 // over-depth/over-budget edit atomically rather than dropping old history.
 if(entry.editLastReflow||retained.reflowUndo)encodeSessionPayload(payloadFromSession());
}
function discardLaterEdits(order){
 const keep=entry=>!entry?.editOrder||(Number.isSafeInteger(order)&&entry.editOrder<order);
 const paired=manualUndo.map((entry,index)=>({entry,locks:lockUndo[index]||{
  locks:cloneSessionValue(entry?.frame?.cfg.locks||lockSnapshot()),pins:cloneSessionValue(entry?.frame?.cfg.pins||pinSnapshot())
 }})).filter(({entry})=>keep(entry));
 manualUndo=paired.map(value=>value.entry);lockUndo=paired.map(value=>value.locks);
 swapUndo=swapUndo.filter(keep);
 if(lastFullRefresh&&!keep(lastFullRefresh))lastFullRefresh=null;
 if(lastReflow&&!keep(lastReflow))lastReflow=null;
}
function latestUndoAction(){
 return undoActions().filter(action=>Number.isSafeInteger(action.entry.editOrder))
  .sort((a,b)=>b.entry.editOrder-a.entry.editOrder||(a.kind==='rebuild'?-1:b.kind==='rebuild'?1:0))[0];
}
function renderUndoAction(){
 const button=document.getElementById('undoOrder'),action=latestUndoAction(),legacy=undoActions().length>0;
 button.disabled=!action&&!legacy;
 button.textContent=action?'Undo '+action.entry.editLabel:legacy?'Choose older Undo…':'Undo';
 button.title=action?'Reverse the latest '+action.entry.editLabel:legacy?'Older histories have separate restore controls.':'No edit to undo.';
}
function undoLatestEdit(){
 const action=latestUndoAction();
 if(!action){
  if(undoActions().length){
   document.getElementById('editorMore').click();
   document.getElementById('notify').textContent='This older session has separate edit, swap and refresh histories. Choose the matching Undo or Restore action.';
  }
  return false;
 }
 if(action.kind==='manual')undoManualEdit();
 else if(action.kind==='swap')undoSwapEdit();
 else if(action.kind==='refresh')return restoreLastFullSet();
 else return restorePreReflow();
 renderUndoAction();
 return true;
}
