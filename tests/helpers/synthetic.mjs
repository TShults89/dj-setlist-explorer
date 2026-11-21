// Independently invented records. Never derive these values from a real catalog.
// Duplicate-heavy replacement UI fixture; none of its metadata is a real song.
export function replacementCatalog(count=80){
 if(count<36)throw Error('Replacement fixture requires at least 36 records');
 const tracks=makeCatalog(count).map(t=>({...t,bpm:130,key:'1B',genre:'Tech House'}));
 for(let i=0;i<3;i++)Object.assign(tracks[i],{title:['Synthetic Left Anchor','Synthetic Current Signal','Synthetic Right Anchor'][i],artist:'Fictional Selected',bpm:126,key:'8A'});
 for(let i=3;i<6;i++)Object.assign(tracks[i],{title:'Synthetic Current Signal '+['(Extended Mix)','[Radio Edit]','(Original Mix)'][i-3],artist:'Fictional Selected',bpm:126,key:'8A'});
 for(let i=6;i<22;i++)Object.assign(tracks[i],{title:'Synthetic Candidate Beam '+['(Extended Mix)','[Radio Edit]','(Original Mix)'][i%3],artist:'Fictional Twin',bpm:126,key:'8A',bitrate:i===21?320:128,seconds:i%2?420:180});
 const versions=['(Cobalt Extended Remix)','(Cobalt Radio Remix)','(Violet Remix)','(Violet Edit)','(Live)','(Dub)','(Mystery Version)'];
 versions.forEach((version,i)=>Object.assign(tracks[i+22],{title:'Synthetic Candidate Beam '+version,artist:'Fictional Twin'}));
 Object.assign(tracks[29],{title:'Synthetic Candidate Beam',artist:'Fictional Different Performer'});
 Object.assign(tracks[30],{title:'Synthetic 夜','artist':'Fictional 音'});Object.assign(tracks[31],{title:'Synthetic 星','artist':'Fictional 音'});
 for(let i=32;i<34;i++)Object.assign(tracks[i],{title:'Synthetic Left Anchor '+(i===32?'(Extended Mix)':'(Radio Edit)'),artist:'Fictional Selected',bpm:126,key:'8A'});
 for(let i=34;i<36;i++)Object.assign(tracks[i],{title:'Untitled',artist:''});
 return tracks;
}
export function makeCatalog(count = 180) {
  if (!Number.isInteger(count) || count < 0) throw new Error('Invalid synthetic count');
  return Array.from({ length: count }, (_, i) => ({
    id: String(i + 1), title: `Synthetic Track ${String(i + 1).padStart(5, '0')}`,
    artist: `Fictional Producer ${String(i % 18 + 1).padStart(2, '0')}`,
    genre: ['Tech House', 'House', 'Deep House', 'Bass House'][i % 4],
    bpm: 120 + i % 15, key: `${i % 12 + 1}${i % 2 ? 'A' : 'B'}`,
    seconds: 360, stream: false, sample: false, plays: 0, bitrate: 320,
    kind: 'MP3', date: '2000-01-01', year: 2000,
    label: `Fictional Label ${String(i % 5 + 1).padStart(2, '0')}`,
  }));
}
// These unrelated titles contain every letter the old picker required for Q.R.V.Z.
export function searchCatalog(count){
 const tracks=makeCatalog(count);
 for(const track of tracks.slice(0,542))track.title='Synthetic Quartz River Valley Zephyr '+track.id;
 Object.assign(tracks.at(-1),{title:'Q.R.V.Z',artist:'Fictional N.L.M'});
 Object.assign(tracks.at(-2),{title:'Synthetic Q-R-V-Z (Closing Edit)'});
 Object.assign(tracks.at(-3),{title:'Synthetic Quartz Lantern',bpm:0});
 Object.assign(tracks.at(-4),{title:'Synthetic Night’s Tide — After-Hours',id:'SYN-849X'});
 return tracks;
}

export function preferredArtistCatalog(count){
 const tracks=makeCatalog(count).map((track,index)=>({...track,bpm:122+index%9,key:'8A',genre:'Tech House',label:'Fictional Shared Label'}));
 for(const [index,artist] of ['Fictional Aster','Fictional Beacon','Fictional Cinder'].entries()){
  Object.assign(tracks[index],{artist,bpm:135,key:'1B',label:'Fictional Solo Label'});
  Object.assign(tracks[index+3],{artist:artist+' feat. Fictional Ensemble',genre:'UK Garage',bpm:130});
  Object.assign(tracks[index+6],{artist,bpm:0});
 }
 return tracks;
}

