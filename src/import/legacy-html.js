function readLegacyHtml(raw){
 if(typeof raw!=='string'||raw.length>45000000)throw Error('Legacy HTML exceeds 45 MB.');
 const inert=new DOMParser().parseFromString(raw,'text/html');
 const scripts=inert.querySelectorAll('script#appLogic');
 if(scripts.length!==1)throw Error('Missing or ambiguous legacy application data.');
 raw=scripts[0].textContent;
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
 return {library:newLibrary,controls,prefs,info};
}
function restoreLegacyHtml(raw){
 const old=readLegacyHtml(raw);
 const c=cloneSessionValue(DEFAULT_SETTINGS);
 if(old.controls){for(const k of Object.keys(c))if(Object.hasOwn(old.controls,k))c[k]=old.controls[k];}
 if(old.prefs)Object.assign(c,{preferredArtists:old.prefs.artists,influence:old.prefs.influence,featureArtists:old.prefs.feature,manualStyles:old.prefs.manualStyles||{}});
 const selected=old.controls?.manualOrder||old.controls?.savedPlaylist;
 if(!Array.isArray(selected))throw Error('Legacy file has no exact saved running order. No tracks were guessed.');
 const payload={format:SESSION_FORMAT,version:1,library:old.library,info:old.info||{name:'Legacy saved HTML'},session:{frame:{cfg:c,playlist:selected},history:{manualUndo:[],lockUndo:[],swapUndo:[],lastFullRefresh:null,lastReflow:null,moveAssist:null}},importUndo:null};
 applyPortableSession(payload,false);
}
