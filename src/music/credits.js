// Source-credit syntax, not audio identity or an artist/alias registry. Bare
// punctuation is retained as a whole name; candidate tokens are warnings only.
function creditText(value){return String(value??'').normalize('NFC').toLowerCase().replace(/[’‘`]/gu,"'").trim().replace(/\s+/gu,' ').replace(/\s*([&,/])\s*/gu,'$1');}
const creditRoleCache=new Map();
function creditCandidates(value){return String(value).split(/\s*[&,/;]\s*|\s+(?:x|vs\.?|with|and|feat\.?|ft\.?|featuring)\s+/iu).map(v=>v.trim()).filter(Boolean);}
function creditListNames(text){const parts=text.split(';').map(v=>v.trim());return parts.length<=32&&parts.every(Boolean)?parts:[text];}
function parseCreditRoles(value){
 const raw=String(value??'').trim();if(creditRoleCache.has(raw))return creditRoleCache.get(raw);
 const markers=[...raw.matchAll(/\s+(?:feat\.?|ft\.?|featuring)\s+/giu)];
 let principal=raw,feature='',explicit=false;
 if(markers.length===1){const m=markers[0];principal=raw.slice(0,m.index).trim();feature=raw.slice(m.index+m[0].length).trim();explicit=!!principal&&!!feature;}
 if(!explicit){principal=raw;feature='';}
 const lead=raw?creditListNames(principal):[],featured=feature?creditListNames(feature):[];
 const unresolved=[...lead,...featured].filter(v=>creditCandidates(v).length>1);
 const result={principal:lead,featured,unresolved,explicit:explicit||lead.length>1||featured.length>1,
  signature:JSON.stringify([lead.map(creditText).sort(),featured.map(creditText).sort()])};
 if(creditRoleCache.size>=512)creditRoleCache.delete(creditRoleCache.keys().next().value);
 creditRoleCache.set(raw,result);return result;
}
function artistParts(value){const r=parseCreditRoles(value);return [...r.principal,...r.featured];}
function titleFeatureCredits(value){
 const out=[],feature=/^(?:feat\.?|ft\.?|featuring)\s+(.+)$/iu;
 const rest=String(value||'').replace(/\(([^()]*)\)|\[([^\[\]]*)\]/gu,(whole,a,b)=>{const m=(a??b).trim().match(feature);if(m){out.push(...creditListNames(m[1]));return ' ';}return ' ';});
 const m=rest.match(/\s+(?:feat\.?|ft\.?|featuring)\s+(.+)$/iu);if(m)out.push(...creditListNames(m[1]));
 return out;
}
function recordingCreditRoles(track,title=recordingVersion(track).rootTitle){
 const r=parseCreditRoles(track.artist),featured=[...r.featured,...titleFeatureCredits(title)];
 return {...r,featured,unresolved:[...r.unresolved,...featured.filter(v=>creditCandidates(v).length>1)]};
}
function recordingCreditRoleSignature(track){const r=recordingCreditRoles(track);return JSON.stringify([r.principal.map(creditText).sort(),r.featured.map(creditText).sort()]);}
function recordingCreditDescription(track){const r=recordingCreditRoles(track);return 'principal '+JSON.stringify(r.principal)+', featured '+JSON.stringify(r.featured);}
function trackArtistParts(track){const r=recordingCreditRoles(track);return [...r.principal,...r.featured];}
function creditAtomKey(name){const exact=creditText(name),legacy=recordingText(name);return exact===legacy?legacy:JSON.stringify(['literal-credit-v1',exact]);}
function creditFamilyBase(track,title=track.title){
 // Keep the historical title/packaging projection and its unknown-ID policy.
 const old=JSON.parse(legacyRecordingKey(track,title));if(old.length===2&&old[0]==='unknown')return JSON.stringify(old);
 const r=recordingCreditRoles(track,title),principals=[...new Set(r.principal.map(creditAtomKey))].sort();
 old[1]=principals.length===1?principals[0]:JSON.stringify(['principal-list-v1',principals]);
 old[2]=[...new Set(r.featured.map(creditAtomKey))].sort();return JSON.stringify(old);
}
const creditRiskCache=new WeakMap();
function recordingCreditRisk(track){
 const family=recordingKey(track),cached=creditRiskCache.get(track);if(cached?.family===family)return cached.result;
 const v=recordingVersion(track),roles=recordingCreditRoles(track,v.rootTitle);
 const part=names=>[...new Set(names.flatMap(name=>creditCandidates(name).map(creditText)))].sort();
 const titleKey=JSON.parse(legacyRecordingKey({...track,artist:'Credit source'},v.rootTitle));
 const result=titleKey.length===2&&titleKey[0]==='unknown'?null:{family,ambiguous:roles.unresolved.length>0,
  key:JSON.stringify([titleKey[0],part(roles.principal),part(roles.featured),...(v.anonymousPackaging?['anonymous-packaging','']:[v.status,v.signature])]),
  identity:JSON.stringify([roles.principal.map(creditText).sort(),roles.featured.map(creditText).sort()])};
 creditRiskCache.set(track,{family,result});return result;
}
function unresolvedCreditPairs(tracks){
 const groups=new Map(),pairs=[];
 for(const track of tracks){
  const risk=recordingCreditRisk(track);if(!risk)continue;
  const group=groups.get(risk.key)||[];
  for(const prior of group)if((risk.ambiguous||prior.risk.ambiguous)&&risk.identity!==prior.risk.identity&&risk.family!==prior.risk.family){
   const member=t=>JSON.stringify([t.collectionId??'',String(t.id),recordingKey(t)]);
   pairs.push({a:prior.track,b:track,key:JSON.stringify([member(prior.track),member(track)].sort())});
  }
  group.push({track,risk});groups.set(risk.key,group);
 }
 return pairs;
}
function creditPairIssue(pair){return 'Unresolved artist credits for tracks '+pair.a.id+' ('+pair.a.artist+') and '+pair.b.id+' ('+pair.b.artist+'). These may be duplicate editions, but collaborator/group roles are not corroborated. Compare the source credits and clarify an explicit role/list in the XML, or exclude one exact track before retrying. No equivalence or individual membership was inferred.';}
function unresolvedCreditAdditionIssue(track,others){
 const risk=recordingCreditRisk(track);if(!risk)return '';
 for(const prior of others){const other=recordingCreditRisk(prior);if(other&&risk.key===other.key&&(risk.ambiguous||other.ambiguous)&&risk.identity!==other.identity&&risk.family!==other.family)return creditPairIssue({a:prior,b:track});}
 return '';
}
function unresolvedCreditIssue(tracks,previous=[]){
 const before=new Set(unresolvedCreditPairs(previous).map(pair=>pair.key));
 const pair=unresolvedCreditPairs(tracks).find(pair=>!before.has(pair.key));
 return pair?creditPairIssue(pair):'';
}
function assertCreditRiskSet(tracks,previous=[]){const issue=unresolvedCreditIssue(tracks,previous);if(issue)throw new CreditAmbiguityError(issue);return tracks;}
