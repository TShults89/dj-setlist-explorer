// Metadata evidence only: never use this key as collection identity or an audio fingerprint.
const recordingKeys=new WeakMap();
function recordingText(value){return String(value??'').normalize('NFC').toLowerCase().replace(/[’‘`]/gu,"'").replace(/&/gu,' and ').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim().replace(/\s+/gu,' ');}
function recordingKey(track){
 const cached=recordingKeys.get(track);
 if(cached&&cached.title===track.title&&cached.artist===track.artist&&cached.id===track.id)return cached.key;
 let title=String(track.title||'').normalize('NFC').toLowerCase(),artist=String(track.artist||'').normalize('NFC').toLowerCase();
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
 const key=!base||!lead||base==='untitled'?JSON.stringify(['unknown',String(track.id)]):JSON.stringify([base,lead,[...new Set(guests.filter(Boolean))].sort()]);
 recordingKeys.set(track,{title:track.title,artist:track.artist,id:track.id,key});return key;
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
