function applyLibrary(newLibrary,info,makeUndo=true,confirmedUpdate=false,{onHistoryReset,onStarterCancelled}={}){
 validateCatalog(newLibrary);
 return sessionTransaction(before=>{
  const controls=cloneSessionValue(cfg);
  let historyReset=false;
  if(confirmedUpdate){
   reconcileReferences(library,newLibrary,{...controls,savedPlaylist:playlist.map(t=>String(t.id))});
   try{
    const referenced=historyReferences(historyFrame(),library);
    reconcileReferences(library,newLibrary,{savedPlaylist:referenced});
   }catch(error){if(error instanceof RecordingVersionConflict||error instanceof ArtistCreditConflict)throw error;historyReset=true;}
  }
  const scope=confirmedUpdate?collectionScope():(globalThis.crypto?.randomUUID?.()||'collection-'+Date.now()+'-'+Math.random().toString(36).slice(2));
  const candidate=newLibrary.map(t=>({...t,sourceId:t.id,collectionId:scope}));
  if(!confirmedUpdate){
   clearRecommendationCycles();
   delete cfg.buildDraft;
   delete cfg.setName;
   cfg.mustPlayDraft=null;cfg.mustPlay=[];cfg.pins=[];cfg.locks=[];cfg.manualOrder=null;cfg.energyRatings={};cfg.refreshAvoid=[];cfg.refreshHistory=[];
  }
  library=candidate;libraryInfo={...info,collectionId:scope,identityVersion:1};
  if(!confirmedUpdate||historyReset){manualUndo=[];lockUndo=[];swapUndo=[];lastFullRefresh=null;moveAssist=null;lastReflow=null;}
  swapSlot=null;addCandidate=null;clearAutoSnapshot();
  if(confirmedUpdate&&!Array.isArray(cfg.manualOrder))adoptAutoSnapshot(before.playlist.map(t=>String(t.id)));
  rebuildArtistIndexes();browserLimit=50;
  document.getElementById('findTrack').value='';document.getElementById('artistSearch').value='';
  document.getElementById('artistSuggestions').innerHTML='';
  updateLibraryImportStatus();
  try{updateAndRender();}
  catch(error){
   // Import is not a request to commit an ambiguous starter selection. Keep
   // every XML entry available, defer the starter set, and retain Import Undo.
   // All other planning/import failures keep the original rollback boundary.
   if(confirmedUpdate||before.playlist.length||!(error instanceof CreditAmbiguityError))throw error;
   cfg.manualOrder=[];clearAutoSnapshot();updateSelection();
   selectionDiagnostics.push('Starter set cancelled: '+error.message);render();
   onStarterCancelled?.(error.message);requestAutoSave();
  }
  // Keep the transaction's rollback snapshot intact. Only the published
  // Import Undo checkpoint drops the older Undo reference.
  if(makeUndo)undoState={...before,undoState:null};
  document.getElementById('undoXmlImport').disabled=!undoState;
  if(historyReset)onHistoryReset?.();
  return library;
 });
}
