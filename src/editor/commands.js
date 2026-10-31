// UI commands have one rollback boundary. Planning errors do not leave partial
// settings, histories, lock changes, or views behind.
function runEditorCommand(action){
 const before=captureSession();
 try{action();assertProtectedSet(playlist);assertRecordingSet(playlist,before.playlist);saveSongLocks();keepSwaps();saveManualOrder();return true;}
 catch(error){restoreSession(before);syncSessionControls();importNotice('Change cancelled: '+error.message+' Previous session retained.','error');return false;}
}
function changeSettings(action){return runEditorCommand(()=>{action();syncSessionControls();updateAndRender();});}
function validateManualIds(ids){
 if(!Array.isArray(ids)||ids.length>120||ids.some(id=>typeof id!=='string'))throw new ConstraintError('Manual set must contain at most 120 track IDs.');
 const byId=new Map(library.map(t=>[String(t.id),t]));
 const tracks=ids.map(id=>{const t=byId.get(id);if(!t)throw new ConstraintError('Manual track '+id+' is missing.');return t;});
 return assertProtectedSet(tracks);
}
