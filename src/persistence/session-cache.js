const SESSION_CACHE_KEY='dj_setlist_session_v1:';
const SESSION_CACHE_V2_KEY='dj_setlist_session_v2:';
let legacyRestoreRequest=0,legacyRestoreActive=0;
function persistenceNotice(message){document.getElementById('sessionPersistenceStatus').textContent=message;}
async function cacheSession(payload=null){
 try{
  const data=payload||await sealSessionPayload(payloadFromSession());
  const text=encodeSessionPayload(data);
  // One atomic browser write; never a mixture of separately saved settings.
  const scope=collectionScope(data.library),key=SESSION_CACHE_V2_KEY+scope;
  // Keep the newer cache domain after a deliberate v1 restoration, too.
  localStorage.setItem(data.version===2||localStorage.getItem(key)!==null?key:SESSION_CACHE_KEY+scope,text);
  persistenceNotice('Browser session saved. Keep a downloaded HTML for a portable copy.');
  return true;
 }catch(err){persistenceNotice('Browser session could not be saved: '+err.message+'. Download HTML to retain your work.');return false;}
}
async function restoreBrowserSession(){
 if(activeProject){persistenceNotice('Start a new set before opening a legacy browser save.');return;}
 if(projectBusy||autoRecovering||refreshBusy||(importBusy&&!legacyRestoreActive)){persistenceNotice('Another import or recovery is active. Retry afterward.');return;}
 const request=++legacyRestoreRequest;
 legacyRestoreActive=request;importBusy=true;
 try{
  // Capture identities AND monotonic revisions: value equality alone misses
  // a draft created/discarded, an edit/revert, or a project round trip (ABA).
  const session=cfg,catalog=library,collection=collectionScope(),draft=cfg.mustPlayDraft;
  const revision=sessionChangeRevision,buildRevision=buildDraftRevision;
  const projectRevision=activeProjectRevision,preferenceRevision=sessionPreferenceRevision;
  const stamp=autosaveStamp();
  const raw=localStorage.getItem(SESSION_CACHE_V2_KEY+collectionScope())??localStorage.getItem(SESSION_CACHE_KEY+collectionScope());
  if(!raw)throw Error('No browser session exists for this collection.');
  const data=parseSessionPayload(raw);await verifySessionIntegrity(data);
  if(request!==legacyRestoreRequest)return;
  // No await between this fence and the existing atomic apply/rollback.
  if(session!==cfg||catalog!==library||collection!==collectionScope()||draft!==cfg.mustPlayDraft||
     revision!==sessionChangeRevision||buildRevision!==buildDraftRevision||
     projectRevision!==activeProjectRevision||preferenceRevision!==sessionPreferenceRevision||
     activeProject||projectBusy||autoRecovering||stamp!==autosaveStamp()){
   const message='Browser restore cancelled because the draft or session changed. Current work unchanged. Retry the restore after reviewing your work.';
   persistenceNotice(message);
   // The recovery dialog can be closed while a Build draft remains editable.
   if(applicationView.screen==='build')document.getElementById('buildError').textContent=message;
   return;
  }
  sessionTransaction(()=>applyPortableSession(data,false));
  persistenceNotice('Browser session restored explicitly; active XML retained.');
 }catch(err){if(request===legacyRestoreRequest)persistenceNotice('Browser restore failed: '+err.message+'. Current session unchanged.');}
 finally{
  // Superseded verification must not unlock or repaint the newer operation.
  if(legacyRestoreActive===request){legacyRestoreActive=0;importBusy=false;requestAutoSave();}
 }
}
function wireSessionPersistence(){
 document.getElementById('restoreBrowserSession').addEventListener('click',restoreBrowserSession);
 initializeAutoSave();
}
