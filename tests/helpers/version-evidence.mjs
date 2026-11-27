import {makeCatalog} from './synthetic.mjs';
export const xmlEscape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function versionXml(tracks){
 const rows=tracks.map(t=>{
  const fields={TrackID:t.id,Name:t.title,Artist:t.artist,Genre:t.genre,AverageBpm:t.bpm,Tonality:t.key,TotalTime:t.seconds,Kind:t.kind,Size:1000000,PlayCount:t.plays,BitRate:t.bitrate,Year:t.year,DateAdded:t.date,Label:t.label,Location:'file://localhost/synthetic/track-'+t.id+'.mp3',...t.xml};
  return '<TRACK '+Object.entries(fields).filter(([,v])=>v!==undefined).map(([k,v])=>k+'="'+xmlEscape(v)+'"').join(' ')+'/>';
 });return '<?xml version="1.0"?><DJ_PLAYLISTS Version="1.0.0"><COLLECTION Entries="'+tracks.length+'">'+rows.join('')+'</COLLECTION></DJ_PLAYLISTS>';
}
export function versionCatalog(count=36){return makeCatalog(count).map((t,i)=>({...t,xml:{Remixer:'Fictional Remixer '+(i%7),Mix:'Extended Remix'}}));}
export function versionPairs(){
 const tracks=makeCatalog(36);for(const t of tracks.slice(0,8))Object.assign(t,{title:'Synthetic Shared Signal',artist:'Fictional Main',bpm:126,key:'8A'});
 tracks[0].xml={Remixer:'Fictional Cobalt',Mix:'Extended Remix'};
 tracks[1].xml={Remixer:'Fictional Violet',Mix:'Extended Remix'};
 tracks[2].xml={Remixer:'Fictional Cobalt',Mix:'Radio Remix'};
 tracks[3].title+=' (Fictional Cobalt Remix)';
 tracks[4].title+=' (Fictional Violet Remix)';tracks[4].xml={Remixer:'Fictional Cobalt',Mix:'Extended Remix'};
 tracks[5].xml={Remixer:'Fictional Cobalt & Fictional Beacon',Mix:'Extended Remix'};
 tracks[6].xml={Mix:'Extended Remix'};tracks[7].xml={Mix:'Extended Remix'};
 return tracks;
}
