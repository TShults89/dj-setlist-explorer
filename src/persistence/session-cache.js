const SESSION_CACHE_KEY='dj_setlist_session_v1:';
function persistenceNotice(message){document.getElementById('sessionPersistenceStatus').textContent=message;}
async function cacheSession(payload=null){
 try{
  const data=payload||await sealSessionPayload(payloadFromSession());
  const text=encodeSessionPayload(data);
  // One atomic browser write; never a mixture of separately saved settings.
  localStorage.setItem(SESSION_CACHE_KEY+collectionScope(data.library),text);
  persistenceNotice('Browser session saved. Keep a downloaded HTML for a portable copy.');
  return true;
 }catch(err){persistenceNotice('Browser session could not be saved: '+err.message+'. Download HTML to retain your work.');return false;}
}
async function restoreBrowserSession(){
 if(importBusy){persistenceNotice('Another import is active. Retry afterward.');return;}
 try{
  importBusy=true;
  const raw=localStorage.getItem(SESSION_CACHE_KEY+collectionScope());
  if(!raw)throw Error('No browser session exists for this collection.');
  const data=parseSessionPayload(raw);await verifySessionIntegrity(data);
  sessionTransaction(()=>applyPortableSession(data,false));
  persistenceNotice('Browser session restored explicitly; active XML retained.');
 }catch(err){persistenceNotice('Browser restore failed: '+err.message+'. Current session unchanged.');}
 finally{importBusy=false;}
}
function wireSessionPersistence(){
 document.getElementById('restoreBrowserSession').addEventListener('click',restoreBrowserSession);
 for(const name of ['input','change','click'])document.addEventListener(name,e=>{
  if(e.target.closest?.('#restoreBrowserSession,#saveUpdatedHtml'))return;
  persistenceNotice('Changes are unsaved. Save updated HTML to retain the complete session.');
 });
}
