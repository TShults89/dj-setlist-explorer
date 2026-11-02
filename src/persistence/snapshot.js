// Data lives in one inert JSON element. Saving never rewrites executable code.
async function downloadUpdatedHtml(){
 try{
  if(refreshBusy||importBusy||pointerReorder||dragOrigin!==null)throw Error('Finish the active operation before saving.');
  const payload=await sealSessionPayload(payloadFromSession()),text=encodeSessionPayload(payload);
  // Exercise the decoder before creating a download.
  parseSessionPayload(text);
  const copy=document.documentElement.cloneNode(true),data=copy.querySelector('script#sessionData');
  if(!data)throw Error('Session data element is missing.');
  data.textContent=text;
  // Browser recovery metadata (possibly other files/collections) is not portable.
  copy.querySelector('#recoveryChoices')?.replaceChildren();
  for(const id of ['autoRecoveryPanel','studioRecoveryOffer']){const e=copy.querySelector('#'+id);if(e)e.hidden=true;}
  const recoveryNotice=copy.querySelector('#recoveryNotice');if(recoveryNotice)recoveryNotice.textContent='';
  const html='<!doctype html>\n'+copy.outerHTML;
  if(new TextEncoder().encode(html).length>45000000)throw Error('Complete HTML snapshot exceeds 45 MB.');
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='DJ_Setlist_Explorer_Library_'+catalogFingerprint(library)+'.html';document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  await cacheSession(payload);
  importNotice('Snapshot downloaded with exact selections and editing history. Reopen the file to verify; the original file and bookmark stay unchanged.','success');
 }catch(err){importNotice('Could not save updated HTML: '+err.message,'error');}
}
