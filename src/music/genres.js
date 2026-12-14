// C12 decision contract. The projection functions below remain the C10
// scoring inputs. Eligibility uses only the classification and direction.
const GENRE_CLASSIFICATION_VERSION=1;
const GENRE_ALIASES=new Map(Object.entries({
 tech:['tech house','minimal / deep tech','deep tech','minimal house'],
 house:['house','soulful house'],
 bass:['bass house'],
 garage:['uk garage','ukg','bassline','bass & garage','uk bass','breakbeat','breaks'],
 afro:['afro house','afrobeats'],
 deep:['deep house','organic house','downtempo'],
 melodic:['melodic house','melodic house & techno','melodic techno','progressive house'],
 funky:['funky house','jackin house','jackin','nu disco','disco','club house'],
 dubstep:['dubstep','grime'],
 dnb:['drum & bass','drum and bass','drum n bass','dnb','d&b','liquid drum & bass','liquid dnb'],
 trance:['trance','progressive trance','uplifting trance','psytrance','psy trance','hard trance'],
 trap:['trap','future bass','wave'],
 mainstage:['mainstage','big room','hard dance','hard techno','hardcore','neo rave','hard bounce'],
 techno:['techno','peak time techno','minimal techno','industrial techno','indie dance'],
 electro:['electro house','electro','bass / club'],
 electronic:['dance','edm','electronic','electronica','club','mash-up','mashup','lo-fi'],
 outside:['country','country pop','classic country','americana','bluegrass','folk','blues','rock','classic rock',
  'alternative','alternative rock','indie rock','punk','punk rock','metal','heavy metal','hip hop','hip-hop',
  'rap','reggae','ska','jazz','smooth jazz','pop','pop rock','classical','opera','r&b','rnb','soul','gospel',
  'soundtrack','pixar','loop samples','sample','spoken word','comedy','latin pop']
}).flatMap(([family,labels])=>labels.map(label=>[label,family])));
const HOUSE_DIRECTION_FAMILIES=new Set(['tech','house','deep','afro','melodic','funky','bass']);
function genreLabel(raw){return String(raw??'').normalize('NFC').trim().toLowerCase().replace(/\s+/gu,' ');}
function genreClassification(track){
 const label=genreLabel(track.genre), matched=GENRE_ALIASES.get(label);
 const result=(state,family=null,basis='genre')=>({version:GENRE_CLASSIFICATION_VERSION,state,family,basis});
 if(matched&&!track.versionEvidence?.mix){
  return matched==='outside'?result('outside'):result('electronic',matched);
 }
 const pieces=matched?[matched]:label.split(/\s*[/;,|+]\s*|\s+&\s+/u).map(part=>GENRE_ALIASES.get(part));
 const families=[...new Set(pieces.filter(Boolean))];
 const allOutside=families.length===1&&families[0]==='outside'&&pieces.every(Boolean);
 const electronic=families.filter(family=>family!=='outside');
 const remixLabel=genreLabel(track.versionEvidence?.mix).match(/^(.+) mix$/u)?.[1];
 const remixFamily=remixLabel&&GENRE_ALIASES.get(remixLabel);
 if(remixFamily&&remixFamily!=='outside'&&track.versionEvidence?.source==='rekordbox-xml'&&genreLabel(track.versionEvidence.remixer)){
  const status=recordingVersion(track).status;
  if(status==='conflict')return result('ambiguous',null,'conflicting-version');
  if(status==='credited'){
   if(electronic.some(family=>family!==remixFamily))return result('ambiguous',null,'conflicting-genre-and-version');
   return result('electronic',remixFamily,'credited-mix');
  }
 }
 if(allOutside)return result('outside');
 if(electronic.length===1&&families.length===1&&pieces.every(Boolean))return result('electronic',electronic[0]);
 if(families.length)return result('ambiguous',null,'mixed-label');
 return result('unknown',null,label?'unclassified':'missing');
}
function automaticGenreAllowed(track,direction=cfg.style){
 const classification=genreClassification(track);
 if(classification.state==='outside'||classification.state==='ambiguous')return false;
 const family=classification.family??genreFamily(track);
 return family!=='outside'&&(direction!=='blend'||family==='unknown'||HOUSE_DIRECTION_FAMILIES.has(family));
}
function suggestedSwapGenreAllowed(track){
 return cfg.allGenres||automaticGenreAllowed(track,'blend');
}

