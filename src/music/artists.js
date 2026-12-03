function artistNorm(s){return String(s||'').normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu,'$1').toLowerCase().replace(/\s*\((oz|ita|uk|br|nl|es|us|au)\)\s*/gi,' ').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()}
const formatArtistInfluence=value=>Math.round(value)+'%';
function preferredCredits(track){
 const parts=new Set(trackArtistParts(track).map(creditText));
 return soundProfiles.filter(profile=>parts.has(profile.norm)).map(profile=>profile.norm);
}
const artistCount=new Map(), artistDisplay=new Map(), artistTracks=new Map(),unresolvedArtistTracks=new Map();
let artistNames=[];
function searchArtists(query,preferred,limit){
 const selected=new Set(preferred.map(creditText));
 const results=[[],[],[]];
 for(const artist of artistNames){
  if(selected.has(artist.id)||!artistNorm(artist.name).includes(query))continue;
  results[artistNorm(artist.name)===query?0:artistNorm(artist.name).startsWith(query)?1:2].push(artist);
 }
 return results.flat().slice(0,limit);
}
function rebuildArtistIndexes(){
 artistCount.clear();artistDisplay.clear();artistTracks.clear();unresolvedArtistTracks.clear();
 for(const t of library){const seen=new Set();for(const part of trackArtistParts(t)){const n=creditText(part);if(!n||seen.has(n))continue;seen.add(n);artistCount.set(n,(artistCount.get(n)||0)+1);if(!artistDisplay.has(n))artistDisplay.set(n,part);if(!artistTracks.has(n))artistTracks.set(n,[]);artistTracks.get(n).push(t);}}
 for(const track of library)for(const text of recordingCreditRoles(track).unresolved)for(const part of creditCandidates(text)){const key=creditText(part);if(!unresolvedArtistTracks.has(key))unresolvedArtistTracks.set(key,new Set());unresolvedArtistTracks.get(key).add(String(track.id));}
 artistNames=Array.from(artistDisplay.entries()).map(([id,name])=>({id,name,count:artistCount.get(id)})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
}
rebuildArtistIndexes();
const genreChoices={tech:'Tech House / Minimal',house:'House / Melodic',groovy:'Deep / Afro / Groovy House',bass:'Bass / UK Garage',dance:'Dance / Electro'};
const genreProxyFamilies={tech:['tech'],house:['house','melodic'],groovy:['deep','afro','funky'],bass:['bass','garage'],dance:['electronic','electro']};
// A small manually labeled, genre-level fallback where the user's preferred artist is absent from the XML.
const optionalFallback={'fictional producer 01':'tech','fictional producer 02':'tech','fictional producer 03':'tech','fictional producer 04':'tech','fictional producer 05':'tech','fictional producer 06':'tech'};
const soundProfiles=[],preferredDirectIds=new Set();
function artistCreditExplanation(name){
 const key=creditText(name);if(artistTracks.has(key))return 'Credited tracks found; current filters or usable metadata may limit selection.';
 if(unresolvedArtistTracks.has(key))return 'Unresolved artist credit: '+name+' appears inside an ambiguous group/collaboration string. Select the complete credited name, or clarify the source role/list in the XML; membership was not inferred.';
 const similar=artistNames.some(artist=>artistNorm(artist.name)===artistNorm(name));
 return similar?'Unresolved artist credit spelling: select the exact library credit; no alias was inferred.':'No matching artist credit in this collection.';
}
function makeSoundProfile(preferred,credited,manual=''){
 const norm=creditText(preferred),manualKey=artistNorm(preferred);
 const direct=credited.filter(t=>t.seconds>=90&&t.bpm>=108&&t.bpm<=150);
 const genres={},families={},labels={},bpms=[];
 for(const t of direct){const family=genreFamily(t);if(family!=='unknown'&&family!=='outside')families[family]=(families[family]||0)+1;const k=tagType(t);const weight=['tech','house','groovy','bass'].includes(k)?1:.5;genres[k]=(genres[k]||0)+weight;bpms.push(t.bpm);const l=String(t.label||'').toLowerCase().trim();if(l&&l!=='unknown'&&l!=='none')labels[l]=(labels[l]||0)+weight;}
 if(!direct.length&&manual){
  genres[manual]=1;
  for(const family of genreProxyFamilies[manual]||[])families[family]=1;
 }
 const count=Object.values(genres).reduce((a,b)=>a+b,0);
 for(const k of Object.keys(genres))genres[k]/=count||1;
 const famN=Object.values(families).reduce((a,b)=>a+b,0);
 for(const k of Object.keys(families))families[k]/=famN||1;
 const center=bpms.length?bpms.sort((a,b)=>a-b)[Math.floor(bpms.length/2)]:null;
 return {name:preferred,norm,manualKey,directCount:direct.length,genres,families,labels,center,manual:!direct.length?manual:null};
}
function buildProfiles(){
 soundProfiles.length=0;
 preferredDirectIds.clear();
 for(const preferred of cfg.preferredArtists){
  const manualKey=artistNorm(preferred),credited=artistTracks.get(creditText(preferred))||[];
  const manual=Object.hasOwn(cfg.manualStyles,manualKey)?cfg.manualStyles[manualKey]:(optionalFallback[manualKey]||'');
  for(const track of credited)preferredDirectIds.add(track.id);
  soundProfiles.push({...makeSoundProfile(preferred,credited,manual),creditStatus:artistCreditExplanation(preferred)});
 }
}
function artistSimilarity(t,profiles=soundProfiles,featureArtists=cfg.featureArtists){if(!profiles.length)return {score:0,label:'',direct:false};let best=0,bestLabel='',bestDirect=false;
 const cat=tagType(t),lab=String(t.label||'').toLowerCase().trim(),parts=trackArtistParts(t).map(creditText);
 for(const p of profiles){if(!Object.keys(p.genres).length)continue;let direct=parts.includes(p.norm);
 const own=p.genres[cat]||0;
 const adjacent=(cat==='tech'?(p.genres.house||0)*.24+(p.genres.bass||0)*.18:(cat==='house'?(p.genres.tech||0)*.26+(p.genres.groovy||0)*.3:(cat==='groovy'?(p.genres.house||0)*.26:cat==='bass'?(p.genres.tech||0)*.2:0)));
 const genre=Math.min(1,own+adjacent);
 const tempo=p.center?Math.exp(-Math.pow((t.bpm-p.center)/6.5,2)/2):0.48;
 const sharedLabel=p.labels[lab]&&lab?Math.min(1,p.labels[lab]/2):0;
 const score=genre*.63+tempo*.18+sharedLabel*.19+(direct&&featureArtists?.24:0);
 if(score>best){best=score;bestDirect=direct;bestLabel=direct?'Preferred artist':sharedLabel>0?'Related label':genre>.45?'Related genre + tempo':'Related tempo / style';}
 }
 return {score:Math.min(1.18,best),label:bestLabel,direct:bestDirect};
}
const ARTIST_EVIDENCE_LABELS=Object.freeze({
 strong:'Strong metadata relation',plausible:'Plausible metadata relation',weak:'Weak metadata relation'
});
function artistFitEvidence(track,profiles=soundProfiles,featureArtists=cfg.featureArtists){
 const usable=profiles.filter(profile=>Object.keys(profile.genres).length);
 const missing=[];
 if(!profiles.length)missing.push('select artist guidance');
 else if(!usable.length)missing.push('no usable artist reference metadata');
 if(trackTempo(track)===null)missing.push('missing tempo');
 if(!String(track.artist||'').trim())missing.push('missing artist credit');
 if(tagType(track)==='unknown')missing.push('no usable genre');
 if(missing.length)return {value:null,source:'unknown',wording:'Artist fit unknown · '+missing.join(', '),qualified:true};

 // Display bands for the existing heuristic. The lower cut is the existing
 // preference baseline; the upper cut exceeds the maximum genre term alone.
 const fit=artistSimilarity(track,usable,featureArtists);
 const value=fit.score>=.65?'strong':fit.score>=.35?'plausible':'weak';
 const manualOnly=usable.every(profile=>profile.manual);
 const source=manualOnly?'manual genre guidance':'metadata comparison';
 const direct=usable.some(profile=>trackArtistParts(track).map(creditText).includes(profile.norm));
 const basis=manualOnly?'manual genre guidance':'genre, tempo, label and credit where available';
 return {value,source,wording:ARTIST_EVIDENCE_LABELS[value]+' · '+basis+(direct?' · Preferred artist credit':''),qualified:true};
}
function preferenceImpact(t){if(!soundProfiles.length||cfg.influence===0)return 0;const fit=artistSimilarity(t);let impact=(fit.score-.35)*31;
 if(fit.direct&&cfg.featureArtists)impact+=9;
 return impact*cfg.influence/100;
}
