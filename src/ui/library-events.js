document.getElementById('newXmlFile').addEventListener('change',async e=>{
 const file=e.target.files&&e.target.files[0];e.target.value='';if(!file)return;
 const mode=document.getElementById('xmlImportMode')?.value||'review';
 if(projectBusy||importBusy||autoRecovering||refreshBusy){importNotice('Finish the current library, project, recovery or refresh operation before importing.','error');return;}
 const fixtureRequested=takeFixtureImportRequest?.()??false;
 const originalStamp=autosaveStamp();
 importBusy=true;
 const btn=document.querySelector('label[for="newXmlFile"]');
 btn.style.pointerEvents='none';btn.textContent='Reading XML…';
 importNotice('Reading and validating '+file.name+'. Your current library will stay intact if anything fails.');
 try{
  if(file.size>45000000)throw Error('XML exceeds the 45 MB limit.');
  const xml=await file.text();
  const allParsed=extractRekordboxXML(xml);
  const keepApple=cfg.allowStreams;
  const appleTotal=allParsed.filter(t=>t.stream).length;
  const excludedApple=keepApple?0:appleTotal;
  const next=keepApple?allParsed:allParsed.filter(t=>!t.stream);
  const reimportApple='Apply Include Apple Music references in Build → Advanced Settings, then return to Home / My Music → Import / update XML and reimport the original XML';
  if(!next.length)throw Error('All '+excludedApple.toLocaleString()+' source entries are Apple Music references and the applied setting excludes them. '+(library.length?reimportApple:EMPTY_LIBRARY_APPLE_REIMPORT));
   const oldIds=new Set(library.map(t=>t.id));
  const newIds=new Set(next.map(t=>t.id));
  const added=next.filter(t=>!oldIds.has(t.id)).length;
  const removed=library.filter(t=>!newIds.has(t.id)).length;
  const revision=await catalogRevision(next);
  if(originalStamp!==autosaveStamp())throw Error('Working changes arrived while reading the XML. Review the current draft and retry');
  const priorById=new Map(library.map(t=>[t.id,t]));
  const matches=next.filter(t=>priorById.has(t.id)&&sameRecording(priorById.get(t.id),t)).length;
  if(mode==='update'&&!matches)throw Error('No corroborated TrackIDs match the active collection. Choose New collection for an unrelated library.');
  const update=mode==='update'||(mode==='review'&&matches>0&&confirm('Treat this XML as an update to the SAME collection? '+matches+' corroborated TrackIDs. OK preserves the prior set only if every referenced track matches. Cancel imports as a NEW collection, with no inherited locks, order or ratings. Undo restores the previous session.'));
  if(activeProject&&!update)throw Error('Start a new set before importing a different collection. Your named set stays saved.');
  let historyReset=false,starterCancelled='';
  applyLibrary(next,{name:file.name,importedAt:new Date().toISOString(),excludedAppleMusic:excludedApple,xmlEntries:allParsed.length,revision},true,update,{onHistoryReset:()=>{historyReset=true;},onStarterCancelled:message=>{starterCancelled=message;}});
  void captureFixtureImport?.(file,fixtureRequested,library);
  const summary=catalogStats(library);

  let note='ACTIVE LIBRARY VERIFIED: '+file.name+' · '+summary.count.toLocaleString()+' tracks indexed · '+summary.apple.toLocaleString()+' of '+appleTotal.toLocaleString()+' source Apple Music references indexed. '+(excludedApple?'Excluded '+excludedApple.toLocaleString()+' Apple Music '+(excludedApple===1?'entry':'entries')+' from imported XML. '+reimportApple+'. ':'')+'Signature '+summary.fingerprint+'. '+added.toLocaleString()+' added / '+removed.toLocaleString()+' removed TrackIDs. Your preferred artists and musical controls are preserved. '+(update?'Confirmed same-collection update; exact prior set retained.':'New collection: previous track annotations, locks, order and histories were cleared; Undo restores the exact previous session.');
  const unknown=library.filter(t=>!t.bpm||!t.key||t.title==='Untitled').length;
  if(starterCancelled)note+=' No starter set was created. '+starterCancelled+' Build a Set lets you choose requirements before retrying; Import Undo retains the previous collection/session.';
  if(historyReset)note+=' Some prior edits could not be verified against this XML. Editing history was cleared. Undo last XML import restores that history and its catalog.';
  if(unknown)note+=' '+unknown+' tracks have missing BPM, key or title; unknown BPM stays 0, unknown key stays blank, missing title is Untitled.';
  const unresolvedVersion=library.filter(t=>t.versionEvidence&&['unknown','conflict'].includes(recordingVersion(t).status)).length;
  if(library.some(t=>t.versionEvidence))note+=' Remixer/Mix credits are XML metadata, not verified audio identity.';
  if(unresolvedVersion)note+=' '+unresolvedVersion+' tracks have unresolved or conflicting version credits; identical unresolved metadata copies retain conservative duplicate grouping. Review their Remixer/Mix and title metadata.';
  if(summary.apple)note+=' Indexed Apple Music references are searchable. Automatic selection still uses the applied settings and musical eligibility.';
  importNotice(note+' See AutoSave for browser recovery status, or use Save Set or Export .djset to keep this work.','success');
 }catch(err){importNotice('Import cancelled: '+(err.message||String(err))+'. Your previous library is unchanged.','error');}
 finally{importBusy=false;btn.style.pointerEvents='';btn.textContent='Choose Rekordbox XML';}
});
document.getElementById('undoXmlImport').addEventListener('click',()=>{
 if(!undoState||projectBusy||importBusy||autoRecovering||refreshBusy)return;
 importBusy=true;
 try{undoLibraryImport();}catch(err){importBusy=false;importNotice('Undo failed; current session preserved: '+err.message,'error');return;}
 importBusy=false;
 importNotice('Reverted to previous library ('+library.length.toLocaleString()+' entries). Exact previous session restored.','success');
});
// Uploaded HTML is parsed inertly. Application code from it is never executed.
document.getElementById('oldHtmlFile').addEventListener('change',async e=>{
 const file=e.target.files?.[0];e.target.value='';if(!file)return;
 if(projectBusy||importBusy||autoRecovering||refreshBusy){importNotice('Finish the current library, project, recovery or refresh operation before restoring.','error');return;}
 const originalStamp=autosaveStamp();
 importBusy=true;
 try{
  if(file.size>45000000)throw Error('HTML exceeds 45 MB.');
  const raw=await file.text(),doc=new DOMParser().parseFromString(raw,'text/html');
  const modern=doc.querySelectorAll('script#sessionData').length>0;
  const modernData=modern?readPayloadElement(doc):null;
  if(modernData)await verifySessionIntegrity(modernData);
  if(originalStamp!==autosaveStamp())throw Error('Working changes arrived while reading the saved session. Review the current draft and retry');
  if(activeProject&&!confirm('Restore this HTML session into “'+activeProject.name+'”? The previous saved version remains in Version history.'))return;
  sessionTransaction(()=>{if(modern){const data=modernData;if(!data?.session)throw Error('This file has no saved session.');applyPortableSession(data,false);}else restoreLegacyHtml(raw);});
  importNotice('Exact session restored from '+file.name+' WITHOUT changing your active library. Legacy files cannot supply histories they never recorded.','success');
  savePrefs();saveSongLocks();keepSwaps();saveManualOrder();
 }catch(err){importNotice('Could not restore saved session: '+err.message+'. Your current session is unchanged.','error');}
 finally{importBusy=false;}
});
document.getElementById('saveUpdatedHtml').addEventListener('click',downloadUpdatedHtml);