// Historical coarse scoring projection. Classification changes never change its output.
function tagType(t){const g=t.genre.toLowerCase();if(/tech house|minimal \/ deep tech|deep tech/.test(g))return 'tech';if(/bass house|uk garage|bassline/.test(g))return 'bass';if(/afro house|deep house|funky house|jackin house|nu disco|disco|organic house|soulful house/.test(g))return 'groovy';if(g==='house'||/progressive house|melodic house|indie dance/.test(g))return 'house';if(/electro house|dance \/ pop|dance|electronic|electronica/.test(g))return 'dance';if(!g)return 'unknown';if(/dubstep|drum & bass|trap|techno|trance|hardcore|blues|rock|pop|metal|hip hop/.test(g))return 'other';return 'unknown'}
// Historical fine-family projection for scoring, profiles and manual command compatibility.
function genreFamily(t){
 const g=String(t.genre||'').trim().toLowerCase();if(!g)return 'unknown';
 if(/tech house|minimal \/ deep tech|deep tech|minimal house/.test(g))return 'tech';
 if(/bass house/.test(g))return 'bass';
 if(/uk garage|bassline|bass & garage|uk bass|breakbeat|breaks/.test(g))return 'garage';
 if(/afro house|afrobeats/.test(g))return 'afro';
 if(/deep house|organic house|downtempo/.test(g))return 'deep';
 if(/melodic house|melodic techno|progressive house/.test(g))return 'melodic';
 if(/funky house|jackin|nu disco|disco|club house/.test(g))return 'funky';
 if(/dubstep|grime/.test(g))return 'dubstep';
 if(/drum & bass|drum and bass/.test(g))return 'dnb';
 if(/trance/.test(g))return 'trance';
 if(/trap|future bass|wave/.test(g))return 'trap';
 if(/mainstage|big room|hard dance|hard techno|hardcore|neo rave|hard bounce/.test(g))return 'mainstage';
 if(/techno|indie dance/.test(g))return 'techno';
 if(/electro house|electro|bass \/ club/.test(g))return 'electro';
 if(/house/.test(g))return 'house';
 if(/dance|edm|electronic|electronica|club|mash.up|lo.fi/.test(g))return 'electronic';
 if(/blues|rock|hip.hop|rap|reggae|pixar|alternative|alpha.theta|sample|www\.|jazz/.test(g))return 'outside';
 return 'unknown';
}
const adjacentFamilies={tech:['house','bass','garage','deep'],house:['deep','melodic','funky','tech'],bass:['tech','garage','electro'],garage:['bass','tech'],afro:['deep','house'],deep:['house','afro','melodic'],melodic:['deep','house','techno'],funky:['house','deep'],dubstep:['trap','electro'],dnb:['garage'],trance:['melodic','techno','mainstage'],trap:['dubstep','bass'],mainstage:['electro','trance','techno'],techno:['melodic','mainstage','tech'],electro:['bass','mainstage','house'],electronic:['house','electro']};
function artistGenreAffinity(t){
 if(!soundProfiles.length)return 0;
 const family=genreFamily(t);if(family==='outside'||family==='unknown')return 0;
 const real=soundProfiles.filter(p=>p.families&&Object.keys(p.families).length);
 if(!real.length)return 0;
 let avg=0;for(const p of real){let fit=p.families[family]||0;
  for(const other of adjacentFamilies[family]||[])fit+=.22*(p.families[other]||0);
  if(family==='electronic')fit+=.12*(1-(p.families.outside||0));
  avg+=Math.min(1,fit);
 }
 avg/=real.length;
 // Strong artist/style guidance, but not a hard rule. Rare songs can still fit.
 return 33*avg-8;
}
function activeGenreHint(){
 if(cfg.style==='blend')return 'House / Tech House focus. Neighboring house styles are included; unrelated genres are excluded from automatic generation.';
 if(cfg.style==='explore')return 'Explore electronic genres in the imported library, still constrained by your BPM range, energy curve and transition quality. Rock, blues and other non-electronic labels are excluded.';
 if(!soundProfiles.length)return 'DJ-led is ready. Add preferred DJs below to learn the sound from their tracks. Until then, it defaults to a House / Tech House emphasis.';
 const counts={};for(const p of soundProfiles){for(const [k,v] of Object.entries(p.families||{}))counts[k]=(counts[k]||0)+v;}
 const top=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,3).filter(([,v])=>v>0).map(([k])=>k==='tech'?'Tech House':k==='deep'?'Deep House':k==='bass'?'Bass House':k==='melodic'?'Melodic':k==='afro'?'Afro House':k==='mainstage'?'Mainstage':k==='electronic'?'Dance/Electronic':k.toUpperCase());
 return top.length?`Following ${soundProfiles.length} DJ reference${soundProfiles.length===1?'':'s'} · leading styles: ${top.join(' · ')}. Matches are based on genre, label, artist and BPM metadata—not audio analysis.`:'These DJs have too little usable genre metadata. House / Tech House is the fallback until you assign styles or select more artists.';
}
function renderProfilePreviews(){
 document.querySelectorAll('#profiles label').forEach(label=>{
  const input=label.querySelector('input');if(!input||!shapes[input.value])return;
  if(label.querySelector('.mini-energy'))return;
  const text=document.createElement('span');text.className='profile-name';
  for(const node of [...label.childNodes])if(node.nodeType===3)text.appendChild(node);
  label.appendChild(text);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','mini-energy');svg.setAttribute('viewBox','0 0 75 34');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','M'+Array.from({length:31},(_,i)=>{let x=i/30;return (4+x*67).toFixed(1)+','+(30-interpolate(shapes[input.value],x)*25).toFixed(1)}).join(' L'));
  path.setAttribute('stroke-width','2');path.setAttribute('fill','none');path.setAttribute('stroke-linecap','round');svg.appendChild(path);label.appendChild(svg);
 });
}
function normalizeGenreStyle(){
 if(!['auto','blend','explore'].includes(cfg.style))cfg.style='blend';
 cfg.allGenres=true;
 cfg.allowStreams=Boolean(cfg.allowStreams);
}
