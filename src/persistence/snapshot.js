function safeJSJSON(value){return JSON.stringify(value).replace(/</g,'\\u003c').replace(/\\u2028/g,'\\u2028').replace(/\\u2029/g,'\\u2029')}
function downloadUpdatedHtml(){
 try{
  const copy=document.documentElement.cloneNode(true);
  const code=copy.querySelector('script#appLogic');
  if(!code)throw Error('Could not find the embedded application script.');
  let src=code.textContent;
  const libBlock=/\/\*__LIBRARY_START__\*\/[\s\S]*?\/\*__LIBRARY_END__\*\//;
  const stateBlock=/\/\*__SNAPSHOT_STATE_START__\*\/[\s\S]*?\/\*__SNAPSHOT_STATE_END__\*\//;
  if(!libBlock.test(src)||!stateBlock.test(src))throw Error('Library save markers not found.');
  const pref={artists:cfg.preferredArtists,influence:cfg.influence,feature:cfg.featureArtists,manualStyles:cfg.manualStyles};
  const controls={duration:cfg.duration,profile:cfg.profile,energy:cfg.energy,start:cfg.start,peak:cfg.peak,interval:cfg.interval,style:cfg.style,variation:cfg.variation,allGenres:cfg.allGenres,allowStreams:cfg.allowStreams,allowSamples:cfg.allowSamples,pins:pinSnapshot(),locks:lockSnapshot(),manualOrder:Array.isArray(cfg.manualOrder)?[...cfg.manualOrder]:null,savedPlaylist:!Array.isArray(cfg.manualOrder)?playlist.map(t=>String(t.id)):null,refreshAvoid:[...(cfg.refreshAvoid||[])],discovery:cfg.discovery,refreshHistory:(cfg.refreshHistory||[]).map(a=>[...a]),energyRatings:{...(cfg.energyRatings||{})}};
  src=src.replace(libBlock,()=>'/*__LIBRARY_START__*/\nlet library='+safeJSJSON(library)+';\n/*__LIBRARY_END__*/');
  src=src.replace(stateBlock,()=>'/*__SNAPSHOT_STATE_START__*/\nconst EMBEDDED_LIBRARY_INFO='+safeJSJSON(libraryInfo)+';\nconst EMBEDDED_PREFS='+safeJSJSON(pref)+';\nconst EMBEDDED_CONTROLS='+safeJSJSON(controls)+';\n/*__SNAPSHOT_STATE_END__*/');
  // JavaScript source is stored as text, not executed until the saved page is reopened.
  code.textContent=src;
  const html='<!doctype html>\n'+copy.outerHTML;
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='DJ_Setlist_Explorer_Library_'+catalogFingerprint(library)+'.html';document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  importNotice('Snapshot downloaded: '+library.length.toLocaleString()+' tracks, '+catalogStats(library).apple+' Apple Music references, signature '+catalogFingerprint(library)+'. REOPEN THE DOWNLOADED FILE and verify these numbers. Your currently open original HTML and existing bookmark do not change automatically.','success');
 }catch(err){importNotice('Could not save updated HTML: '+err.message,'error');}
}
