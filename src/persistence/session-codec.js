const SESSION_FORMAT='dj-setlist-explorer';
const SESSION_VERSION=1;
// v1 remains byte-compatible for catalogs without explicit version evidence.
// v2 is an explicit read/write boundary; older applications refuse it safely.
function sessionDataVersion(items,importUndo=null,exclusions=null){
 return items.some(t=>t&&Object.hasOwn(t,'versionEvidence'))||importUndo?.version===2||exclusions?.version===2?2:SESSION_VERSION;
}
function selectionFrame(){return {cfg:cloneSessionValue(cfg),playlist:playlist.map(t=>String(t.id))};}
function historyFrame(){return cloneSessionValue({manualUndo,lockUndo,swapUndo,lastFullRefresh,lastReflow,moveAssist});}
function payloadFromSession(s=null,includeUndo=true){
 const source=s||{library,libraryInfo,cfg,playlist,manualUndo,lockUndo,swapUndo,lastFullRefresh,lastReflow,moveAssist,undoState};
 const importUndo=includeUndo&&source.undoState?(source.undoState.portable||payloadFromSession(source.undoState,false)):null,exclusions=currentExclusions(source.library);
 return {format:SESSION_FORMAT,version:sessionDataVersion(source.library,importUndo,exclusions),library:cloneSessionValue(source.library),info:cloneSessionValue(source.libraryInfo),
 session:{frame:{cfg:cloneSessionValue(source.cfg),playlist:source.playlist.map(t=>String(t.id))},history:cloneSessionValue({manualUndo:source.manualUndo,lockUndo:source.lockUndo,swapUndo:source.swapUndo,lastFullRefresh:source.lastFullRefresh,lastReflow:source.lastReflow,moveAssist:source.moveAssist})},
 importUndo,
 ...(exclusions?{exclusions:cloneSessionValue(exclusions)}:{})};
}
function inspectData(value,depth=0,budget={n:0}){
 if(depth>32||++budget.n>5000000)throw Error('Saved session is too complex.');
 if(typeof value==='number'&&!Number.isFinite(value))throw Error('Nonfinite saved number.');
 if(value&&typeof value==='object')for(const [k,v] of Object.entries(value)){
  if(['__proto__','prototype','constructor'].includes(k))throw Error('Unsafe saved property.');
  inspectData(v,depth+1,budget);
 }
}
function validateFrame(frame,items,index=collectionTrackIndex(items)){
 if(!frame||!frame.cfg||!Array.isArray(frame.playlist))throw Error('Invalid saved session frame.');
 const c=frame.cfg;
 validateSavedControls({...c,savedPlaylist:frame.playlist});
 validateSavedPrefs({artists:c.preferredArtists,influence:c.influence,feature:c.featureArtists,manualStyles:c.manualStyles});
 // Versioned frames must be complete, unlike legacy partial controls.
 for(const k of Object.keys(cfg))if(!['mustPlay','mustPlayDraft','setName','buildDraft'].includes(k)&&!Object.hasOwn(c,k))throw Error('Incomplete saved setting: '+k);
 if(c.manualOrder!==null&&JSON.stringify(c.manualOrder)!==JSON.stringify(frame.playlist))throw Error('Saved manual order and selected tracks disagree.');
 reconcileReferences(items,items,{...c,savedPlaylist:frame.playlist},index);
 validateMustPlayFrame(c,frame.playlist,items,index);
 if(c.buildDraft&&c.buildDraft.collection!==collectionScope(items))throw Error('Saved Build draft collection mismatch.');
}
function historyReferences(history,items,index=collectionTrackIndex(items)){
 if(!history||typeof history!=='object'||Array.isArray(history))throw Error('Invalid editing history.');
 for(const k of ['manualUndo','lockUndo','swapUndo'])if(!Array.isArray(history[k])||history[k].length>60)throw Error('Invalid undo history.');
 for(const entry of history.manualUndo)if(entry!==null&&!Array.isArray(entry)&&(!entry||typeof entry!=='object'||!entry.frame))throw Error('Invalid manual undo entry.');
 for(const entry of history.swapUndo)if(!entry||typeof entry!=='object'||(!entry.frame&&!Array.isArray(entry.pins)))throw Error('Invalid swap undo entry.');
 for(const entry of history.lockUndo)if(!entry||!Array.isArray(entry.locks)||!Array.isArray(entry.pins))throw Error('Invalid lock undo entry.');
 if(history.lastFullRefresh!=null&&(!history.lastFullRefresh.frame||!history.lastFullRefresh.history))throw Error('Invalid refresh restore entry.');
 const validReflow=entry=>entry&&typeof entry==='object'&&!Array.isArray(entry)&&Array.isArray(entry.manualOrder)&&Array.isArray(entry.manualUndo)&&Array.isArray(entry.swapUndo);
 if(history.lastReflow!=null&&!validReflow(history.lastReflow))throw Error('Invalid reflow restore entry.');
 const ids=new Set();
 const validateEditMarker=entry=>{
  if(entry&&typeof entry==='object'&&!Array.isArray(entry)&&
     (Object.hasOwn(entry,'editOrder')||Object.hasOwn(entry,'editLabel'))&&
     (!Number.isSafeInteger(entry.editOrder)||entry.editOrder<1||!EDIT_LABELS.includes(entry.editLabel)))throw Error('Invalid edit sequence or label.');
  if(entry&&typeof entry==='object'&&!Array.isArray(entry)&&Object.hasOwn(entry,'editLastReflow')){
   if(!validReflow(entry.editLastReflow))throw Error('Invalid prior rebuild restore entry.');
   validateEditMarker(entry.editLastReflow);
  }
 };
 const walk=(v,key='')=>{
  if(v==null)return;
  if(['manualUndo','swapUndo'].includes(key)&&Array.isArray(v))v.forEach(validateEditMarker);
  if(['lastFullRefresh','lastReflow'].includes(key))validateEditMarker(v);
  if(key==='history'){for(const id of historyReferences(v,items,index))ids.add(id);return;}
  if(key==='frame'){validateFrame(v,items,index);v.playlist.forEach(id=>ids.add(id));}
  if(['manualOrder','playlist','refreshAvoid'].includes(key)&&Array.isArray(v))for(const id of v){if(typeof id!=='string')throw Error('Invalid history track reference.');ids.add(id);}
  if(key==='refreshHistory'){if(!Array.isArray(v))throw Error('Invalid history.');v.flat().forEach(id=>ids.add(id));}
  if(key==='energyRatings'&&v&&typeof v==='object'){Object.keys(v).forEach(id=>ids.add(id));return;}
  if(key==='manualStyles')return;
  if(key==='id'){if(typeof v!=='string')throw Error('Invalid history identity.');ids.add(v);}
  if(v&&typeof v==='object'){
   if(Object.hasOwn(v,'locks')||Object.hasOwn(v,'pins'))validateSavedControls({locks:v.locks||[],pins:v.pins||[]});
   for(const [k,child] of Object.entries(v))walk(child,k);
  }
 };
 walk(history);
 reconcileReferences(items,items,{savedPlaylist:[...ids]},index);
 return [...ids];
}
function validateSessionPayload(value,allowUndo=true){
 inspectData(value);
 if(!value||value.format!==SESSION_FORMAT||![SESSION_VERSION,2].includes(value.version))throw Error('Unsupported saved session format or version.');
 if(!Array.isArray(value.library))throw Error('Invalid saved catalog.');
 if(value.version!==sessionDataVersion(value.library,value.importUndo,value.exclusions))throw Error('Saved session version does not match recording evidence.');
 if(value.exclusions!==undefined)validateExclusions(value.exclusions,value.library);
 if(value.library.length)validateCatalog(value.library);
 if(!value.info||typeof value.info.name!=='string'||value.info.name.length>4096)throw Error('Invalid saved source information.');
 if(value.info.collectionId&&value.library.some(t=>t.collectionId!==value.info.collectionId))throw Error('Saved collection identity mismatch.');
 if(value.session===null&&value.bootstrap!==true)throw Error('Missing saved session.');
 if(value.session!==null){
  if(!value.session)throw Error('Missing saved session.');
  const index=collectionTrackIndex(value.library);
  validateFrame(value.session.frame,value.library,index);
  historyReferences(value.session.history,value.library,index);
 }
 if(value.importUndo!=null){if(!allowUndo)throw Error('Nested import undo is unsupported.');validateSessionPayload(value.importUndo,false);}
 return value;
}
function encodeSessionPayload(value){
 validateSessionPayload(value);
 const text=JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 if(new TextEncoder().encode(text).length>45000000)throw Error('Saved session exceeds 45 MB. Reduce history or catalog before saving.');
 return text;
}
function parseSessionPayload(text){
 if(typeof text!=='string'||text.length>45000000)throw Error('Saved session exceeds 45 MB.');
 return validateSessionPayload(JSON.parse(text));
}
function readPayloadElement(doc){
 const nodes=doc.querySelectorAll('script#sessionData');
 if(nodes.length!==1||nodes[0].getAttribute('type')!=='application/json')throw Error('Missing or ambiguous JSON session data.');
 const text=nodes[0].textContent;
 return text.trim()==='null'?null:parseSessionPayload(text);
}
function syncSessionControls(){
 for(const [id,key] of [['dur','duration'],['energy','energy'],['start','start'],['peak','peak'],['interval','interval'],['influence','influence'],['discoveryMode','discovery']])document.getElementById(id).value=cfg[key];
 for(const id of ['allGenres','allowStreams','allowSamples','featureArtists'])document.getElementById(id).checked=Boolean(cfg[id]);
 const radio=document.querySelector('#profiles input[value="'+cfg.profile+'"]');if(radio)radio.checked=true;
}
function applySelectionFrame(frame){
 cfg={...cloneSessionValue(frame.cfg),mustPlay:cloneSessionValue(frame.cfg.mustPlay||[]),mustPlayDraft:cloneSessionValue(frame.cfg.mustPlayDraft??null)};clearAutoSnapshot();
 if(!Array.isArray(cfg.manualOrder))adoptAutoSnapshot(frame.playlist);
 syncSessionControls();updateAndRender();
 const actual=playlist.map(t=>String(t.id));
 if(JSON.stringify(actual)!==JSON.stringify(frame.playlist))throw Error('Saved selections could not be restored exactly.');
}
function applyPortableSession(payload,replaceCatalog=false){
 validateSessionPayload(payload);
 if(!replaceCatalog){
  if(payload.session){
   const draft=payload.session.frame.cfg.buildDraft;
   if(draft&&draft.collection!==collectionScope())throw Error('Pending Build draft belongs to another collection. Open the saved HTML directly to resume it.');
   const h=historyReferences(payload.session.history,payload.library);
   reconcileReferences(payload.library,library,{...payload.session.frame.cfg,savedPlaylist:[...new Set([...payload.session.frame.playlist,...h])]});
  }
  if(payload.library[0]?.collectionId&&collectionScope(payload.library)!==collectionScope()&&!confirm('This session belongs to a different collection. Restore corroborated settings and tracks WITHOUT replacing your active library?'))throw Error('Cross-collection restore cancelled.');
 }
 if(replaceCatalog){
  if(Object.values(recommendationSkips).some(scopes=>scopes.size)&&collectionScope(payload.library)!==collectionScope())clearRecommendationCycles();
  library=cloneSessionValue(payload.library);libraryInfo=cloneSessionValue(payload.info);
 }
 adoptPortableExclusions(payload);
 if(payload.session){
  const h=cloneSessionValue(payload.session.history);
  manualUndo=h.manualUndo;lockUndo=h.lockUndo;swapUndo=h.swapUndo;lastFullRefresh=h.lastFullRefresh;lastReflow=h.lastReflow;moveAssist=h.moveAssist;
  rebuildArtistIndexes();applySelectionFrame(payload.session.frame);
 }
 else{rebuildArtistIndexes();updateAndRender();}
 // Import Undo carries a different catalog. Offer it only on full-file reopening,
 // never when restoring settings over a newer active XML.
 undoState=replaceCatalog&&payload.importUndo?{portable:payload.importUndo}:null;
 document.getElementById('undoXmlImport').disabled=!undoState;
 updateLibraryImportStatus();renderMoveAssist();
}
function undoManualEdit(){
 if(importBusy||projectBusy||autoRecovering)throw Error('Finish the current library, project or recovery operation before undoing edits.');
 if(!manualUndo.length)return;
 restoreEditorHistory(()=>{
  const entry=manualUndo.pop(),locks=lockUndo.pop();
  discardLaterEdits(entry?.editOrder);
  if(entry&&Object.hasOwn(entry,'editLastReflow'))lastReflow=cloneSessionValue(entry.editLastReflow);
  if(entry?.editOrder)moveAssist=cloneSessionValue(entry.editMoveAssist??null);
  if(entry&&entry.frame)applySelectionFrame(entry.frame);
  else{cfg.manualOrder=entry;if(locks){cfg.locks=locks.locks;cfg.pins=locks.pins;}clearAutoSnapshot();updateAndRender();}
 });
 saveSongLocks();keepSwaps();saveManualOrder();
}
function undoSwapEdit(){
 if(importBusy||projectBusy||autoRecovering)throw Error('Finish the current library, project or recovery operation before undoing a swap.');
 if(!swapUndo.length)return;
 restoreEditorHistory(()=>{const entry=swapUndo.pop();discardLaterEdits(entry.editOrder);if(Object.hasOwn(entry,'editLastReflow'))lastReflow=cloneSessionValue(entry.editLastReflow);if(entry.editOrder)moveAssist=cloneSessionValue(entry.editMoveAssist??null);if(entry.frame)applySelectionFrame(entry.frame);else{cfg.pins=entry.pins;cfg.locks=entry.locks||[];cfg.manualOrder=entry.manualOrder;clearAutoSnapshot();updateAndRender();}});
 saveSongLocks();keepSwaps();saveManualOrder();
}

async function sealSessionPayload(value){
 const copy=cloneSessionValue(value);delete copy.integrity;
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(copy)));
 return {...copy,integrity:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')};
}
async function verifySessionIntegrity(value){
 if(value.session===null&&value.bootstrap===true&&!value.integrity)return value; // build-only empty-session demo
 if(typeof value.integrity!=='string'||(await sealSessionPayload(value)).integrity!==value.integrity)throw Error('Saved session integrity check failed. The data is corrupted or was changed.');
 return value;
}
