// Metadata evidence only: never use this key as collection identity or an audio fingerprint.
const recordingKeys=new WeakMap();
function recordingText(value){return String(value??'').normalize('NFC').toLowerCase().replace(/[’‘`]/gu,"'").replace(/&/gu,' and ').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim().replace(/\s+/gu,' ');}
// Version 1 evidence records retain XML attributes verbatim, including absent
// (null) versus explicitly empty. These are metadata assertions, not audio IDs.
function validateVersionEvidence(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='mix,remixer,source,version'||value.version!==1||value.source!=='rekordbox-xml'||(value.remixer===null&&value.mix===null))throw Error('Invalid recording version evidence.');
 for(const key of ['remixer','mix'])if(value[key]!==null&&(typeof value[key]!=='string'||value[key].length>1024||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value[key])))throw Error('Invalid recording version '+key+' (maximum 1024 characters).');
 return value;
}
const versionEvidenceCache=new WeakMap();
function recordingVersion(track){
 const raw=track.versionEvidence,cached=versionEvidenceCache.get(track);
 if(cached&&cached.hasEvidence===(raw!==undefined)&&cached.title===track.title&&cached.remixer===raw?.remixer&&cached.mix===raw?.mix&&cached.version===raw?.version&&cached.source===raw?.source)return cached.result;
 if(raw!==undefined)validateVersionEvidence(raw);
 const neutral=/^(?:(?:original|extended|radio|clean|dirty|explicit|intro|outro)(?: (?:mix|edit|version))?|mix|edit)$/u;
 const unknown=/^(?:unknown|none|n a|not available|various)$/u;
 const named=text=>{const m=text.match(/^(.+?) (?:extended |radio )?remix$/u);return m?m[1]:null;};
 const title=String(track.title||''),descriptors=[...title.matchAll(/\(([^()]*)\)|\[([^\[\]]*)\]/gu)].map(m=>recordingText(m[1]??m[2]));
 const suffix=title.match(/\s+[-–—]\s+(.+)$/u);if(suffix)descriptors.push(recordingText(suffix[1]));
 const generic=new Set(['extended','radio','original','club','vip','dub']);
 const titleLabels=descriptors.filter(text=>named(text)&&!generic.has(named(text))).map(text=>named(text)+' remix');
 const r=recordingText(raw?.remixer),mix=recordingText(raw?.mix),credit=r&&!unknown.test(r)?r:'';
 let label='',status='unspecified',creditId='',kind='remix';
 const titleVariants=descriptors.filter(text=>/^(?:vip|club|dub) remix$/u.test(text));
 if(credit){
  let variant=mix;
  if(variant.startsWith(credit+' '))variant=variant.slice(credit.length+1);
  if(!variant||neutral.test(variant)||/^(?:extended |radio )?remix$/u.test(variant))variant=titleVariants[0]||'remix';
  if(titleVariants.some(v=>v!==variant)||/^original(?: mix)?$/u.test(mix)||named(variant)&&!['vip remix','club remix','dub remix'].includes(variant)){status='conflict';}
  else{creditId=credit;kind=variant;label=credit+' '+variant;status='credited';}
 }else if(titleLabels.length){creditId=titleLabels[0].slice(0,-6);label=titleLabels[0];status='credited';}
 else if((mix&&!neutral.test(mix))||r)status='unknown';
 if(titleLabels.some(value=>value!==label)||new Set(titleLabels).size>1)status='conflict';
 // A named Mix credit is usable without Remixer when it is explicit. Generic
 // "Extended Remix" without any remixer remains unknown, never an original.
 if(!credit&&!titleLabels.length&&named(mix)&&!generic.has(named(mix))){creditId=named(mix);label=creditId+' remix';status='credited';}
 if(!credit&&titleLabels.length&&mix&&!neutral.test(mix)&&!/^(?:extended |radio )?remix$/u.test(mix)&&mix!==label)status='conflict';
 const isRemix=text=>!!named(text)||/^(?:extended |radio )?remix$/u.test(text);
 const rootTitle=status==='credited'?title.replace(/\(([^()]*)\)|\[([^\[\]]*)\]/gu,(whole,a,b)=>isRemix(recordingText(a??b))?' ':whole).replace(/\s+[-–—]\s+(.+)$/u,(whole,suffix)=>isRemix(recordingText(suffix))?'':whole):title;
 const anonymousPackaging=!credit&&!titleLabels.length&&(!r||unknown.test(r))&&(!mix||neutral.test(mix)||/^(?:extended |radio |original )?remix$/u.test(mix));
 const result={status,label,anonymousPackaging,signature:status==='credited'?JSON.stringify([creditId,kind]):status==='unspecified'?'':JSON.stringify([raw?.remixer??null,raw?.mix??null]),rootTitle};
 versionEvidenceCache.set(track,{hasEvidence:raw!==undefined,title:track.title,remixer:raw?.remixer,mix:raw?.mix,version:raw?.version,source:raw?.source,result});return result;
}
function recordingVersionComparison(a,b){
 // Preserve the established legacy corroboration contract when neither side
 // ever retained source version evidence. This is not audio verification.
 if(a.versionEvidence===undefined&&b.versionEvidence===undefined)return 'legacy-metadata';
 const x=recordingVersion(a),y=recordingVersion(b);
 if(x.status==='conflict'||y.status==='conflict')return 'conflict';
 if(x.status==='credited'&&y.status==='credited')return x.signature===y.signature?'same-credit':'changed';
 if(x.status==='unspecified'&&y.status==='unspecified')return 'legacy-metadata';
 if(x.status==='unknown'&&y.status==='unknown'&&x.signature===y.signature)return 'unchanged-metadata';
 return 'uncertain';
}
function recordingVersionDescription(track){const v=recordingVersion(track),r=track.versionEvidence;return r?'Remixer '+JSON.stringify(r.remixer)+', Mix '+JSON.stringify(r.mix)+' ('+v.status+')':v.label||'unknown';}
function recordingVersionCompatible(a,b){return ['same-credit','legacy-metadata','unchanged-metadata'].includes(recordingVersionComparison(a,b));}
function recordingKey(track){
 const evidence=track.versionEvidence;
 const cached=recordingKeys.get(track);
 if(cached&&cached.hasEvidence===(evidence!==undefined)&&cached.title===track.title&&cached.artist===track.artist&&cached.id===track.id&&cached.remixer===evidence?.remixer&&cached.mix===evidence?.mix&&cached.version===evidence?.version&&cached.source===evidence?.source)return cached.key;
 const version=recordingVersion(track);
 let key=legacyRecordingKey(track,version.rootTitle);
 if(version.status==='credited')key=JSON.stringify(['credited-version-v1',key,version.signature]);
 else if(evidence&&['unknown','conflict'].includes(version.status)&&!version.anonymousPackaging)key=JSON.stringify(['uncertain-version-v1',key,version.signature]);
 recordingKeys.set(track,{hasEvidence:evidence!==undefined,title:track.title,artist:track.artist,id:track.id,remixer:evidence?.remixer,mix:evidence?.mix,version:evidence?.version,source:evidence?.source,key});return key;
}

// Original key projection retained for bounded compatibility with saved v1
// family rules; credited keys keep root and version in separate tuple fields.
function legacyRecordingKey(track,titleValue=track.title){
 let title=String(titleValue||'').normalize('NFC').toLowerCase(),artist=String(track.artist||'').normalize('NFC').toLowerCase();
 const guests=[];
 const feature=/\b(?:feat\.?|ft\.?|featuring)\s+(.+)$/iu;
 const performer=artist.match(feature);if(performer){guests.push(recordingText(performer[1]));artist=artist.slice(0,performer.index);}
 const edition=/^(?:(?:original|extended|radio|clean|dirty|explicit|dj intro|dj outro|intro|outro)(?:\s+(?:mix|edit|version))?|edit|(?:\d{4}\s+)?remaster(?:ed)?(?:\s+\d{4})?)$/u;
 function descriptor(raw){
  const text=recordingText(raw),featured=raw.trim().match(feature);
  if(featured&&featured.index===0){guests.push(recordingText(featured[1]));return '';}
  if(edition.test(text))return '';
  // Extended/radio renderings of the SAME credited remix remain equivalent.
  return /\bremix\b/u.test(text)?text.replace(/\b(?:extended|radio)\s+(?=remix\b)/gu,'').trim():text;
 }
 title=title.replace(/\(([^()]*)\)|\[([^\[\]]*)\]/gu,(_,a,b)=>{const d=descriptor(a??b);return d?' '+d+' ':' ';});
 title=title.replace(/\s+[-–—]\s+(.+)$/u,(whole,suffix)=>{const d=descriptor(suffix);return d===recordingText(suffix)?whole:' '+d;});
 // Also accept conventional unbracketed length labels; never strip arbitrary song words.
 title=title.replace(/\s+(?:original mix|extended mix|extended edit|radio edit|radio mix)$/u,'');
 const featured=title.match(feature);if(featured){guests.push(recordingText(featured[1]));title=title.slice(0,featured.index);}
 const base=recordingText(title),lead=recordingText(artist);
 let key=!base||!lead||base==='untitled'?JSON.stringify(['unknown',String(track.id)]):JSON.stringify([base,lead,[...new Set(guests.filter(Boolean))].sort()]);
 return key;
}

function rememberSelectionForRotation(tracks){
 if(!tracks.length)return;
 const ids=tracks.map(track=>String(track.id));
 cfg.refreshAvoid=ids;
 cfg.refreshHistory=[ids,...cfg.refreshHistory].slice(0,8);
}

function recordingRecency(){
 const depth=cfg.discovery==='deep'?7:cfg.discovery==='balanced'?2:4;
 const byId=new Map(library.map(t=>[String(t.id),t])),ranks=new Map();
 function remember(ids,rank){for(const id of ids){const track=byId.get(String(id));if(track){const key=recordingKey(track);ranks.set(key,Math.max(rank,ranks.get(key)||0));}}}
 const sets=(Array.isArray(cfg.refreshHistory)?cfg.refreshHistory:[]).slice(0,depth);
 sets.forEach((ids,i)=>remember(ids,depth-i));remember(cfg.refreshAvoid||[],depth+1);
 return ranks;
}

// Keep the existing history tiers, but bound their influence on musical fit.
// A recent repeat can beat a fresh choice with a substantially worse mix.
function recordingRecencyCost(rank){
 return rank?18+4*rank:0;
}
