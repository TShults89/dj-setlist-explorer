// Data lives in one inert JSON element. Saving never rewrites executable code.
// The assembler fills an immutable, data-free shell. Capture application source
// once while its original inline script executes, before imports or live edits.
const PORTABLE_HTML_SHELL=/*__PORTABLE_HTML_SHELL__*/null;
const PORTABLE_APPLICATION_SOURCE=typeof document==='object'?document.currentScript?.textContent:null;
function portableHtml(text){
 if(typeof PORTABLE_HTML_SHELL!=='string'||!PORTABLE_APPLICATION_SOURCE)throw Error('The trusted portable application shell is unavailable.');
 const copy=new DOMParser().parseFromString(PORTABLE_HTML_SHELL,'text/html');
 const data=copy.getElementById('sessionData'),program=copy.getElementById('appLogic');
 if(!data||!program||copy.querySelectorAll('script').length!==2)throw Error('The trusted portable application shell is invalid.');
 data.textContent=text;
 program.textContent=PORTABLE_APPLICATION_SOURCE;
 return '<!doctype html>\n'+copy.documentElement.outerHTML;
}
function currentSetBackupPayload(){
 const exclusions=currentExclusions();
 return {format:SESSION_FORMAT,version:sessionDataVersion(library,null,exclusions),library:cloneSessionValue(library),info:cloneSessionValue(libraryInfo),
  session:{frame:selectionFrame(),history:{manualUndo:[],lockUndo:[],swapUndo:[],lastFullRefresh:null,lastReflow:null,moveAssist:null}},importUndo:null,
  ...(exclusions?{exclusions:cloneSessionValue(exclusions)}:{})};
}
async function downloadUpdatedHtml(options={}){
 try{
  if(refreshBusy||importBusy||projectBusy||autoRecovering||pointerReorder||dragOrigin!==null)throw Error('Finish the active operation before saving.');
  const currentOnly=options.currentOnly===true,stamp=typeof autosaveStamp==='function'?autosaveStamp():null;
  // Only the intentionally selected logical payload may contain user data.
  const payload=await sealSessionPayload(currentOnly?currentSetBackupPayload():payloadFromSession()),text=encodeSessionPayload(payload);
  // Exercise the decoder before creating a download.
  parseSessionPayload(text);
  const html=portableHtml(text);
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
