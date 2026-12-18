function csvCell(value){
 let text=String(value??'');
 // Spreadsheet readers can interpret quoted text as a formula.
 if(typeof value==='string'&&/^(?:\s*[=+@-]|[\t\r\n])/u.test(text))text="'"+text;
 return '"'+text.replace(/"/g,'""')+'"';
}
function csv(){let rows=[['#','Proposed set start','Title','Artist','BPM','Original XML Key','Camelot Key','TrackID','Track duration (seconds)','Genre','File type','Apple Music','Transition guidance','Preferred artists','Metadata artist fit','Song lock']];playlist.forEach((t,i)=>rows.push([i+1,stamp(cfg.duration*i/playlist.length),t.title,t.artist,trackTempo(t)??'',t.key,camel(t.key),t.id,t.seconds,t.genre,t.kind,t.stream?'Yes':'No',keyDescription(playlist[i-1],t),cfg.preferredArtists.join('; '),soundProfiles.length?Math.round(artistSimilarity(t).score*85)+'% '+artistSimilarity(t).label:'',selectedLock(t.id)?.mode||'none']));return rows.map(row=>row.map(csvCell).join(',')).join('\r\n')}
