// Track IDs remain source IDs inside the single active collection so musical
// jitter stays unchanged. Persisted annotations are always collection-scoped.
function collectionScope(items=library){
 return items[0]?.collectionId || 'legacy-'+catalogFingerprint(items);
}
function trackIdentity(track){return collectionScope([track])+':'+String(track.id);}
function scopedStorageKey(key){return key+':'+collectionScope();}
function readTrackStorage(key){
 // Legacy records have no trusted namespace; their embedded snapshot is the
 // only safe source of track state. Never adopt browser annotations by checksum.
 if(!library[0]?.collectionId)return null;
 return localStorage.getItem(scopedStorageKey(key));
}
function writeTrackStorage(key,value){localStorage.setItem(scopedStorageKey(key),value);}
function sameRecording(a,b){
 return a.title===b.title && a.artist===b.artist && a.seconds===b.seconds && a.kind===b.kind && recordingVersionCompatible(a,b);
}
class RecordingVersionConflict extends Error{}
class ArtistCreditConflict extends Error{}
function validateCatalog(items){
 if(!Array.isArray(items)||!items.length||items.length>100000)throw Error('Invalid collection size (1–100000 tracks required).');
 const scopes=new Set(items.map(t=>t?.collectionId).filter(v=>v!=null));
 if(scopes.size>1||(scopes.size&&items.some(t=>!t?.collectionId)))throw Error('Mixed collection identities.');
 const seen=new Set();
 for(const t of items){
  if(!t||typeof t!=='object')throw Error('Invalid track record.');
  if(Object.hasOwn(t,'versionEvidence'))validateVersionEvidence(t.versionEvidence);
  if(typeof t.id!=='string'||!t.id.trim()||['__proto__','constructor','prototype'].includes(t.id)||t.id.length>128||/[\x00-\x1f<>"'&]/.test(t.id))throw Error('Missing or unsafe TrackID.');
  if(seen.has(t.id))throw Error('Duplicate TrackID '+t.id+'. Resolve duplicate IDs in the export first.');
  seen.add(t.id);
  if(t.collectionId!=null&&(typeof t.collectionId!=='string'||!/^[a-zA-Z0-9-]{1,128}$/.test(t.collectionId)))throw Error('Invalid collection identity.');
  for(const key of ['title','artist','genre','key','kind','date','label']){
   if(typeof t[key]!=='string'||t[key].length>4096||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(t[key]))throw Error('Invalid track text: '+key);
  }
  if(!t.title.trim())throw Error('Missing track title.');
  for(const [key,max] of [['bpm',400],['seconds',86400],['plays',1e9],['bitrate',1e6],['year',9999]]){
   if(typeof t[key]!=='number'||!Number.isFinite(t[key])||t[key]<0||t[key]>max)throw Error('Invalid numeric metadata: '+key);
  }
  if(typeof t.stream!=='boolean'||typeof t.sample!=='boolean')throw Error('Invalid media flags.');
 }
 return items;
}
function collectionTrackIndex(items){return new Map(items.map(t=>[String(t.id),t]));}
function reconcileReferences(oldItems,nextItems,controls,old=collectionTrackIndex(oldItems),next=oldItems===nextItems?old:collectionTrackIndex(nextItems)){
 const referenced=new Set([...(controls.manualOrder||[]),...(controls.savedPlaylist||[]),...(controls.mustPlay||[]).map(x=>x.id),...(controls.mustPlayDraft||[]).map(x=>x.id),...(controls.buildDraft?.settings?.mustPlay||[]).map(x=>x.id),...(controls.locks||[]).map(x=>x.id),...(controls.pins||[]).map(x=>x.id),...Object.keys(controls.energyRatings||{}),...(controls.refreshAvoid||[]),...(controls.refreshHistory||[]).flat()].map(String));
 const conflicts=[];let versionConflict=false,creditConflict=false;
 for(const id of referenced){
  if(!old.has(id)||!next.has(id))conflicts.push(id+' (missing or changed ID)');
  else if(old!==next&&!sameRecording(old.get(id),next.get(id))){
   const a=old.get(id),b=next.get(id);
   if(!recordingVersionCompatible(a,b)){versionConflict=true;conflicts.push(id+' (reassigned or ambiguous recording version: '+recordingVersionDescription(a)+' → '+recordingVersionDescription(b)+')');}
   else if(a.artist!==b.artist||recordingCreditRoleSignature(a)!==recordingCreditRoleSignature(b)){creditConflict=true;conflicts.push(id+' (reassigned or unresolved artist credit: '+recordingCreditDescription(a)+' → '+recordingCreditDescription(b)+')');}
   else conflicts.push(id+' (reassigned or ambiguous ID)');
  }
 }
 if(conflicts.length)throw new (versionConflict?RecordingVersionConflict:creditConflict?ArtistCreditConflict:Error)('Unresolved track references: '+conflicts.slice(0,12).join(', ')+'. Import cancelled; no substitutions made.'+(versionConflict?' Review Remixer/Mix and title credits in the XML, or explicitly open a new collection. Existing locks, ratings and histories were retained.':''));
 return controls;
}