// A fictional 25-slot festival set with a lower-tempo requested closer.
export function placementCatalog(count=3206){
 const tracks=makeCatalog(count).map((track,i)=>({...track,bpm:125+i%8,key:'8A',genre:'Tech House'}));
 Object.assign(tracks[0],{title:'Synthetic Dotted Signal (Extended Mix)',artist:'Fictional Static',bpm:130});
 Object.assign(tracks[1],{title:'Synthetic Skyline (Extended Mix)',artist:'Fictional Aster & Fictional Voice',bpm:126});
 tracks[2].artist='Fictional Aster';
 tracks[3].artist='Fictional Lake';
 return tracks;
}

// Seventy eligible tracks, only thirty of them close to the set's tempo and key.
export function narrowRotationCatalog(count){
 return makeCatalog(count).map((track,index)=>({...track,
  bpm:index<30?124+index%7:index<70?140:176,
  key:index<30?'8A':'1B',
  genre:index<70?'Tech House':'Drum & Bass',
 }));
}
export function mixedCatalog() {
  const tracks = makeCatalog(8);
  tracks[1] = { ...tracks[1], stream: true, kind: 'Unknown Format' };
  tracks[2] = { ...tracks[2], seconds: 45, sample: true };
  tracks[3] = { ...tracks[3], bpm: 0, key: '' };
  tracks[4] = { ...tracks[4], genre: '', key: '' };
  tracks[5] = { ...tracks[5], title: 'Synthetic 夜 & 星 <demo> "one"', artist: 'Fictional 音' };
  tracks[6] = { ...tracks[6], genre: 'Drum & Bass', bpm: 174 };
  return tracks;
}
const xmlEscape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
export function toXml(tracks) {
  const fields = { id: 'TrackID', title: 'Name', artist: 'Artist', genre: 'Genre', bpm: 'AverageBpm', key: 'Tonality', seconds: 'TotalTime', plays: 'PlayCount', bitrate: 'BitRate', kind: 'Kind', date: 'DateAdded', year: 'Year', label: 'Label' };
  const entries = tracks.map(t => {
    const attrs = Object.entries(fields).map(([k, attr]) => `${attr}="${xmlEscape(t[k] ?? '')}"`);
    const location = t.stream ? `apple-music://synthetic/${t.id}` : `file://localhost/synthetic/${t.sample ? 'Sampler/' : ''}track-${t.id}.mp3`;
    return `    <TRACK ${attrs.join(' ')} Size="${t.stream ? '0' : '1000000'}" Location="${location}"/>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- SYNTHETIC FIXTURE: independently invented, not a real music catalog. -->\n<DJ_PLAYLISTS Version="1.0.0">\n  <PRODUCT Name="Synthetic Fixture" Version="1" Company="Fictional"/>\n  <COLLECTION Entries="${tracks.length}">\n${entries.join('\n')}\n  </COLLECTION>\n</DJ_PLAYLISTS>\n`;
}
export function fixtureFiles() {
  return {
    'local.xml': toXml(makeCatalog(36)),
    'mixed.xml': toXml(mixedCatalog()),
    'empty.xml': toXml([]),
    'malformed.xml': '<?xml version="1.0"?><DJ_PLAYLISTS><COLLECTION></DJ_PLAYLISTS>\n',
    'count-mismatch.xml': toXml(makeCatalog(2)).replace('Entries="2"', 'Entries="3"'),
  };
}

// Realistic scale and imperfections, invented independently of any owner's catalog.
export function alphaCatalog() {
  const tracks=makeCatalog(3206);
  for(let i=2758;i<tracks.length;i++)Object.assign(tracks[i],{bpm:174,genre:'Drum & Bass'});
  // Groups include mismatched duration, punctuation/whitespace, editions, named
  // remixes, featured-artist movement and missing evidence.
  const variants=[
    ['Synthetic Northern Signal','Fictional Aurora',360],
    ['  Synthetic Northern Signal  ','Fictional Aurora',361],
    ['Synthetic Northern Signal (Original Mix)','Fictional Aurora',362],
    ['Synthetic Northern Signal [Extended Mix]','Fictional Aurora',420],
    ['Synthetic Northern Signal - Radio Edit','Fictional Aurora',180],
    ['Synthetic Northern Signal (Cobalt Remix)','Fictional Aurora',390],
    ['Synthetic Northern Signal (Cobalt Extended Remix)','Fictional Aurora',450],
    ['Synthetic Northern Signal (Violet Remix)','Fictional Aurora',400],
    ['Synthetic Northern Signal (Violet Edit)','Fictional Aurora',395],
    ['Synthetic Northern Signal (Instrumental)','Fictional Aurora',360],
    ['Synthetic Night’s Tide (feat. Fictional Echo)','Fictional Aurora',350],
    ["Synthetic Night's Tide",'Fictional Aurora feat Fictional Echo',351],
  ];
  variants.forEach(([title,artist,seconds],i)=>Object.assign(tracks[i],{title,artist,seconds,bpm:124,key:'8A',genre:'Tech House'}));
  return tracks;
}
