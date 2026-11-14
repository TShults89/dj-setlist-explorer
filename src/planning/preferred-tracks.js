// Treat direct inclusion as a bounded selection rule. Sound influence continues
// to weight style similarity separately. Fixed and kept selections take priority.
const PREFERRED_TEMPO_JUMP_LIMIT=6;
function includePreferredTracks(set,pool,requests,recency){
 if(!cfg.featureArtists||!set.length)return [];
 const protectedIds=new Set(requests.map(request=>request.id));
 const credited=new Map();
 for(const track of [...pool,...set]){
  if(preferredDirectIds.has(track.id)&&!credited.has(track.id))credited.set(track.id,preferredCredits(track));
 }
 const counts=new Map();
 const countCredits=(track,delta)=>{
  for(const artist of credited.get(track.id)||[])counts.set(artist,(counts.get(artist)||0)+delta);
 };
 for(const track of set)countCredits(track,1);
 const families=new Set(set.map(recordingKey));
 const candidates=pool.filter(track=>credited.has(track.id)).map(track=>({
  track,family:recordingKey(track),artists:credited.get(track.id),
  energy:energyGuess(track),weight:quality(track)*.85+preferenceImpact(track)*.8
 }));
 const missing=[];
 for(const profile of soundProfiles){
  if(counts.get(profile.norm)>0)continue;
  let choice=null;
  const slots=set.flatMap((prior,i)=>{
   if(protectedIds.has(String(prior.id)))return [];
   const position=i/Math.max(1,set.length-1),bpm=desiredBpm(position),energy=desiredEnergy(position);
   const transition=track=>transitionPenalty(set[i-1],track)+transitionPenalty(track,set[i+1]);
   const cost=Math.abs(prior.bpm-bpm)*4.8+Math.abs(energyGuess(prior)-energy)*14.5+
    transition(prior)-quality(prior)*.85-preferenceImpact(prior)*.8;
   const sole=(credited.get(prior.id)||[]).filter(artist=>counts.get(artist)===1);
   const neighbors=[set[i-1],set[i+1]].filter(Boolean);
   const tempoLimit=Math.max(PREFERRED_TEMPO_JUMP_LIMIT,...neighbors.map(track=>Math.abs(track.bpm-prior.bpm)));
   return [{i,bpm,energy,cost,transition,sole,neighbors,tempoLimit}];
  });
  for(const candidate of candidates){
   const {track,family,artists}=candidate;
   if(families.has(family)||!artists.includes(profile.norm))continue;
   const recent=recency.get(family)||0;
   if(choice&&recent>choice.recent)continue;
   for(const {i,bpm,energy,cost,transition,sole,neighbors,tempoLimit} of slots){
    if(sole.some(artist=>!artists.includes(artist)))continue;
    if(neighbors.some(neighbor=>Math.abs(track.bpm-neighbor.bpm)>tempoLimit))continue;
    const penalty=Math.abs(track.bpm-bpm)*4.8+Math.abs(candidate.energy-energy)*14.5+transition(track)-candidate.weight-cost;
    if(!choice||recent<choice.recent||recent===choice.recent&&penalty<choice.penalty)choice={track,i,recent,penalty};
   }
  }
  if(!choice){missing.push(profile.name);continue;}
  const prior=set[choice.i];
  countCredits(prior,-1);
  families.delete(recordingKey(prior));
  set[choice.i]=choice.track;
  families.add(recordingKey(choice.track));
  countCredits(choice.track,1);
 }
 return missing.filter(name=>!counts.get(artistNorm(name)));
}
