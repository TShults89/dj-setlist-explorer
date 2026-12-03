const AUTO_SAVE_DELAY=650;
let autoSaveReady=false,autoObserveTimer=null,autoSaveTimer=null,autoSaving=null,autoRecovering=false;
// Track checkpoint identity without owning a retired checkpoint.
const autoUndoIdentities=new WeakMap();
let observedUndoIdentity=null,autoUndoToken=0;
let autoObservedStamp=null,autoDirty=false,autoRevision=0,autoLastSaved=null,autoStorageFailure=false;
let recoveryListRevision=0;
let autoStatusCurrent={state:'ready',message:'AutoSave starting…'};
function autosaveStamp(){
 const identity=undoState?(autoUndoIdentities.get(undoState)??Symbol()):null;
 if(identity!==observedUndoIdentity){
  if(undoState)autoUndoIdentities.set(undoState,identity);
  observedUndoIdentity=identity;autoUndoToken++;
 }
 return JSON.stringify([cfg,playlist.map(t=>String(t.id)),{manualUndo,lockUndo,swapUndo,lastFullRefresh,lastReflow,moveAssist},
  libraryInfo,library.length,autoUndoToken,currentExclusions()]);
}
function setAutoSaveStatus(state,message){
 autoStatusCurrent={state,message};
 const el=document.getElementById('autoSaveStatus');if(!el)return;
 el.dataset.state=state;el.textContent=message;
 document.getElementById('autoSaveDetail').textContent=activeProject?('This window is editing “'+activeProject.name+'”. '+(state==='failed'?'Export .djset or try Save As to keep your work.':'Named sets use their own Version history in My Saved Sets.')):state==='failed'?'Browser AutoSave failed. Download Save session HTML now; prior verified checkpoints are retained. '+message:'Automatic checkpoints stay in this browser. Keep a downloaded HTML backup, especially before renaming files, changing browsers, or clearing browser data.';
}
function repaintAutoSaveStatus(){if(autoSaveReady)setAutoSaveStatus(autoStatusCurrent.state,autoStatusCurrent.message);}
function autoSaveBusy(){return importBusy||refreshBusy||pointerReorder||dragOrigin!==null;}
function requestAutoSave(){
 if(typeof updatePortableStatus==='function')updatePortableStatus();
 if(!autoSaveReady||autoRecovering||projectBusy)return;
 clearTimeout(autoObserveTimer);autoObserveTimer=setTimeout(observeAutoSave,0);
}
function observeAutoSave(force=false){
 autoObserveTimer=null;if(!autoSaveReady||autoRecovering||projectBusy&&!force)return;
 if(autoSaveBusy()){autoObserveTimer=setTimeout(observeAutoSave,100);return;}
 try{
  const stamp=autosaveStamp();if(stamp===autoObservedStamp)return;
  autoObservedStamp=stamp;autoDirty=true;autoRevision++;setAutoSaveStatus(activeProject?'unsaved':'saving',activeProject?'Unsaved':'Saving…');
  clearTimeout(autoSaveTimer);autoSaveTimer=setTimeout(()=>flushAutoSave(),AUTO_SAVE_DELAY);
 }catch(error){autoDirty=true;autoStorageFailure=true;setAutoSaveStatus('failed','Save Failed · '+error.message);}
}
async function flushAutoSave(force=false,kind='automatic'){
 do{
  clearTimeout(autoSaveTimer);autoSaveTimer=null;
  if(!autoSaveReady||autoRecovering||projectSaveAsOpen||projectBusy&&!force)return false;
  if(autoSaveBusy()){autoSaveTimer=setTimeout(()=>flushAutoSave(),100);return false;}
  if(!autoSaving){
   observeAutoSave(force);clearTimeout(autoSaveTimer);autoSaveTimer=null;
   if(!autoDirty)return true;
   const revision=autoRevision;
   if(activeProject)setAutoSaveStatus('saving','Saving…');
   autoSaving=(async()=>{
    try{
     // Capture and validate the entire working session for this revision.
     const payload=payloadFromSession();validateSessionPayload(payload);
     const saved=activeProject?await saveActiveProjectRevision(payload,kind):await storeRecoveryPayload(payload);
     autoLastSaved=saved;autoStorageFailure=false;
     if(revision===autoRevision&&autosaveStamp()===autoObservedStamp){autoDirty=false;setAutoSaveStatus('saved',(activeProject?'Saved · ':'All Changes Saved · ')+new Date(saved.savedAt).toLocaleTimeString()+(saved.cleanupPending?' · Older checkpoint cleanup pending':''));}
     else{requestAutoSave();setAutoSaveStatus('saving','Saving…');}
     return true;
    }catch(error){autoDirty=true;autoStorageFailure=true;setAutoSaveStatus('failed','Save Failed · '+error.message);return false;}
   })().finally(()=>{
    autoSaving=null;
    if(autoDirty&&!autoStorageFailure)autoSaveTimer=setTimeout(()=>flushAutoSave(),AUTO_SAVE_DELAY);
   });
  }
  if(!await autoSaving)return false;
  // Forced callers may leave the session next. Observe again after each write
  // so a successful older revision cannot authorize leaving with pending edits.
 }while(force);
 return true;
}
async function refreshRecoveryChoices(){
 const revision=++recoveryListRevision,active=library;
 document.body.dataset.recoveryReady='false';
 const select=document.getElementById('recoveryChoices'),notice=document.getElementById('recoveryNotice');
 try{
  const {valid,invalid,pending}=await listRecoveryCheckpoints({summaries:true,active});
  if(revision!==recoveryListRevision)return [];
  if(active!==library)return refreshRecoveryChoices();
  select.replaceChildren();let firstCompatible=null;
  // Same-file checkpoints come first; other visible files remain explicit choices.
  valid.sort((a,b)=>(Number(b.record.workspace===recoveryWorkspace())-Number(a.record.workspace===recoveryWorkspace()))||(Number(b.count>0)-Number(a.count>0))||b.record.id-a.record.id);
  for(const {record,name,count,match} of valid){
   const option=document.createElement('option');option.value=record.id;option.disabled=!match.compatible;
   let file;try{file=decodeURIComponent(record.workspace.split('/').pop()||'HTML');}catch{file='HTML';}
   const reason=record.reason==='before-new-set'?'Before New Set':record.reason;
   option.textContent=new Date(record.savedAt).toLocaleString()+' · '+name+' · '+count.toLocaleString()+' tracks · '+file+' · '+reason+(match.compatible?'':' · '+match.reason);
   select.append(option);if(firstCompatible===null&&match.compatible)firstCompatible=record.id;
  }
  if(firstCompatible!==null)select.value=firstCompatible;
  document.getElementById('resumeLastSession').disabled=firstCompatible===null;
  document.getElementById('autoRecoveryPanel').hidden=!valid.length&&!invalid&&!pending;
  document.getElementById('studioRecoveryOffer').hidden=firstCompatible===null;
  if(typeof fitStudioList==='function')fitStudioList();
  notice.textContent=(valid.length?(firstCompatible!==null?'Recovery is available. Resume only when you want to replace the current working set; an opened saved HTML is never replaced automatically.':'Checkpoints exist, but none match the active collection. Its library and current set are unchanged.'):'No verified recovery checkpoints are visible to this file.')+(invalid?' '+invalid+' corrupted/incompatible checkpoint(s) ignored.':'')+(pending?' '+pending+' interrupted, unverified save(s) ignored.':'');
  return valid;
 }catch(error){
  if(revision!==recoveryListRevision)return [];
  select.replaceChildren();
  document.getElementById('resumeLastSession').disabled=true;
  document.getElementById('autoRecoveryPanel').hidden=true;
  document.getElementById('studioRecoveryOffer').hidden=true;
  if(!activeProject){autoStorageFailure=true;setAutoSaveStatus('failed','Save Failed · Recovery storage unavailable: '+error.message);}
  notice.textContent='Recovery storage is unavailable. Use Save session for a downloadable HTML backup.';
  return [];
 }finally{if(revision===recoveryListRevision)document.body.dataset.recoveryReady='true';}
}
async function resumeRecoveryCheckpoint(){
 if(projectBusy||autoRecovering||autoSaveBusy())return;
 if(activeProject){document.getElementById('recoveryNotice').textContent='Start a new set before resuming an untitled checkpoint. Your named set stays in My Saved Sets.';return;}
 const id=Number(document.getElementById('recoveryChoices').value);if(!Number.isInteger(id)||id<1)return;
 const originalStamp=autosaveStamp();
 autoRecovering=true;document.getElementById('resumeLastSession').disabled=true;
 try{
  if(autoSaving)await autoSaving;
  const {payload}=await validateRecoveryRecord(await readRecoveryRecord(id)),match=recoveryCompatibility(payload);
  if(originalStamp!==autosaveStamp())throw Error('Working changes arrived during recovery. Retry after reviewing the current set.');
  if(!match.compatible)throw Error(match.reason);
  const restore=()=>{
   if(originalStamp!==autosaveStamp())throw Error('Working changes arrived during recovery. Retry after reviewing the current set.');
   importBusy=true;
   sessionTransaction(()=>{
    const identicalCatalog=canonicalCatalog(payload.library)===canonicalCatalog(library);
    applyPortableSession(payload,match.replaceCatalog);
    if(!match.replaceCatalog&&identicalCatalog){undoState=payload.importUndo?{portable:cloneSessionValue(payload.importUndo)}:null;document.getElementById('undoXmlImport').disabled=!undoState;}
   });
  };
  if(library.length||autoDirty||autosaveStamp()!==autoObservedStamp){
   let restoring=false;
   try{await storeRecoveryPayload(payloadFromSession(),'before-recovery',()=>{restoring=true;restore();});}
   catch(error){
    if(!restoring){autoStorageFailure=true;setAutoSaveStatus('failed','Save Failed · Could not protect current work before recovery: '+error.message);}
    throw error;
   }
  }else restore();
  autoObservedStamp=autosaveStamp();autoDirty=true;autoRevision++;
  document.getElementById('recoveryNotice').textContent='Session resumed explicitly with exact order, settings and editing history. '+(match.replaceCatalog?'Checkpoint library restored.':'Active XML retained.');
  document.dispatchEvent(new Event('dj-session-recovered'));
 }catch(error){document.getElementById('recoveryNotice').textContent='Recovery failed: '+error.message+' Current session unchanged.';}
 finally{importBusy=false;autoRecovering=false;document.getElementById('resumeLastSession').disabled=false;}
 if(autoDirty)await flushAutoSave();
 else requestAutoSave();
}
function initializeAutoSave(){
 if(autoSaveReady)return;autoSaveReady=true;autoObservedStamp=autosaveStamp();
 // Remove recovery UI cloned into older downloads. DB data is never embedded.
 document.getElementById('recoveryChoices').replaceChildren();document.getElementById('autoRecoveryPanel').hidden=true;
 setAutoSaveStatus('ready','AutoSave ready · no new changes yet');
 document.getElementById('resumeLastSession').addEventListener('click',resumeRecoveryCheckpoint);
 document.getElementById('refreshRecoveryChoices').addEventListener('click',refreshRecoveryChoices);
 document.getElementById('saveRecoveryNow').addEventListener('click',async()=>{autoDirty=true;await flushAutoSave(false,activeProject?'checkpoint':'automatic');await refreshRecoveryChoices();});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){observeAutoSave();flushAutoSave();}});
 window.addEventListener('beforeunload',event=>{
  observeAutoSave();if(autoDirty||autoSaving){flushAutoSave();event.preventDefault();event.returnValue='';}
 });
 window.addEventListener('pagehide',()=>{observeAutoSave();flushAutoSave();});
 refreshRecoveryChoices();
}
