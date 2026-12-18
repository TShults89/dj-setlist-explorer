function legacyGenerationCandidateScore(t,{i,p,b,e,prev,following,recent,recency,family,count}){
    let score=quality(t)*.85-Math.abs(t.bpm-b)*4.8-Math.abs(energyGuess(t)-e)*14.5+preferenceImpact(t)*.8-recordingRecencyCost(recency.get(family));
    let ty=tagType(t);if(cfg.style==='blend'){score+=p<.2?(ty==='groovy'||ty==='house'?5:ty==='bass'?-5:0):p>.38&&ty==='tech'?6:0;}
    if(prev){let delta=Math.abs(t.bpm-prev.bpm);score-=Math.max(0,delta-1.2)*8.5;if(match(prev.key,t.key))score+=9;else if(camel(prev.key)&&camel(t.key))score-=5;else score-=1;score-=profileSlopePenalty(t,prev,p,count);}
     // A fixed/kept track about to enter the mix also influences the preceding selection.
     if(following){score+=match(t.key,following.key)?9:(camel(t.key)&&camel(following.key)?-5:0);score-=transitionPenalty(t,following)*1.25;}
    const a=(t.artist||'').split(/[,/&]/)[0].toLowerCase().trim();if(a.length>4&&recent.some(x=>x.artist.toLowerCase().includes(a)))score-=13;
    const minMix=Math.max(1.25,cfg.interval-1.35);if(t.seconds/60<minMix)score-=24;
     // Variation now influences comparable tracks meaningfully. BPM, key, and genre still dominate.
     const jitter=cfg.discovery==='deep'?21:cfg.discovery==='balanced'?8:14;
    score+=Math.min(5,t.plays*.33)+hash(t.id,i,cfg.variation)*jitter;
    // Avoid defaulting the set to unlabeled recovered duplicates when genre is trustworthy.
    if(!t.genre)score-=5;
 return score;
}
function planGeneratedSet({confirmBounded=false,candidateScore=legacyGenerationCandidateScore,observeCandidate=null}={}){
 if(library.length)requirePlanningPeak();
 buildProfiles();
 const {basic:eligible,excluded,pool}=generationPoolStages();
 const counts=generationTrackCounts(),requested=counts.effective;
 let capacity;
 try{capacity=generationCapacity(pool,requested);}catch(error){if(pool.length!==eligible.length)error.message+=' Recommendation exclusions narrow this pool. Review excluded tracks in My Music.';throw error;}
 if(!capacity.count&&eligible.length&&pool.length!==eligible.length)throw new ConstraintError('Recommendation exclusions removed every eligible track. Review excluded tracks in My Music or choose a Must-Play track.');
 const count=capacity.count,out=[],used=new Set(),names=new Set();let recent=[];
 const pins=resolvedPinSlots(count,pool);
 if(confirmBounded&&library.length&&counts.requested!==requested&&
    !confirm(generationCountMessage(counts)+' Generate with this target?')){
  throw new ConstraintError('Bounded generation cancelled.');
 }
 const recency=recordingRecency();
 for(let i=0;i<count;i++){
  const p=i/Math.max(1,count-1),b=requiredNeighborBpm(i,count,pins),e=desiredEnergy(p),prev=out[out.length-1];let winner=null,best=-Infinity;
  if(pins.slots.has(i)){winner=pins.slots.get(i).track;out.push(winner);used.add(winner.id);names.add(recordingKey(winner));recent=out.slice(-7);continue;}
  for(let t of pool){const family=recordingKey(t);
   if(used.has(t.id)||names.has(family)||pins.reservedIds.has(t.id)||pins.reservedNames.has(family)||!canSelectFreeCandidate(t))continue;
   const score=candidateScore(t,{i,p,b,e,prev,following:pins.slots.get(i+1)?.track,recent,recency,family,count});
   observeCandidate?.(i,t.id,score);
    if(score>best){winner=t;best=score;}
  }
  if(!winner)throw new ConstraintError('Not enough distinct eligible tracks to fill the unprotected slots. Previous set retained.');
  out.push(winner);used.add(winner.id);names.add(recordingKey(winner));recent=out.slice(-7);
 }
 if(optimizeSoftPositions||pins.softLocks.length)placeMovableSongs(out,pins);
 fitMustPlayNeighbors(out,pins,pool,recency);
 const missingArtists=includePreferredTracks(out,pool,capacity.requests,recency);
 smoothUnprotectedOrder(out,pins);
 const repeated=out.filter((track,index)=>!pins.slots.has(index)&&recency.has(recordingKey(track))).length;
 assertProtectedSet(out,capacity.requests,requested);assertRecordingSet(out);assertCreditRiskSet(out);
 const exclusionNote=exclusionFeedback(excluded,eligible,pool,[...pins.slots.values()].map(pin=>pin.track));
 return {tracks:out,pool:eligible,pins:pins.slots,diagnostics:[...mustPlayPlacementFeedback(out),...(recency.size?['Discovery: '+(count-pins.slots.size-repeated)+' selections outside recent history; '+repeated+' recent recordings reused; '+pins.slots.size+' protected.'+(repeated?' Repeats may help maintain musical fit, satisfy preferred-artist inclusion or fill a limited pool.':'')]:[]),...(missingArtists.length?['Could not include a distinct eligible track for '+missingArtists.join('; ')+'.']:[]),...(capacity.shortfall?['Short set: '+count+' of '+requested+' requested tracks; all protected songs retained.']:[]),...(capacity.outside.length?['Protected songs retained outside current pool filters: '+capacity.outside.join(', ')]:[]),...(exclusionNote?[exclusionNote]:[])]};
}

// Compatibility entrypoint for command callers; no rendering or playlist mutation.
function generate(){const result=planGeneratedSet();lastPool=result.pool;currentPinSlots=result.pins;return result.tracks;}
