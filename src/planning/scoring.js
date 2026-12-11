function profileSlopePenalty(t,prev,p,n){
 if(!prev)return 0;
 const now=energyGuess(t),was=energyGuess(prev),target=desiredEnergy(p)-desiredEnergy(Math.max(0,p-1/Math.max(1,n-1))),change=now-was;
 let penalty=Math.max(0,Math.abs(change)-1.25)*9;
 if(target>.12&&change<-.5)penalty+=Math.min(18,Math.abs(change)*10);
 if(target<-.12&&change>.5)penalty+=Math.min(18,Math.abs(change)*10);
 return penalty;
}
function transitionPenalty(a,b){if(!a||!b)return 0;
 const bd=Math.abs(a.bpm-b.bpm);let cost=Math.max(0,bd-1.5)*9+Math.max(0,Math.abs(energyGuess(a)-energyGuess(b))-1.6)*11;
 if(camel(a.key)&&camel(b.key)&&!match(a.key,b.key))cost+=5;
 const ca=tagType(a),cb=tagType(b);if(ca!==cb&&['groovy','bass','dance','other'].includes(ca)&&['groovy','bass','dance','other'].includes(cb))cost+=4;
 return cost;
}
function smoothUnprotectedOrder(out,pins){
 const locked=new Set(pins.slots.keys());const n=out.length;if(n<3)return;
 function slotCost(i,t){const p=i/Math.max(1,n-1);return Math.abs(energyGuess(t)-desiredEnergy(p))*11+Math.abs(t.bpm-desiredBpm(p))*4.3;}
 // Local exchanges retain track membership and do not override fixed/kept placements.
 for(let round=0;round<3;round++){
  let changes=0;
  for(let i=0;i<n-1;i++){
   if(locked.has(i))continue;
   for(let j=i+1;j<=Math.min(n-1,i+3);j++){
    if(locked.has(j))continue;
    const a=out[i],b=out[j];
    const lo=Math.max(0,i-1),hi=Math.min(n-1,j+1);
    const old=slotCost(i,a)+slotCost(j,b);
    const neu=slotCost(i,b)+slotCost(j,a);
    const transition=(swap)=>{let sum=0;for(let k=lo;k<hi;k++){
     const x=swap?(k===i?b:k===j?a:out[k]):out[k];const y=swap?(k+1===i?b:k+1===j?a:out[k+1]):out[k+1];sum+=transitionPenalty(x,y);
    }return sum;};
    if(neu+transition(true)+.35<old+transition(false)){
      out[i]=b;out[j]=a;changes++;break;
    }
   }
  }
  if(!changes)break;
 }
}

function quality(t){let ty=tagType(t),family=genreFamily(t);let score=ty==='tech'?10:ty==='house'?8:ty==='groovy'?7:ty==='bass'?5:ty==='dance'?0:ty==='unknown'?-6:-22;
 // The legacy base scores biased every genre toward House; don't let that defeat
 // a DJ-led collection with a different genuine electronic focus.
 if(cfg.style==='explore'||cfg.style==='auto'&&soundProfiles.some(p=>p.families&&Object.keys(p.families).length))score=family==='unknown'?-6:family==='outside'?-40:4;
 if(cfg.style==='house')score+=(ty==='groovy'||ty==='house'?10:ty==='tech'?-1:-6);
 if(cfg.style==='tech')score+=(ty==='tech'?10:ty==='bass'?5:ty==='groovy'?-7:-2);
 if(cfg.style==='blend'||cfg.style==='auto'&&!soundProfiles.length)score+=(ty==='tech'?6:ty==='house'||ty==='groovy'?4:0);
 if(cfg.style==='auto'&&soundProfiles.length)score+=artistGenreAffinity(t);
 if(cfg.style==='explore')score+=genreFamily(t)==='unknown'?-4:5;
 if(t.bitrate>0&&t.bitrate<192)score-=3;
 return score;}
function normalize(t){
 const text=value=>String(value??'').normalize('NFC').toLowerCase().replace(/\s+/gu,' ').trim();
 return JSON.stringify([text(t.title),text(t.artist),Number(t.seconds)||0]);
}
function hash(s,i,v){
 const id=String(s);
 let n=Number(id);
 // Preserve the historical seed for ordinary integer IDs. Other exact IDs
 // must not be coerced to an integer or rounded to a neighboring TrackID.
 if(!Number.isSafeInteger(n)||String(n)!==id){
  n=2166136261;for(const c of id){n^=c.codePointAt(0);n=Math.imul(n,16777619)>>>0;}
 }else n=n||151;
 return ((Math.sin(n*.0000198+i*7.11+v*21.047)*43758.5453)%1+1)%1;
}
function filterPool(){let allowed=library.filter(t=>t.bpm>=Math.max(100,cfg.start-13)&&t.bpm<=Math.min(154,cfg.peak+13)&&t.seconds>=(!cfg.allowSamples?100:1)&&t.bpm>0&&(cfg.allowStreams||!t.stream)&&(cfg.allowSamples||!t.sample));
 allowed=allowed.filter(t=>genreFamily(t)!=='outside');
 if(cfg.style==='blend')allowed=allowed.filter(t=>['tech','house','deep','afro','melodic','funky','bass','unknown'].includes(genreFamily(t)));
 // DJ-led can explore all relevant styles, but strongly prefers those represented
 // by the selected DJs. Explore mode deliberately relaxes that preference.
 return allowed;}

// Artist references are inferred only from XML metadata. Not a waveform/audio similarity model.
