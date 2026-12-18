// Q01 evidence is ephemeral. The legacy consumers own all decisions.
const MUSICAL_FACTS_VERSION=1;
function freezeMusicalFacts(value){
 if(value&&typeof value==='object'){
  Object.values(value).forEach(freezeMusicalFacts);
  Object.freeze(value);
 }
 return value;
}
function musicalTrackFacts(track){
 const id=String(track.id), observed=Number.isFinite(track.bpm)&&track.bpm>0?track.bpm:null;
 const rated=Number(cfg.energyRatings?.[id]);
 const rating=Number.isFinite(rated)&&rated>=1&&rated<=10?rated:null;
 const tag=tagType(track);
 const legacyEnergy=energyGuess(track);
 return freezeMusicalFacts({
  version:MUSICAL_FACTS_VERSION,
  identity:{trackId:id,sourceTrackId:track.sourceId??id,collectionId:track.collectionId??null},
  recording:{family:recordingKey(track),version:{...recordingVersion(track)},
   evidence:track.versionEvidence?{...track.versionEvidence}:null,credits:trackArtistParts(track)},
  tempo:{observed,source:observed===null?'missing':'collection-metadata',legacy:track.bpm},
  energy:{evidence:rating!==null?'personal-rating':observed===null?'missing':'metadata-estimate',
   value:rating??(observed===null?null:legacyEnergy),legacy:legacyEnergy},
  genre:{canonical:genreClassification(track),legacy:tag,familyProjection:genreFamily(track)},
  key:camel(track.key)||null,
  legacyInputs:{artist:track.artist||'',genre:track.genre||'',seconds:track.seconds,plays:track.plays}
 });
}
function musicalTransitionFacts(prior,next){
 if(!prior)return {harmonic:'opening',tempoDelta:null};
 const a=prior.key,b=next.key;
 return {harmonic:!a||!b?'unknown':match(a,b)?'compatible':'incompatible',
  tempoDelta:prior.tempo.observed===null||next.tempo.observed===null?null:next.tempo.observed-prior.tempo.observed};
}
function insightMusicalFacts(order=playlist,basic=lastPool){
 const facts=order.map(musicalTrackFacts);
 const edges=facts.map((fact,i)=>musicalTransitionFacts(facts[i-1],fact));
 const keys={compatible:0,incompatible:0,unknown:0,known:0};
 for(const edge of edges){
  if(edge.harmonic==='opening')continue;
  keys[edge.harmonic]++;
  if(edge.harmonic!=='unknown')keys.known++;
 }
 const relevant=generationPoolStages(basic),requests=protectedRequests();
 const requestedIds=new Set(requests.map(r=>String(r.id)));
 const protectedTracks=library.filter(track=>requestedIds.has(String(track.id)));
 const protectedFamilies=new Set(protectedTracks.map(recordingKey));
 const eligible=relevant.pool.filter(t=>cfg.featureArtists||!preferredDirectIds.has(t.id));
 const free=eligible.filter(t=>!protectedFamilies.has(recordingKey(t)));
 const eligibleIDs=new Set(eligible.map(t=>String(t.id)));
 const capacity={basic:relevant.basic.length,candidates:free.length,
  families:new Set(free.map(recordingKey).concat([...protectedFamilies])).size,
  protected:protectedTracks.length,reserved:eligible.length-free.length,
  exceptions:protectedTracks.filter(track=>!eligibleIDs.has(String(track.id))).length};
 return freezeMusicalFacts({
  version:MUSICAL_FACTS_VERSION,keys,capacity,
  constraints:currentArtistInclusionIssues(order,relevant.pool,requests),
  timing:{plannedMinutes:cfg.duration,configuredInterval:cfg.interval,spacing:planningRowSpacing(),
   nativeSeconds:order.every(t=>Number.isFinite(t.seconds)&&t.seconds>0)?order.reduce((total,t)=>total+t.seconds,0):null},
  rows:facts.map((track,i)=>{
   const position=i/Math.max(1,order.length-1);
   return {track,transition:edges[i],target:{tempo:desiredBpm(position),energy:desiredEnergy(position)}};
  })
 });
}
// Verification harnesses may opt in. Normal rendering has no shadow cost
// and never routes decisions, persistence or UI output through these facts.
let receiveQ01Insights=null;
function observeQ01Insights(legacy,rendered){
 if(receiveQ01Insights===null)return;
 receiveQ01Insights(insightMusicalFacts(),legacy,rendered);
}
