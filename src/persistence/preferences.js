const PREF_KEY='offline_dj_set_preferred_artists_v1';
function savePrefs(){try{localStorage.setItem(PREF_KEY,JSON.stringify({artists:cfg.preferredArtists,influence:cfg.influence,feature:cfg.featureArtists,manualStyles:cfg.manualStyles}))}catch{persistenceNotice('Artist preferences could not be saved in this browser. Save HTML to retain them.');}}
function loadPrefs(){
 try{
  const raw=EMBEDDED_PREFS||JSON.parse(localStorage.getItem(PREF_KEY)||'null');if(!raw)return;
  const prefs={artists:raw.artists||[],influence:raw.influence??75,feature:raw.feature??true,manualStyles:raw.manualStyles||{}};
  validateSavedPrefs(prefs);Object.assign(cfg,{preferredArtists:prefs.artists,influence:prefs.influence,featureArtists:prefs.feature,manualStyles:prefs.manualStyles});
 }catch(err){persistenceNotice('Browser artist preferences unavailable or invalid; defaults retained. Save HTML to retain settings.');}
}
function downloadPrefs(){let s=JSON.stringify({preferredArtists:cfg.preferredArtists,influence:cfg.influence,featurePreferredArtists:cfg.featureArtists,manualStyles:cfg.manualStyles},null,2),url=URL.createObjectURL(new Blob([s],{type:'application/json'})),a=document.createElement('a');a.download='DJ_Artist_Preferences.json';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);}
function loadPreferenceFile(file){
 if(!file)return;
 const reader=new FileReader();reader.onload=()=>{
  try{
   const raw=JSON.parse(reader.result);
   const prefs={artists:raw.preferredArtists,influence:raw.influence??75,feature:raw.featurePreferredArtists??true,manualStyles:raw.manualStyles??{}};
   validateSavedPrefs(prefs);
   sessionTransaction(()=>{cfg.preferredArtists=prefs.artists;cfg.influence=prefs.influence;cfg.featureArtists=prefs.feature;cfg.manualStyles=prefs.manualStyles;syncSessionControls();updateAndRender();});
   savePrefs();document.querySelector('#notify').textContent='Preferences loaded.';
  }catch(err){document.querySelector('#notify').textContent='Could not load preferences: '+err.message+'. Current preferences unchanged.';}
 };reader.onerror=()=>{document.querySelector('#notify').textContent='Could not read preferences file.';};reader.readAsText(file);
}
