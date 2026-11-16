// Data lives in one inert JSON element. Saving never rewrites executable code.
function currentSetBackupPayload(){
 const exclusions=currentExclusions();
 return {format:SESSION_FORMAT,version:SESSION_VERSION,library:cloneSessionValue(library),info:cloneSessionValue(libraryInfo),
  session:{frame:selectionFrame(),history:{manualUndo:[],lockUndo:[],swapUndo:[],lastFullRefresh:null,lastReflow:null,moveAssist:null}},importUndo:null,
  ...(exclusions?{exclusions:cloneSessionValue(exclusions)}:{})};
}
async function downloadUpdatedHtml(options={}){
 try{
  if(refreshBusy||importBusy||projectBusy||autoRecovering||pointerReorder||dragOrigin!==null)throw Error('Finish the active operation before saving.');
  const currentOnly=options.currentOnly===true,stamp=typeof autosaveStamp==='function'?autosaveStamp():null;
  // Capture UI and data in the same turn. Hashing yields to browser events.
  const copy=document.documentElement.cloneNode(true),data=copy.querySelector('script#sessionData');
  const payload=await sealSessionPayload(currentOnly?currentSetBackupPayload():payloadFromSession()),text=encodeSessionPayload(payload);
  // Exercise the decoder before creating a download.
  parseSessionPayload(text);
  if(!data)throw Error('Session data element is missing.');
  data.textContent=text;
  copy.querySelectorAll('[data-project-runtime]').forEach(node=>node.remove());
  // Browser recovery metadata (possibly other files/collections) is not portable.
  copy.querySelector('#recoveryChoices')?.replaceChildren();
  for(const id of ['autoRecoveryPanel','studioRecoveryOffer']){const e=copy.querySelector('#'+id);if(e)e.hidden=true;}
  const recoveryNotice=copy.querySelector('#recoveryNotice');if(recoveryNotice)recoveryNotice.textContent='';
  for(const id of ['swapBackdrop','addBackdrop']){const e=copy.querySelector('#'+id);if(e)e.hidden=true;}
  for(const dialog of copy.querySelectorAll('dialog[open]'))dialog.removeAttribute('open');
  copy.querySelector('body').style.overflow='';
  const html='<!doctype html>\n'+copy.outerHTML;
  if(new TextEncoder().encode(html).length>45000000)throw Error('Complete HTML snapshot exceeds 45 MB.');
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='DJ_Setlist_Explorer_Library_'+catalogFingerprint(payload.library)+'.html';document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  if(typeof recordPortableBackup==='function')recordPortableBackup(stamp,currentOnly);
  if(!currentOnly)await cacheSession(payload);
  importNotice(currentOnly?'Current-set backup downloaded with exact selections, settings, locks, pins and pending Must-Play choices. Undo/restore/import histories are intentionally omitted from THIS COPY; your working session and browser checkpoints are unchanged.':'Snapshot downloaded with exact selections and editing history. Uncommitted Add/Swap choices are not applied. Reopen the file to verify.','success');
  return true;
 }catch(err){importNotice('Could not save updated HTML: '+err.message+'. Use Current-set backup if undo history exceeds the full-session limit. Your working session and earlier backups are unchanged.','error');return false;}
}
