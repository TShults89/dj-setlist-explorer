async function startApplication(){
 document.body.dataset.sessionReady='false';
 let payload=null;
 try{payload=readPayloadElement(document);if(payload)await verifySessionIntegrity(payload);}
 catch(err){updateAndRender();updateLibraryImportStatus();importNotice('Saved session could not be opened: '+err.message+'. Import XML or restore a valid saved file; no browser catalog was substituted.','error');document.body.dataset.sessionReady='true';wireSessionPersistence();return;}
 try{
  renderProfilePreviews();
  if(payload){if(payload.session===null)loadPrefs();applyPortableSession(payload,true);}
  else{loadPrefs();normalizeGenreStyle();updateAndRender();updateLibraryImportStatus();}
  syncSessionControls();if(payload?.session)persistenceNotice('Opened saved session. New edits are unsaved until Save updated HTML.');wireSessionPersistence();
 }catch(err){library=[];cfg=cloneSessionValue(DEFAULT_SETTINGS);playlist=[];lastPool=[];manualUndo=[];lockUndo=[];swapUndo=[];lastFullRefresh=null;lastReflow=null;moveAssist=null;undoState=null;clearAutoSnapshot();rebuildArtistIndexes();updateAndRender();syncSessionControls();wireSessionPersistence();importNotice('Saved session could not be opened: '+err.message,'error');}
 if(typeof initializePortableStatus==='function')initializePortableStatus(!!payload?.session);
 document.body.dataset.sessionReady='true';
}
if(!initializeMusicalEvidenceObserver())startApplication();
