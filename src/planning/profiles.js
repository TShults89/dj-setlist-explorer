const shapes={
 two:[[0,.26],[.16,.52],[.34,.95],[.52,.51],[.60,.53],[.79,1],[.90,.89],[1,.70]],
 build:[[0,.20],[.20,.37],[.45,.60],[.70,.78],[.92,1],[1,.96]],
 late:[[0,.26],[.25,.32],[.50,.45],[.70,.59],[.84,.79],[.96,1],[1,.91]],
 festival:[[0,.65],[.18,.82],[.32,.97],[.47,.62],[.59,.83],[.78,1],[.89,.86],[1,.92]],
 warmup:[[0,.19],[.25,.27],[.55,.37],[.82,.49],[1,.58]],
 steady:[[0,.46],[.15,.58],[.35,.61],[.52,.56],[.72,.64],[.87,.59],[1,.55]],
 waves:[[0,.33],[.18,.68],[.29,.50],[.43,.82],[.58,.55],[.78,.98],[.90,.74],[1,.69]],
 peak:[[0,.75],[.14,.91],[.30,1],[.46,.83],[.65,.97],[.78,.86],[.93,1],[1,.86]],
 journey:[[0,.25],[.18,.46],[.36,.70],[.48,.51],[.65,.83],[.77,.61],[.92,1],[1,.70]],
 after:[[0,.57],[.24,.62],[.44,.50],[.62,.59],[.78,.56],[1,.37]],
 closing:[[0,.88],[.18,1],[.40,.76],[.62,.55],[.85,.38],[1,.23]]
};
const profileDescriptions={two:'Two crescendos separated by a purposeful dip, then a controlled finish.',build:'Patient build toward a late strong section without an abrupt drop.',late:'Restrained opening; the biggest release arrives near the end.',festival:'High-impact sections, short recovery, then another strong finish.',warmup:'Opening slot: room to breathe, no premature peak-time intensity.',steady:'Groove-forward consistency with subtle movement, not a constant climb.',waves:'Three planned rises and releases rather than one continuous climb.',peak:'High-energy floor control with brief breathers to avoid fatigue.',journey:'Narrative rise, tension, contrast, and a memorable later climax.',after:'Hypnotic, spacious groove that eases out rather than forcing a peak.',closing:'Start strong, then intentionally resolve and wind down.'};

function interpolate(points,p){for(let i=1;i<points.length;i++)if(p<=points[i][0]){let [a,b]=points[i-1],[c,d]=points[i];let u=minMax((p-a)/(c-a),0,1);return b+(d-b)*u*u*(3-2*u)}return points[points.length-1][1]}
function desiredEnergy(p){return 2.8+(cfg.energy-2.8)*interpolate(shapes[cfg.profile],p)}
function desiredBpm(p,settings=cfg){let f=settings.profile==='late'?p**1.45:settings.profile==='festival'?Math.min(1,.3+p**.8*.7):p;let v=settings.start+(settings.peak-settings.start)*f;if(settings.profile==='two'&&p>.43&&p<.61)v-=1.4*Math.sin((p-.43)/.18*Math.PI);return minMax(v,110,150)}
function bpmOpeningGuidance(settings=cfg){
 const target=Number(desiredBpm(0,settings).toFixed(2));
 return 'Opening target: '+target+' BPM. '+(settings.profile==='festival'
  ?'Festival starts 30% into the configured BPM range.'
  :'The selected profile sets the tempo progression after the opening.');
}
