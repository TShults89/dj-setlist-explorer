const MUSICAL_EVIDENCE_VERSION='C11 metadata evidence v1';
// Keep the established planning weights. User-facing evidence requires usable inputs.
function energyGuess(t){
 const rated=cfg.energyRatings&&Number(cfg.energyRatings[String(t.id)]);
 if(Number.isFinite(rated)&&rated>=1&&rated<=10)return rated;
 let k=tagType(t);let base=k==='groovy'?5:k==='house'?5.8:k==='tech'?6.8:k==='bass'?7.5:k==='dance'?6.4:k==='other'?6.6:6.1;
 const title=(t.title||'').toLowerCase();if(/intro|interlude|ambient/.test(title))base-=1.1;
 // A genre tag is a weak proxy. Tempo has only a very small influence on intensity.
 return minMax(base+(t.bpm-126)*.045,1,10);
}
function sectionLabel(i,n){
 const p=i/Math.max(1,n-1),delta=desiredEnergy(Math.min(1,p+.06))-desiredEnergy(Math.max(0,p-.06));
 if(cfg.profile==='warmup')return 'Warm-up / opening';
 if(cfg.profile==='closing'&&p>.55)return 'Cooldown / resolve';
 if(cfg.profile==='after')return p>.8?'After-hours / wind-down':'After-hours / groove';
 if(cfg.profile==='steady')return 'Steady groove';
 if(delta>.28)return 'Build / lift';
 if(delta<-.28)return 'Release / breather';
 return desiredEnergy(p)>cfg.energy-.6?'Peak / sustain':'Groove / hold';
}
function energyIsRated(t){
 const rating=cfg.energyRatings?.[String(t.id)];
 return Number.isInteger(rating)&&rating>=1&&rating<=10;
}
function energyEvidence(track){
 if(energyIsRated(track)){
  const value=energyGuess(track);
  return {value,source:'personal rating',wording:'Your rating · '+value+'/10',qualified:false};
 }
 if(trackTempo(track)===null||tagType(track)==='unknown'){
  const missing=[trackTempo(track)===null?'tempo':null,tagType(track)==='unknown'?'usable genre':null].filter(Boolean);
  return {value:null,source:'unknown',wording:'Energy unknown · missing '+missing.join(' and '),qualified:true};
 }
 const value=energyGuess(track);
 return {value,source:'metadata estimate',wording:'About '+value.toFixed(1)+'/10 · genre, title and BPM metadata',qualified:true};
}
function setTrackEnergy(id,value){
 let changed=false;
 const committed=runEditorCommand(()=>{
  if(!library.some(track=>String(track.id)===String(id)))throw new ConstraintError('This track is no longer in the active library.');
  const rating=value==='auto'?undefined:Number(value);
  if(rating!==undefined&&(!Number.isInteger(rating)||rating<1||rating>10))throw new ConstraintError('Choose an energy rating from 1 to 10.');
  cfg.energyRatings=cfg.energyRatings||{};
  if(cfg.energyRatings[String(id)]===rating)return;
  pushManualUndo();
  if(rating===undefined)delete cfg.energyRatings[String(id)];
  else cfg.energyRatings[String(id)]=rating;
  if(!Array.isArray(cfg.manualOrder))adoptAutoSnapshot(playlist.map(track=>String(track.id)));
  updateAndRender();
  document.getElementById('notify').textContent='Track energy updated. Save the HTML to preserve it.';
  changed=true;
 });
 if(committed&&changed){
  try{writeTrackStorage('dj_energy_ratings_v1',JSON.stringify(cfg.energyRatings));}
  catch{document.getElementById('notify').textContent='Track energy updated for this session. The browser rating copy could not be saved. Save HTML to retain the rating.';}
 }
 return committed;
}
