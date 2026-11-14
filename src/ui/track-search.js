// Search keys are display-only. They never identify a track or a recording family.
const trackSearchIndex=new WeakMap();
const searchLiteral=value=>String(value??'').normalize('NFC').trim().toLowerCase();
function searchWords(literal){
 return literal.replace(/['’‘ʼ]/gu,'').replace(/&/gu,' and ').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
}
function joinSearchInitials(words){
 // A run of initials is one term, whether separated by periods, spaces or hyphens.
 return words.replace(/(^| )(\p{L}\p{M}*(?: \p{L}\p{M}*)+)(?= |$)/gu,(_,space,initials)=>space+initials.replaceAll(' ',''));
}
function trackSearchEntry(track){
 let entry=trackSearchIndex.get(track);
 if(!entry){
  const title=searchLiteral(track.title),artist=searchLiteral(track.artist),id=searchLiteral(track.id);
  const titleWords=searchWords(title),artistWords=searchWords(artist);
  entry={title,id,titleWords,artistWords,titleInitials:joinSearchInitials(titleWords),artistInitials:joinSearchInitials(artistWords),
   metadata:[track.genre,track.key,camel(track.key),track.bpm].map(searchLiteral).filter(Boolean)};
  trackSearchIndex.set(track,entry);
 }
 return entry;
}
const hasSearchPhrase=(words,phrase)=>words===phrase||words.startsWith(phrase+' ')||words.endsWith(' '+phrase)||words.includes(' '+phrase+' ');
function searchTrackRank(entry,literal,words,initials,terms,metadata){
 if(entry.title===literal)return 0;
 if(entry.id===literal)return 1;
 if(!words)return -1;
 if(entry.titleWords===words||entry.titleInitials===initials)return 2;
 if(hasSearchPhrase(entry.titleWords,words)||hasSearchPhrase(entry.titleInitials,initials))return 3;
 if(hasSearchPhrase(entry.artistWords,words)||hasSearchPhrase(entry.artistInitials,initials))return 4;
 const fields=[entry.titleWords,entry.titleInitials,entry.artistWords,entry.artistInitials];
 if(metadata&&entry.metadata.some(field=>field===literal||literal.length>1&&field.includes(literal)))return 5;
 if(literal.length>1&&entry.id.includes(literal))return 5;
 if(terms.every(term=>fields.some(field=>term.whole?hasSearchPhrase(field,term.text):field.includes(term.text))))return 6;
 return -1;
}
function searchLibraryTracks(query,{metadata=false}={}){
 const literal=searchLiteral(query);
 if(!literal)return [];
 const words=searchWords(literal),initials=joinSearchInitials(words);
 const terms=initials.split(' ').map(text=>({text,whole:/^\p{L}\p{M}*$|^\p{N}$/u.test(text)}));
 // Stable buckets keep library order within each rank and avoid sorting large result sets.
 const ranked=Array.from({length:7},()=>[]);
 for(const track of library){
  const rank=searchTrackRank(trackSearchEntry(track),literal,words,initials,terms,metadata);
  if(rank>=0)ranked[rank].push(track);
 }
 return ranked.flat();
}
