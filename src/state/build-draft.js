// The pending Build form is part of the session, but only committed fields
// participate in selection, scoring and history.
const BUILD_FIELDS=[
 'duration','profile','energy','start','peak','interval','style','allGenres',
 'allowStreams','allowSamples','discovery','preferredArtists','influence',
 'featureArtists','manualStyles','mustPlay'
];
let buildDraftRevision=0;
function buildSettings(source){
 const settings=Object.fromEntries(BUILD_FIELDS.map(key=>[key,cloneSessionValue(source[key]??DEFAULT_SETTINGS[key])]));
 return {...settings,setName:source.setName||'Untitled set'};
}
function buildDirectionStamp(){
 return JSON.stringify([buildSettings(cfg),cfg.mustPlayDraft??null]);
}
function makeBuildDraft(mode){
 const settings=buildSettings(mode==='edit'?cfg:DEFAULT_SETTINGS);
 if(mode==='edit'&&cfg.mustPlayDraft!==null&&cfg.mustPlayDraft!==undefined){
  settings.mustPlay=cloneSessionValue(cfg.mustPlayDraft);
 }
 return {
  mode,collection:collectionScope(),settings,resetRotation:false,
  base:mode==='edit'?buildDirectionStamp():null
 };
}
function validateSetName(name){
 if(typeof name!=='string'||!name.trim()||name.length>60)throw Error('Enter a set name of up to 60 characters.');
}
function validateBuildDraft(draft){
 if(!draft||!['new','edit'].includes(draft.mode)||typeof draft.collection!=='string'||draft.collection.length>160||
    typeof draft.resetRotation!=='boolean'||(draft.mode==='new'?draft.base!==null:typeof draft.base!=='string'||draft.base.length>120000)){
  throw Error('Invalid Build draft.');
 }
 const settings=draft.settings,keys=[...BUILD_FIELDS,'setName'];
 if(!settings||Object.keys(settings).length!==keys.length||keys.some(key=>!Object.hasOwn(settings,key)))throw Error('Incomplete Build settings.');
 validateSetName(settings.setName);
 validateSavedControls(settings);
 validateSavedPrefs({artists:settings.preferredArtists,influence:settings.influence,feature:settings.featureArtists,manualStyles:settings.manualStyles});
 validateMustPlay(settings.mustPlay);
}
function setBuildDraft(draft){
 if(draft===null)delete cfg.buildDraft;
 else cfg.buildDraft=draft;
 buildDraftRevision++;
 requestAutoSave();
}
function commitBuildDraft(draft){
 validateBuildDraft(draft);
 if(!library.length)throw Error('Import a Rekordbox library in Home & My Music first.');
 if(draft.collection!==collectionScope())throw Error('This draft belongs to a different collection. Start a new draft.');
 if(draft.mode==='edit'&&draft.base!==buildDirectionStamp())throw Error('Set direction changed since this draft opened. Discard it and reopen Edit Set Direction to load current settings.');
 if(draft.settings.start<110||draft.settings.start>150||draft.settings.peak<110||draft.settings.peak>150){
  throw Error('Set the starting and peak BPM to values from 110 to 150 in Advanced Settings.');
 }
 if(draft.settings.peak<draft.settings.start)throw Error('Peak BPM must be at least the starting BPM.');
 requirePlanningPeak(draft.settings);
 if(autoSaveBusy()||!document.getElementById('swapBackdrop').hidden||!document.getElementById('addBackdrop').hidden){
  throw Error('Finish the current library, refresh or track operation first.');
 }
 const changed=runEditorCommand(()=>{
  if(draft.mode==='edit')pushManualUndo();
  Object.assign(cfg,cloneSessionValue(draft.settings));
  delete cfg.buildDraft;
  cfg.mustPlayDraft=null;
  cfg.manualOrder=null;
  if(draft.mode==='new'){
   cfg.locks=[];
   cfg.pins=[];
   cfg.variation=DEFAULT_SETTINGS.variation;
  }
  if(draft.resetRotation){
   cfg.refreshHistory=[];
   cfg.refreshAvoid=[];
  }else if(draft.mode==='new'){
   rememberSelectionForRotation(playlist);
  }
  moveAssist=null;
  lastReflow=null;
  const byId=new Map(library.map(track=>[String(track.id),track]));
  for(const entry of cfg.mustPlay){
   const reason=mustPlayEligibility(byId.get(entry.id));
   if(reason)throw new ConstraintError('Cannot require track '+entry.id+'. '+reason);
  }
  clearAutoSnapshot();
  updateSelection();
  if(!playlist.length)throw new ConstraintError('No eligible recordings. Adjust the library filters or choose Must-Play Tracks.');
  if(draft.mode==='new'){
   manualUndo=[];lockUndo=[];swapUndo=[];lastFullRefresh=null;
   // Import Undo restores a whole session, so an older import belongs to
   // the previous set just like its order, swap and refresh histories.
   undoState=null;document.getElementById('undoXmlImport').disabled=true;
  }
  syncSessionControls();
  render();
 },draft.mode==='edit'?'rebuild':'configuration',{newHistory:draft.mode==='new'});
 if(changed){
  finishRecommendationCycle('next');
  savePrefs();
  requestAutoSave();
  const notes=selectionDiagnostics.filter(message=>message.startsWith('Could not include')||message.startsWith('Discovery: ')||message.startsWith('Recommendation exclusions')||message.startsWith('Must-Play'));
  if(notes.length)document.getElementById('notify').textContent=notes.join(' ');
 }
 return changed;
}

function hasPreviousBuildSession(){
 if(!library.length)return false;
 // An untouched starter from the first XML import has no previous set.
 // Treat restored sessions and imports over an earlier library as work.
 const previous=undoState?.portable||undoState;
 const {buildDraft,...settings}=cfg;
 if(!playlist.length&&Array.isArray(settings.manualOrder)&&!settings.manualOrder.length)settings.manualOrder=null;
 return previous?.library.length!==0||lockUndo.length>0||undoActions().length>0||
  JSON.stringify(settings)!==JSON.stringify(DEFAULT_SETTINGS);
}

async function commitProtectedNewSet(draft,isCurrentBuild){
 const stamp=autosaveStamp(),projectRevision=activeProjectRevision;
 const draftRevision=buildDraftRevision,sessionRevision=sessionChangeRevision;
 const commit=()=>{
  if(!isCurrentBuild()||projectBusy||projectSaveAsOpen||autoRecovering||
     projectRevision!==activeProjectRevision||draftRevision!==buildDraftRevision||
     sessionRevision!==sessionChangeRevision||stamp!==autosaveStamp()){
   throw Error('The working set or draft changed during recovery protection. Review the draft and try Generate Set again.');
  }
  const changed=commitBuildDraft(draft);
  // A reopened or saved pending New Set draft can have a named owner.
  if(changed&&activeProject)setActiveProject(null);
  return changed;
 };
 if(activeProject){
  if(!await flushAutoSave(true))throw Error('Could not save the previous set. Use Save As or Export .djset before trying Generate Set again.');
  return commit();
 }
 let attempted=false,changed=false;
 try{
  await storeRecoveryPayload(payloadFromSession(),'before-new-set',()=>{
   attempted=true;
   changed=commit();
  });
 }catch(error){
  if(attempted)throw error;
  throw Error('Could not protect the previous set in Browser recovery. Save a copy or restore browser storage, then try again. '+error.message);
 }
 return changed;
}
