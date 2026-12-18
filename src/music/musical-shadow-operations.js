// These opt-in adapters independently compute the candidate scores from facts.
// Shared lower-level policy and safeguards stay authoritative. No normal caller
// adopts these decisions.
function q01OperationFacts(){
 const facts=new WeakMap();
 return track=>{
  if(!facts.has(track))facts.set(track,musicalTrackFacts(track));
  return facts.get(track);
 };
}
function q01GenerationShadow(observeCandidate){
 const get=q01OperationFacts();
 const profiles=[...soundProfiles], direct=[...preferredDirectIds];
 try{
  return planGeneratedSet({observeCandidate,candidateScore(track,input){
   const {i,p,b,e,prev,following,recent,recency,count}=input;
   const fact=get(track),candidate=fact.legacyInputs,tag=fact.genre.legacy,tempo=fact.tempo.legacy,energy=fact.energy.legacy;
   let score=quality(track)*.85-Math.abs(tempo-b)*4.8-Math.abs(energy-e)*14.5+
    preferenceImpact(track)*.8-recordingRecencyCost(recency.get(fact.recording.family));
   if(cfg.style==='blend')score+=p<.2?(tag==='groovy'||tag==='house'?5:tag==='bass'?-5:0):p>.38&&tag==='tech'?6:0;
   if(prev){
    const neighbor=get(prev),edge=musicalTransitionFacts(neighbor,fact);
    score-=Math.max(0,Math.abs(tempo-neighbor.tempo.legacy)-1.2)*8.5;
    score+=edge.harmonic==='compatible'?9:edge.harmonic==='incompatible'?-5:-1;
    score-=profileSlopePenalty(track,prev,p,count);
   }
   if(following){
    const edge=musicalTransitionFacts(fact,get(following));
    score+=edge.harmonic==='compatible'?9:edge.harmonic==='incompatible'?-5:0;
    score-=transitionPenalty(track,following)*1.25;
   }
   const artist=candidate.artist.split(/[,/&]/)[0].toLowerCase().trim();
   if(artist.length>4&&recent.some(t=>get(t).legacyInputs.artist.toLowerCase().includes(artist)))score-=13;
   if(candidate.seconds/60<Math.max(1.25,cfg.interval-1.35))score-=24;
   const jitter=cfg.discovery==='deep'?21:cfg.discovery==='balanced'?8:14;
   score+=Math.min(5,candidate.plays*.33)+hash(fact.identity.trackId,i,cfg.variation)*jitter;
   if(!candidate.genre)score-=5;
   return score;
  }});
 }finally{
  soundProfiles.splice(0,soundProfiles.length,...profiles);
  preferredDirectIds.clear();
  for(const id of direct)preferredDirectIds.add(id);
 }
}
function q01AddShadow(track){
 const get=q01OperationFacts(),fact=get(track),tempo=fact.tempo.legacy,n=playlist.length;
 return Array.from({length:n+1},(_,index)=>{
  const previous=playlist[index-1],next=playlist[index];
  const position=index/Math.max(1,n);
  const neighbors=[previous,next].filter(Boolean).map(get);
  const edges=[previous&&musicalTransitionFacts(get(previous),fact),next&&musicalTransitionFacts(fact,get(next))].filter(Boolean);
  let score=quality(track)*.6+preferenceImpact(track)*.75-Math.abs(tempo-desiredBpm(position))*5-
   Math.abs(fact.energy.legacy-desiredEnergy(position))*7;
  let compatible=0,known=0;
  for(const [i,edge] of edges.entries()){
   if(edge.harmonic==='unknown')score-=4;
   else if(edge.harmonic==='compatible'){known++;compatible++;score+=32;}
   else{known++;score-=17;}
   score-=Math.max(0,Math.abs(neighbors[i].tempo.legacy-tempo)-1)*8;
  }
  if(previous&&next&&musicalTransitionFacts(get(previous),get(next)).harmonic==='compatible')score-=9;
  if(index===0&&tempo>cfg.start+6)score-=10;
  if(index===n&&tempo<cfg.peak-7)score-=10;
  return {index,score,compatible,known,edges,refusal:addEligibility(track)||insertionIssue(track,index)};
 }).sort((a,b)=>b.score-a.score);
}
function q01SwapShadow(slot,limit=12){
 if(limit===0||!Number.isInteger(slot)||!playlist[slot])return [];
 const get=q01OperationFacts(),original=get(playlist[slot]);
 const pos=slot/Math.max(1,playlist.length-1),bpm=desiredBpm(pos),energy=desiredEnergy(pos);
 const previous=playlist[slot-1],next=playlist[slot+1];
 const neighbors=[previous,next].filter(Boolean).map(get);
 const ranked=[];
 for(const track of filterRecommendationPool('swap')){
  if(swapEligibility(track,slot)||!suggestedSwapGenreAllowed(track))continue;
  const fact=get(track),input=fact.legacyInputs,tag=fact.genre.legacy;
  let score=quality(track)*1.2-Math.abs(fact.tempo.legacy-bpm)*3.8-
   Math.abs(fact.energy.legacy-energy)*10.5+preferenceImpact(track);
  if(input.genre&&input.genre===original.legacyInputs.genre)score+=10;
  else if(tag===original.genre.legacy)score+=5;
  else if(tag==='other'||tag==='dance')score-=15;
  if(['tech','house','groovy','bass'].includes(tag))score+=7;
  else if(tag==='other')score-=28;
  const edges=[previous&&musicalTransitionFacts(get(previous),fact),next&&musicalTransitionFacts(fact,get(next))].filter(Boolean);
  let hits=0;
  for(const [i,edge] of edges.entries()){
   if(edge.harmonic==='compatible'){score+=38;hits++;}
   else score-=edge.harmonic==='incompatible'?16:4;
   score-=Math.max(0,Math.abs(neighbors[i].tempo.legacy-fact.tempo.legacy)-1)*6;
  }
  const artist=input.artist.split(/[,/&]/)[0].toLowerCase().trim();
  if(artist.length>4&&neighbors.some(t=>t.legacyInputs.artist.toLowerCase().includes(artist)))score-=10;
  if(input.seconds/60<Math.max(1.25,cfg.interval-1.35))score-=21;
  ranked.push({id:fact.identity.trackId,family:fact.recording.family,score,hits,total:edges.length,edges});
 }
 ranked.sort((a,b)=>b.score-a.score);
 const families=new Set(),ids=new Set(),readback=[];
 for(const row of ranked){
  if(ids.has(row.id)||families.has(row.family))continue;
  ids.add(row.id);families.add(row.family);readback.push(row);
 }
 return readback.slice(0,limit);
}
