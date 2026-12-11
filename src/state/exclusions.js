// Collection rules travel in portable data. A newer saved list, including an
// explicit clear, wins over stale copies in browser storage or old set frames.
// Older applications must not overwrite evidence-bearing rules they cannot
// interpret. Read old rules when no new copy exists; never rewrite that copy.
const EXCLUSION_KEY='dj_setlist_exclusions_v2:',LEGACY_EXCLUSION_KEY='dj_setlist_exclusions_v1:';
const EXCLUSION_CLOCK_LIMIT=8640000000000000;
const exclusionCopies=new Map(),exclusionCache=new Map();
const recommendationSkips={next:new Map(),swap:new Map(),neighbor:new Map()};
const exclusionKey=entry=>JSON.stringify([entry.mode,entry.key]);
const exclusionTime=value=>value?.updatedAt??0;
const exclusionNeedsV2=entry=>Object.hasOwn(entry,'versionEvidence')||entry.mode==='recording'&&/^\["(?:credited-version-v1|uncertain-version-v1)"/.test(entry.key);
function resolvedRecordingExclusionKey(entry){
 if(entry.key===legacyRecordingKey(entry))return recordingKey(entry);
 // Translate only a corroborated C05 base projection. Keep its version tuple
 // verbatim; never infer remixer evidence from a similar title/artist string.
 try{
  const key=JSON.parse(entry.key);
  if(key.length===3&&['credited-version-v1','uncertain-version-v1'].includes(key[0])&&typeof key[1]==='string'&&typeof key[2]==='string'){
   for(const title of [entry.title,recordingVersion(entry).rootTitle])if(key[1]===legacyRecordingKey(entry,title))return JSON.stringify([key[0],creditFamilyBase(entry,title),key[2]]);
  }
 }catch{}
 return entry.key;
}

function validateExclusions(value,items){
 if(!value||![1,2].includes(value.version)||!items[0]?.collectionId||value.scope!==items[0].collectionId||
    !Array.isArray(value.entries)||value.entries.length>10000||
    (Object.hasOwn(value,'updatedAt')&&(!Number.isSafeInteger(value.updatedAt)||value.updatedAt<1||value.updatedAt>EXCLUSION_CLOCK_LIMIT)))
  throw Error('Invalid recommendation exclusions or collection identity.');
 const keys=new Set();
 for(const entry of value.entries){
  if(!entry||!['track','recording'].includes(entry.mode)||typeof entry.key!=='string'||!entry.key||
    entry.key.length>(entry.mode==='track'?128:32768)||typeof entry.title!=='string'||entry.title.length>4096||
    typeof entry.artist!=='string'||entry.artist.length>4096||
    (entry.mode==='track'&&(!Number.isFinite(entry.seconds)||entry.seconds<0||entry.seconds>86400||typeof entry.kind!=='string'||entry.kind.length>4096)))
   throw Error('Invalid recommendation exclusion.');
  if(Object.hasOwn(entry,'versionEvidence')){
   if(value.version!==2||entry.mode!=='track')throw Error('Unsupported exclusion version evidence.');
   validateVersionEvidence(entry.versionEvidence);
  }
  const key=exclusionKey(entry);
  if(keys.has(key))throw Error('Duplicate recommendation exclusion.');
  keys.add(key);
 }
 if(value.version!==(value.entries.some(exclusionNeedsV2)?2:1))throw Error('Exclusion version does not match recording evidence.');
 return value;
}
function currentExclusions(items=library){
 const scope=items[0]?.collectionId;
 if(!scope)return null;
 if(exclusionCache.has(scope))return exclusionCache.get(scope);
 let local;
 try{
  const raw=localStorage.getItem(EXCLUSION_KEY+scope)??localStorage.getItem(LEGACY_EXCLUSION_KEY+scope);
  if(raw!==null)local=validateExclusions(JSON.parse(raw),items);
 }catch{}
 const portable=exclusionCopies.get(scope);
 const value=exclusionTime(portable)>exclusionTime(local)?portable:local||portable||null;
 exclusionCache.set(scope,value);
 return value;
}
function adoptPortableExclusions(payload){
 if(!payload.exclusions||payload.library[0]?.collectionId!==library[0]?.collectionId)return;
 const {scope}=payload.exclusions;
 const current=currentExclusions();
 if(!current||exclusionTime(payload.exclusions)>exclusionTime(current)){
  exclusionCopies.set(scope,cloneSessionValue(payload.exclusions));
  exclusionCache.delete(scope);
 }
}
function saveExclusionEntries(entries){
 const scope=library[0]?.collectionId;
 if(!scope)throw Error('Import a verified Rekordbox collection to save permanent exclusions.');
 const updatedAt=Math.min(EXCLUSION_CLOCK_LIMIT,Math.max(Date.now(),exclusionTime(currentExclusions())+1));
 const value=validateExclusions({version:entries.some(exclusionNeedsV2)?2:1,scope,updatedAt,entries},library);
 exclusionCopies.set(scope,value);
 exclusionCache.set(scope,value);
 let stored=false;
 try{
  const text=JSON.stringify(value),key=EXCLUSION_KEY+scope;
  localStorage.setItem(key,text);
  stored=localStorage.getItem(key)===text;
 }catch{}
 requestAutoSave();
 schedulePlanningDetails();
 return stored;
}
function setRecommendationExclusion(track,mode){
 const entry={mode,key:mode==='track'?String(track.id):recordingKey(track),title:track.title,artist:track.artist};
 if(mode==='track')Object.assign(entry,{seconds:track.seconds,kind:track.kind,...(track.versionEvidence?{versionEvidence:cloneSessionValue(track.versionEvidence)}:{})});
 exclusionCache.delete(track.collectionId);
 const entries=currentExclusions()?.entries||[],key=exclusionKey(entry);
 return saveExclusionEntries([...entries.filter(e=>exclusionKey(e)!==key),entry]);
}
function notThisTime(track,cycle){
 const scope=collectionScope(),byScope=recommendationSkips[cycle];
 if(!byScope.has(scope))byScope.set(scope,new Set());
 byScope.get(scope).add(recordingKey(track));
 if(cycle==='next')schedulePlanningDetails();
}
function finishRecommendationCycle(cycle){
 const skips=recommendationSkips[cycle];
 if(skips.size&&skips.delete(collectionScope())&&cycle==='next')schedulePlanningDetails();
}
function clearRecommendationCycles(){
 const affectsPlanning=recommendationSkips.next.size>0;
 for(const skips of Object.values(recommendationSkips))skips.clear();
 if(affectsPlanning)schedulePlanningDetails();
}

function resolveExclusionTracks(entries){
 const exact=new Map(),byId=new Map(library.map(track=>[String(track.id),track]));
 const identity=t=>JSON.stringify([t.title,t.artist,t.seconds,t.kind,recordingVersion(t).signature]);
 let byIdentity=null;
 for(const entry of entries){
  if(entry.mode!=='track')continue;
  const original=byId.get(entry.key);
  if(original&&sameRecording(original,entry)){exact.set(entry,entry.key);continue;}
  // A missing/reassigned ID can follow a unique exact metadata match. When
  // uncorroborated the rule stays visible without masking an unrelated song.
  if(!byIdentity){
   byIdentity=new Map();
   for(const track of library){
    const key=identity(track);
    byIdentity.set(key,byIdentity.has(key)?null:track);
   }
  }
  const match=byIdentity.get(identity(entry));
  if(match&&sameRecording(match,entry))exact.set(entry,String(match.id));
 }
 return exact;
}
function exclusionMatcher(cycle='next'){
 const entries=currentExclusions()?.entries||[],skips=recommendationSkips[cycle],skip=skips.size?skips.get(collectionScope()):null;
 if(!entries.length&&!skip?.size)return null;
 const exact=new Set(entries.some(entry=>entry.mode==='track')?resolveExclusionTracks(entries).values():[]);
 const families=new Set(entries.filter(entry=>entry.mode==='recording').map(resolvedRecordingExclusionKey));
 return track=>exact.has(String(track.id))||families.has(recordingKey(track))||Boolean(skip?.has(recordingKey(track)));
}
function filterRecommendationPool(cycle='next'){
 const eligible=filterPool(),excluded=exclusionMatcher(cycle);
 return excluded?eligible.filter(track=>!excluded(track)):eligible;
}
function exclusionFeedback(excluded,eligible,pool,retained){
 if(!excluded)return '';
 const filtered=eligible.length-pool.length,protectedCount=retained.filter(excluded).length;
 return filtered||protectedCount?'Recommendation exclusions filtered '+filtered+' eligible track(s).'+
  (protectedCount?' '+protectedCount+' excluded song(s) stayed because of Must-Play, Keep Song, Lock Position or a pinned replacement.':''):'';
}

if(typeof window.addEventListener==='function')window.addEventListener('storage',event=>{
 if(event.key===null)exclusionCache.clear();
 else if(event.key.startsWith(EXCLUSION_KEY))exclusionCache.delete(event.key.slice(EXCLUSION_KEY.length));
 else if(event.key.startsWith(LEGACY_EXCLUSION_KEY))exclusionCache.delete(event.key.slice(LEGACY_EXCLUSION_KEY.length));
 else return;
 if(typeof renderBrowser==='function')renderBrowser();
 schedulePlanningDetails();
});
