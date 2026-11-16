// UI commands have one rollback boundary. Planning errors do not leave partial
// settings, histories, lock changes, or views behind.
function runEditorCommand(action){
 if(importBusy||projectBusy||autoRecovering){
  importNotice('Finish the active library, project or recovery operation before editing.','error');
  return false;
 }
 try{return applySessionChange(before=>{action();assertProtectedSet(playlist);assertRecordingSet(playlist,before.playlist);saveSongLocks();keepSwaps();saveManualOrder();return true;});}
 catch(error){syncSessionControls();importNotice('Change cancelled: '+error.message+' Previous session retained.','error');return false;}
}
function changeSettings(action){return runEditorCommand(()=>{action();syncSessionControls();updateAndRender();});}
function validateManualIds(ids){
 if(!Array.isArray(ids)||ids.length>120||ids.some(id=>typeof id!=='string'))throw new ConstraintError('Manual set must contain at most 120 track IDs.');
 const byId=new Map(library.map(t=>[String(t.id),t]));
 const tracks=ids.map(id=>{const t=byId.get(id);if(!t)throw new ConstraintError('Manual track '+id+' is missing.');return t;});
 return assertProtectedSet(tracks);
}
