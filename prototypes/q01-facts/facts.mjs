export const FACTS_VERSION = 1;
const measuredTempo = track => Number.isFinite(track?.bpm) && track.bpm > 0 ? track.bpm : null;
function readonly(value) {
 if(value && typeof value==='object') {
  Object.values(value).forEach(readonly);
  Object.freeze(value);
 }
 return value;
}
const detached = value => readonly(JSON.parse(JSON.stringify(value)));

export function createFacts(policy) {
 function trackFact(track) {
  const bpm=measuredTempo(track), rating=policy.rating(track);
  return detached({
   version:FACTS_VERSION,
   identity:{collectionId:track.collectionId??null,trackId:String(track.id),binding:track.collectionId?'collection-track':'legacy-unbound'},
   recording:{family:policy.family(track),version:policy.recordingVersion(track),raw:track.versionEvidence??null,credits:policy.credits(track)},
   tempo:{bpm,source:bpm===null?'unknown':'xml'},
   energy:rating!==null?{value:rating,source:'personal-rating'}:bpm===null?{value:null,source:'unknown'}:{value:policy.energyGuess(track),source:'metadata-estimate'},
   key:policy.camel(track.key)||null,
   genre:{raw:track.genre??'',classification:policy.classification(track),legacy:{tag:policy.tag(track),family:policy.legacyFamily(track)}}
  });
 }
 function edge(previous,next){
  if(!previous||!next)return readonly({harmonic:'not-applicable',tempoDelta:null,provenance:'no-pair'});
  const a=measuredTempo(previous),b=measuredTempo(next);
  const known=Boolean(policy.camel(previous.key)&&policy.camel(next.key));
  return readonly({harmonic:known?(policy.match(previous.key,next.key)?'compatible':'incompatible'):'unknown',
   tempoDelta:a===null||b===null?null:b-a,provenance:a===null||b===null?'incomplete-xml':'xml-pair'});
 }
 function coverage(edges){
  const known=edges.filter(item=>['compatible','incompatible'].includes(item.harmonic));
  return readonly({compatible:known.filter(item=>item.harmonic==='compatible').length,denominator:known.length,
   unknown:edges.filter(item=>item.harmonic==='unknown').length});
 }
 function rows(){
  const order=policy.order();
  return order.map((track,index)=>{
   const position=index/Math.max(1,order.length-1);
   return {track:trackFact(track),transition:edge(order[index-1],track),target:policy.targets(position),position};
  });
 }
 function operationCandidate(track,slot,mode){
  const order=policy.order(),nextIndex=mode==='add'?slot:slot+1;
  if(!Number.isInteger(slot)||slot<0||slot>(mode==='add'?order.length:order.length-1))throw RangeError('Slot outside the current order.');
  const adjacent=[edge(order[slot-1],track),edge(track,order[nextIndex])];
  const position=slot/Math.max(1,mode==='add'?order.length:order.length-1);
  return detached({version:FACTS_VERSION,track:trackFact(track),adjacent,coverage:coverage(adjacent),target:policy.targets(position),
   legacy:mode==='add'?policy.add(track,slot):policy.swap(track,slot)});
 }
 function globalFacts(){
  return {timing:policy.timing(),capacity:policy.capacity(),currentConstraints:policy.constraints()};
 }
 return Object.freeze({
  track:trackFact,edge,coverage,
  generation:()=>detached({version:FACTS_VERSION,...globalFacts(),projection:policy.generationProjection(),currentOrder:rows()}),
  add:(track,slot)=>operationCandidate(track,slot,'add'),
  swap:(track,slot)=>operationCandidate(track,slot,'swap'),
  insights:()=>{
   const current=rows();
   return detached({version:FACTS_VERSION,...globalFacts(),rows:current,keys:coverage(current.map(row=>row.transition)),diagnostics:policy.diagnostics()});
  }
 });
}
