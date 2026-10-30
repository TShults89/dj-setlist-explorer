document.getElementById('newXmlFile').addEventListener('change',async e=>{
 const file=e.target.files&&e.target.files[0];e.target.value='';if(!file)return;
 if(importBusy){importNotice('Another import is still running. Retry when it finishes.','error');return;}
 importBusy=true;
 const btn=document.querySelector('label[for="newXmlFile"]');
 btn.style.pointerEvents='none';btn.textContent='Reading XML…';
 importNotice('Reading and validating '+file.name+'. Your current library will stay intact if anything fails.');
 try{
  if(file.size>45000000)throw Error('XML exceeds the 45 MB limit.');
  const xml=await file.text();
  const allParsed=extractRekordboxXML(xml);
  const excludedApple=cfg.allowStreams?0:allParsed.filter(t=>t.stream).length;
  const next=cfg.allowStreams?allParsed:allParsed.filter(t=>!t.stream);
  if(!next.length)throw Error('No non-Apple Music tracks were found. Your existing library has not been changed.');
   const oldIds=new Set(library.map(t=>t.id));
  const newIds=new Set(next.map(t=>t.id));
  const added=next.filter(t=>!oldIds.has(t.id)).length;
  const removed=library.filter(t=>!newIds.has(t.id)).length;
  const oldApple=catalogStats(library).apple;
  const revision=await catalogRevision(next);
  const priorById=new Map(library.map(t=>[t.id,t]));
  const matches=next.filter(t=>priorById.has(t.id)&&sameRecording(priorById.get(t.id),t)).length;
  const update=matches>0&&confirm('Treat this XML as an update to the SAME collection? '+matches+' corroborated TrackIDs. OK preserves the prior set only if every referenced track matches. Cancel imports as a NEW collection, with no inherited locks, order or ratings. Undo restores the previous session.');
  applyLibrary(next,{name:file.name,importedAt:new Date().toISOString(),excludedAppleMusic:excludedApple,xmlEntries:allParsed.length,revision},true,update);
  libraryChangedThisSession=true;
  const summary=catalogStats(library);

  let note='ACTIVE LIBRARY VERIFIED: '+file.name+' · '+summary.count.toLocaleString()+' tracks · '+summary.apple.toLocaleString()+' Apple Music refs (was '+oldApple+'). '+(excludedApple?'Excluded '+excludedApple.toLocaleString()+' Apple Music entries from imported XML. ':'')+'Signature '+summary.fingerprint+'. '+added.toLocaleString()+' added / '+removed.toLocaleString()+' removed TrackIDs. Your preferred artists and musical controls are preserved. '+(update?'Confirmed same-collection update; exact prior set retained.':'New collection: previous track annotations, locks, order and histories were cleared; Undo restores the exact previous session.');
  const unknown=library.filter(t=>!t.bpm||!t.key||t.title==='Untitled').length;
  if(unknown)note+=' '+unknown+' tracks have missing BPM, key or title; unknown BPM stays 0, unknown key stays blank, missing title is Untitled.';
  if(summary.apple)note+=' The selected XML itself contains Apple Music references; these are searchable but excluded from auto-generated sets unless enabled.';
  else note+=' No Apple Music references remain in the active catalog.';
  try{await storeCurrentLibrary();note+=' Saved in this browser.';}catch{note+=' This browser could not store it automatically.';}
  importNotice(note+' Click “Save updated HTML” for a permanent, portable copy.','success');
 }catch(err){importNotice('Import cancelled: '+(err.message||String(err))+'. Your previous library is unchanged.','error');}
 finally{importBusy=false;btn.style.pointerEvents='';btn.textContent='Choose updated XML';}
});
document.getElementById('undoXmlImport').addEventListener('click',async()=>{
 if(!undoState||importBusy)return;
 importBusy=true;
 try{undoLibraryImport();}catch(err){importBusy=false;importNotice('Undo failed; current session preserved: '+err.message,'error');return;}
 try{await storeCurrentLibrary();}catch{}
 importBusy=false;
 importNotice('Reverted to previous library ('+library.length.toLocaleString()+' entries). Exact previous session restored.','success');
});
// Optional migration: read a previously saved standalone explorer WITHOUT executing its code.
// This is useful when changing to a new version without losing the current manual running order.
document.getElementById('oldHtmlFile').addEventListener('change',async e=>{
 const file=e.target.files&&e.target.files[0];e.target.value='';if(!file)return;
 if(importBusy){importNotice('Another import is still running. Retry when it finishes.','error');return;}
 importBusy=true;
 const status='Previous saved HTML';
 try{
  if(file.size>45000000)throw Error('HTML file is unexpectedly large (over 45 MB).');
  const raw=await file.text();
  const libPart=raw.match(/\/\*__LIBRARY_START__\*\/([\s\S]*?)\/\*__LIBRARY_END__\*\//);
  const statePart=raw.match(/\/\*__SNAPSHOT_STATE_START__\*\/([\s\S]*?)\/\*__SNAPSHOT_STATE_END__\*\//);
  if(!libPart||!statePart)throw Error('This is not a compatible saved DJ Setlist Explorer HTML.');
  const libEntry=libPart[1].match(/\blet library=([^\r\n]*);/);
  if(!libEntry)throw Error('No embedded library was found in that HTML.');
  const newLibrary=JSON.parse(libEntry[1]);
  validateCatalog(newLibrary);
  const getEmbedded=name=>{
    const m=statePart[1].match(new RegExp('\\bconst '+name+'=([^\\r\\n]*);'));
    if(!m)return null;
    try{return JSON.parse(m[1]);}
    catch(err){
     // Early alpha builds used a JavaScript object literal for just the library info.
     // Parse its known metadata safely; never execute arbitrary code from uploaded HTML.
     if(name==='EMBEDDED_LIBRARY_INFO'&&/^\s*\{name:/.test(m[1])){
       const n=m[1].match(/name:'([^']*)'/);
       const when=m[1].match(/importedAt:'([^']*)'/);
       return {name:n?n[1]:'Prior Setlist Explorer',importedAt:when?when[1]:null};
     }
     throw Error('Could not read '+name+' from this older version. '+err.message);
    }
  };
  const rawControls=getEmbedded('EMBEDDED_CONTROLS');
  const controls=rawControls==null?null:validateSavedControls(rawControls);
  const prefs=getEmbedded('EMBEDDED_PREFS');
  const info=getEmbedded('EMBEDDED_LIBRARY_INFO');
  validateSavedPrefs(prefs);
  if(controls)reconcileReferences(newLibrary,library,controls);
  if(controls&&newLibrary[0].collectionId&&collectionScope(newLibrary)!==collectionScope()&&!confirm('This saved set belongs to a different collection. All referenced TrackIDs match title, artist, duration and kind. Restore these corroborated references into the active collection?'))throw Error('Cross-collection settings restore cancelled.');
  sessionTransaction(()=>{
  // A saved HTML is a source of SETTINGS only, not an implicit library replacement.
  // A user's recent XML must never be overwritten by an older embedded snapshot.
  if(controls&&typeof controls==='object'){
   for(const k of ['duration','profile','energy','start','peak','interval','style','variation','allGenres','allowStreams','allowSamples','refreshAvoid','discovery','refreshHistory','energyRatings'])if(Object.hasOwn(controls,k))cfg[k]=controls[k];
   cfg.locks=Array.isArray(controls.locks)?controls.locks:[];
   cfg.pins=Array.isArray(controls.pins)?controls.pins:[];
   cfg.manualOrder=Array.isArray(controls.manualOrder)?controls.manualOrder:null;
  }
  if(prefs&&typeof prefs==='object'){
   cfg.preferredArtists=Array.isArray(prefs.artists)?prefs.artists:[];
   cfg.influence=minMax(Number(prefs.influence??75),0,100);
   cfg.featureArtists=prefs.feature!==false;
   cfg.manualStyles=prefs.manualStyles&&typeof prefs.manualStyles==='object'?prefs.manualStyles:{};
  }
  for(const [id,key] of [['dur','duration'],['energy','energy'],['start','start'],['peak','peak'],['interval','interval']])document.getElementById(id).value=cfg[key];
  for(const id of ['allGenres','allowStreams','allowSamples'])document.getElementById(id).checked=Boolean(cfg[id]);
  const profileInput=document.querySelector('#profiles input[value="'+cfg.profile+'"]');if(profileInput)profileInput.checked=true;
  document.getElementById('influence').value=cfg.influence;
  document.getElementById('featureArtists').checked=cfg.featureArtists;
   cfg.discovery=['balanced','fresh','deep'].includes(cfg.discovery)?cfg.discovery:'fresh';
   cfg.refreshHistory=Array.isArray(cfg.refreshHistory)?cfg.refreshHistory:[];
   document.getElementById('discoveryMode').value=cfg.discovery;
  lastFullRefresh=null;normalizeGenreStyle();
  // Keep the currently loaded collection, regardless of the prior HTML's date.
  const valid=new Set(library.map(t=>String(t.id)));
  cfg.manualOrder=Array.isArray(cfg.manualOrder)?cfg.manualOrder.filter(id=>valid.has(String(id))):null;
  cfg.pins=(cfg.pins||[]).filter(p=>valid.has(String(p.id)));
  cfg.locks=(cfg.locks||[]).filter(p=>valid.has(String(p.id)));
  rebuildArtistIndexes();render();updateLibraryImportStatus();
  if(controls&&Array.isArray(controls.savedPlaylist)&&!Array.isArray(cfg.manualOrder)){
    adoptAutoSnapshot(controls.savedPlaylist.filter(id=>valid.has(String(id))));render();
  }
  });
  savePrefs();saveSongLocks();keepSwaps();saveManualOrder();
  const saved=controls&&Array.isArray(controls.manualOrder)?' Your saved running order and locks were restored using corroborated track metadata.':' Settings imported.';
  const message='Preferences and controls restored from '+file.name+' WITHOUT changing your active library ('+library.length+' tracks, '+catalogStats(library).apple+' Apple Music references).'+saved+' For a NEW library, choose the latest Rekordbox XML above, then save updated HTML.';
  importNotice(message,'success');showRefreshStatus(message,'success');
 }catch(err){importNotice('Could not restore '+status+': '+(err.message||String(err))+'. The current set was not replaced.','error');}
 finally{importBusy=false;}
});

document.getElementById('saveUpdatedHtml').addEventListener('click',downloadUpdatedHtml);
updateLibraryImportStatus();
// Deliberately do NOT auto-replace the bundled catalog using IndexedDB on startup.
// This eliminates ambiguous source changes when opening a bookmarked HTML file.
// Use the XML importer (and Save updated HTML) to explicitly select the active source.
