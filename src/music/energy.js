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
function energyIsRated(t){return Object.hasOwn(cfg.energyRatings||{},String(t.id))}
function setTrackEnergy(id,value){
 cfg.energyRatings=cfg.energyRatings||{};
 if(value==='auto')delete cfg.energyRatings[String(id)];
 else cfg.energyRatings[String(id)]=minMax(Number(value)||5,1,10);
 try{localStorage.setItem('dj_energy_ratings_v1',JSON.stringify(cfg.energyRatings));}catch{}
 clearAutoSnapshot();render();
 document.getElementById('notify').textContent='Track energy updated. The running order will use the rating on your next refresh; save the HTML to preserve it.';
}
