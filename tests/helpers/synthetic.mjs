// Independently invented records. Never derive these values from a real catalog.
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
