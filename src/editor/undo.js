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
function nextEditOrder(){
 editSequence=Math.max(editSequence,...undoActions().map(action=>action.entry.editOrder||0))+1;
 if(!Number.isSafeInteger(editSequence))throw Error('Editing history sequence is full. Save a current-set backup before continuing.');
 return editSequence;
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
 const order=nextEditOrder();
 Object.assign(entry,{editOrder:order,editLabel:label,editMoveAssist:cloneSessionValue(before.moveAssist)});
 if(lastReflow&&lastReflow!==before.lastReflow&&label==='rebuild'){
  lastReflow.editOrder=order;lastReflow.editLabel=label;
 }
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
