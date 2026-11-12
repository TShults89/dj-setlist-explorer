// Read saved controls as data only. Never evaluate uploaded JavaScript.
function validateSavedControls(c){
 if(!c||typeof c!=='object'||Array.isArray(c))throw Error('Invalid saved controls.');
 const out=cloneSessionValue(c);
 for(const [key,min,max] of [['duration',1,720],['energy',1,10],['start',1,400],['peak',1,400],['interval',0.1,120],['variation',0,1e9]]){
  if(Object.hasOwn(out,key)&&(typeof out[key]!=='number'||!Number.isFinite(out[key])||out[key]<min||out[key]>max))throw Error('Invalid saved '+key);
 }
 if(Object.hasOwn(out,'profile')&&!Object.hasOwn(shapes,out.profile))throw Error('Unknown energy profile.');
 if(Object.hasOwn(out,'style')&&!['auto','blend','tech','house','groovy','bass','dance','explore'].includes(out.style))throw Error('Unknown genre style.');
 if(Object.hasOwn(out,'discovery')&&!['balanced','fresh','deep'].includes(out.discovery))throw Error('Unknown discovery mode.');
 for(const k of ['allGenres','allowStreams','allowSamples'])if(Object.hasOwn(out,k)&&typeof out[k]!=='boolean')throw Error('Invalid saved flag.');
 const ids=(arr,max=100000)=>{
  if(!Array.isArray(arr)||arr.length>max||arr.some(x=>typeof x!=='string'||!x||x.length>128))throw Error('Invalid saved track references.');
 };
 for(const k of ['manualOrder','savedPlaylist','refreshAvoid'])if(out[k]!=null){ids(out[k]);if(new Set(out[k]).size!==out[k].length)throw Error('Duplicate saved track references.');}
 if(out.refreshHistory!=null){if(!Array.isArray(out.refreshHistory)||out.refreshHistory.length>8)throw Error('Invalid history.');out.refreshHistory.forEach(a=>ids(a));}
 for(const k of ['locks','pins'])if(out[k]!=null){
  if(!Array.isArray(out[k])||out[k].length>120)throw Error('Invalid saved constraints.');
  const seen=new Set();for(const v of out[k]){
   if(!v||typeof v.id!=='string'||seen.has(v.id)||!Number.isFinite(v.position)||v.position<0||v.position>1)throw Error('Invalid saved constraint.');seen.add(v.id);
   if(v.slot!=null&&(!Number.isInteger(v.slot)||v.slot<0||v.slot>119))throw Error('Invalid saved fixed slot.');
   if(k==='locks'&&(!['keep','position'].includes(v.mode)||(v.slot!=null&&(!Number.isInteger(v.slot)||v.slot<0||v.slot>119))))throw Error('Invalid saved lock.');
  }
 }
 if(Object.hasOwn(out,'setName'))validateSetName(out.setName);
 if(Object.hasOwn(out,'buildDraft'))validateBuildDraft(out.buildDraft);
 if(out.mustPlayDraft!=null)validateMustPlay(out.mustPlayDraft);
 if(out.mustPlay!=null)validateMustPlay(out.mustPlay);
 if(Object.hasOwn(out,'mustPlay')&&out.mustPlay===null)throw Error('Invalid Must-Play selections.');
 if(out.energyRatings!=null){if(typeof out.energyRatings!=='object'||Array.isArray(out.energyRatings))throw Error('Invalid ratings.');for(const [id,n] of Object.entries(out.energyRatings))if(['__proto__','constructor','prototype'].includes(id)||!Number.isInteger(n)||n<1||n>10)throw Error('Invalid energy rating.');}
 return out;
}
function validateSavedPrefs(p){
 if(p==null)return;
 if(typeof p!=='object'||Array.isArray(p)||!Array.isArray(p.artists)||p.artists.length>12||p.artists.some(v=>typeof v!=='string'||v.length>4096)||!Number.isFinite(p.influence)||p.influence<0||p.influence>100||typeof p.feature!=='boolean')throw Error('Invalid saved artist preferences.');
 if(p.manualStyles!=null&&(typeof p.manualStyles!=='object'||Array.isArray(p.manualStyles)||Object.entries(p.manualStyles).some(([k,v])=>['__proto__','constructor','prototype'].includes(k)||!['tech','house','groovy','bass','dance',''].includes(v))))throw Error('Invalid saved genre preferences.');
}
