function extractRekordboxXML(xmlText){
 const doc=new DOMParser().parseFromString(xmlText,'application/xml');
 const err=doc.querySelector('parsererror');
 if(err)throw Error('The XML is malformed. '+(err.textContent||'').slice(0,140));
 const root=doc.documentElement;
 if(!root||root.localName!=='DJ_PLAYLISTS')throw Error('This is not a Rekordbox DJ_PLAYLISTS XML export.');
 const collection=Array.from(root.children).find(node=>node.localName==='COLLECTION');
 if(!collection)throw Error('No COLLECTION was found in that Rekordbox XML.');
 const nodes=Array.from(collection.children).filter(node=>node.localName==='TRACK');
 if(!nodes.length)throw Error('The collection contains no tracks. Your current library was kept unchanged.');
 const expected=Number(collection.getAttribute('Entries'));
 if(Number.isFinite(expected)&&expected>0&&expected!==nodes.length)throw Error('The XML specifies '+expected+' entries but contains '+nodes.length+'. Import cancelled to avoid replacing your library with incomplete data.');
 const tracks=nodes.map((node,i)=>{
  const a=k=>node.getAttribute(k)||'';
  const seconds=Number(a('TotalTime'))||0;
  const location=a('Location');
  const kind=a('Kind');
  return {id:a('TrackID')||String(i+1),title:a('Name')||'Untitled',artist:a('Artist'),genre:a('Genre'),bpm:Number(a('AverageBpm'))||0,key:a('Tonality'),seconds,
          stream:/apple-music:/i.test(location)||(Number(a('Size'))===0&&/unknown format/i.test(kind)),
          sample:seconds<90||/\/Sampler\//i.test(location)||a('Genre')==='Loop Samples',
          plays:Number(a('PlayCount'))||0,bitrate:Number(a('BitRate'))||0,kind,date:a('DateAdded'),year:Number(a('Year'))||0,label:a('Label')};
 });
 if(tracks.some(t=>!t.id))throw Error('At least one track has an invalid ID.');
 return tracks;
}
