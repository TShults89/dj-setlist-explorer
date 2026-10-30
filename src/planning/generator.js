function planGeneratedSet(){buildProfiles();const pool=filterPool();const requested=minMax(Math.round(cfg.duration/cfg.interval),7,70);const capacity=generationCapacity(pool,requested),count=capacity.count;const out=[];const used=new Set(),names=new Set();let recent=[];
 const pins=resolvedPinSlots(count,pool);
 const avoidance=new Set((cfg.refreshAvoid||[]).map(String));
 const avoidanceNames=new Set(library.filter(t=>avoidance.has(String(t.id))).map(normalize));
  // Recent sets stay out of the candidate pool, not just the immediately prior set.
  // History is intentionally bounded and contains IDs only, never audio files.
  const historyDepth=cfg.discovery==='deep'?7:cfg.discovery==='balanced'?2:4;
  const recentSets=(Array.isArray(cfg.refreshHistory)?cfg.refreshHistory:[]).slice(0,historyDepth);
  const recentIds=new Set(recentSets.flat().map(String));
  for(const id of avoidance)recentIds.add(id);
  const recentlyUsedNames=new Set(library.filter(t=>recentIds.has(String(t.id))).map(normalize));
  const eligibleFresh=pool.filter(t=>!recentIds.has(String(t.id))&&!recentlyUsedNames.has(normalize(t))).length;
  // If the library is tiny or heavily filtered, allow repeats rather than output an incomplete set.
  let enforceRotation=new Set(pool.filter(t=>(cfg.featureArtists||!preferredDirectIds.has(t.id))&&!recentIds.has(String(t.id))&&!pins.reservedNames.has(normalize(t))).map(normalize)).size>=count+12;
 for(let i=0;i<count;i++){
  const p=i/Math.max(1,count-1),b=desiredBpm(p),e=desiredEnergy(p),prev=out[out.length-1];let winner=null,best=-1e10;
  if(pins.slots.has(i)){winner=pins.slots.get(i).track;out.push(winner);used.add(winner.id);names.add(normalize(winner));recent=out.slice(-7);continue;}
  for(let t of pool){if(used.has(t.id)||names.has(normalize(t))||pins.reservedIds.has(t.id)||pins.reservedNames.has(normalize(t))||(!cfg.featureArtists&&preferredDirectIds.has(t.id)))continue;
     if(enforceRotation&&(recentIds.has(String(t.id))||recentlyUsedNames.has(normalize(t))))continue;
    let score=quality(t)*.85-Math.abs(t.bpm-b)*4.8-Math.abs(energyGuess(t)-e)*14.5+preferenceImpact(t)*.8;
    let ty=tagType(t);if(cfg.style==='blend'){score+=p<.2?(ty==='groovy'||ty==='house'?5:ty==='bass'?-5:0):p>.38&&ty==='tech'?6:0;}
    if(prev){let delta=Math.abs(t.bpm-prev.bpm);score-=Math.max(0,delta-1.2)*8.5;if(match(prev.key,t.key))score+=9;else if(camel(prev.key)&&camel(t.key))score-=5;else score-=1;score-=profileSlopePenalty(t,prev,p,count);}
     // A fixed/kept track about to enter the mix also influences the preceding selection.
     const following=pins.slots.get(i+1)?.track;if(following){score+=match(t.key,following.key)?9:(camel(t.key)&&camel(following.key)?-5:0);score-=transitionPenalty(t,following)*1.25;}
    const a=(t.artist||'').split(/[,/&]/)[0].toLowerCase().trim();if(a.length>4&&recent.some(x=>x.artist.toLowerCase().includes(a)))score-=13;
    const minMix=Math.max(1.25,cfg.interval-1.35);if(t.seconds/60<minMix)score-=24;
     // Variation now influences comparable tracks meaningfully. BPM, key, and genre still dominate.
     const jitter=cfg.discovery==='deep'?21:cfg.discovery==='balanced'?8:14;
    score+=Math.min(5,t.plays*.33)+hash(t.id,i,cfg.variation)*jitter;
     // Favor candidates not used during recent sessions, even when hard exclusion is relaxed.
     if(!enforceRotation){
       const appearances=recentSets.reduce((s,set)=>s+(set.some(id=>String(id)===String(t.id))?1:0),0);
       if(appearances)score-=Math.min(100,appearances*(cfg.discovery==='deep'?45:32));
     }
    // On a full refresh, make the previous running order much less likely to repeat.
    // This is a soft penalty so narrow libraries can still generate complete sets.
    if(avoidance.has(String(t.id))||avoidanceNames.has(normalize(t)))score-=90;
    // Avoid defaulting the set to unlabeled recovered duplicates when genre is trustworthy.
    if(!t.genre)score-=5;
    if(score>best){winner=t;best=score;}
  }
  if(!winner&&enforceRotation){enforceRotation=false;i--;continue;}
  if(!winner)throw new ConstraintError('Not enough distinct eligible tracks to fill the unprotected slots. Previous set retained.');
  out.push(winner);used.add(winner.id);names.add(normalize(winner));recent=out.slice(-7);
 }
 if(optimizeSoftPositions)placeMovableSongs(out,pins);
 smoothUnprotectedOrder(out,pins);
 assertProtectedSet(out,capacity.requests,requested);
 return {tracks:out,pool,pins:pins.slots,diagnostics:[...(capacity.shortfall?['Short set: '+count+' of '+requested+' requested tracks; all protected songs retained.']:[]),...(capacity.outside.length?['Protected songs retained outside current pool filters: '+capacity.outside.join(', ')]:[])]};
}

// Compatibility entrypoint for command callers; no rendering or playlist mutation.
function generate(){const result=planGeneratedSet();lastPool=result.pool;currentPinSlots=result.pins;return result.tracks;}
