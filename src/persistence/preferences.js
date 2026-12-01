const PREF_KEY='offline_dj_set_preferred_artists_v1';
let preferenceImportRequest=0,sessionPreferenceRevision=0;
function startupPreferenceCopy(){
 return JSON.stringify({artists:cfg.preferredArtists,influence:cfg.influence,feature:cfg.featureArtists,manualStyles:cfg.manualStyles});
}
function savePrefs(){
 sessionPreferenceRevision++;
 try{localStorage.setItem(PREF_KEY,startupPreferenceCopy());}catch{persistenceNotice('Artist preferences could not be saved in this browser. Save HTML to retain them.');}
}
function restoreEditorHistory(action){
 const before=startupPreferenceCopy();
 sessionTransaction(action);
 if(before!==startupPreferenceCopy())savePrefs();
}
function loadPrefs(){
 try{
  const raw=EMBEDDED_PREFS||JSON.parse(localStorage.getItem(PREF_KEY)||'null');if(!raw)return;
  const prefs={artists:raw.artists||[],influence:raw.influence??75,feature:raw.feature??true,manualStyles:raw.manualStyles||{}};
  validateSavedPrefs(prefs);Object.assign(cfg,{preferredArtists:prefs.artists,influence:prefs.influence,featureArtists:prefs.feature,manualStyles:prefs.manualStyles});
 }catch(err){persistenceNotice('Browser artist preferences unavailable or invalid; defaults retained. Save HTML to retain settings.');}
}
function downloadPrefs(settings=cfg){let s=JSON.stringify({preferredArtists:settings.preferredArtists,influence:settings.influence,featurePreferredArtists:settings.featureArtists,manualStyles:settings.manualStyles},null,2),url=URL.createObjectURL(new Blob([s],{type:'application/json'})),a=document.createElement('a');a.download='DJ_Artist_Preferences.json';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);}
function parsePreferenceFile(text){
 const raw=JSON.parse(text);
 const prefs={artists:raw.preferredArtists,influence:raw.influence??75,feature:raw.featurePreferredArtists??true,manualStyles:raw.manualStyles??{}};
 validateSavedPrefs(prefs);
 return {preferredArtists:prefs.artists,influence:prefs.influence,featureArtists:prefs.feature,manualStyles:prefs.manualStyles};
}
async function importPreferenceFile(file,stateStamp,apply,showStatus){
 if(!file)return;
 const request=++preferenceImportRequest;
 try{
  const session=cfg,draft=cfg.buildDraft,catalog=library,stamp=stateStamp();
  const preferenceRevision=sessionPreferenceRevision,draftRevision=buildDraftRevision,projectRevision=activeProjectRevision;
  const text=await file.text();
  if(request!==preferenceImportRequest)return;
  if(session!==cfg||draft!==cfg.buildDraft||catalog!==library||projectRevision!==activeProjectRevision||
     preferenceRevision!==sessionPreferenceRevision||draftRevision!==buildDraftRevision||
     stamp!==stateStamp()||projectBusy||autoRecovering||autoSaveBusy()){
   showStatus('Preference import cancelled because the draft or session changed. Retry the import.');
   return;
  }
  apply(parsePreferenceFile(text));
 }catch(error){
  if(request===preferenceImportRequest)showStatus('Could not load preferences: '+error.message+'. Current preferences unchanged.');
 }
}
function loadPreferenceFile(file){
 const showStatus=message=>{document.getElementById('notify').textContent=message;};
 return importPreferenceFile(file,autosaveStamp,prefs=>{
  sessionTransaction(()=>{Object.assign(cfg,prefs);syncSessionControls();updateAndRender();});
  savePrefs();showStatus('Preferences loaded.');
 },showStatus);
}
