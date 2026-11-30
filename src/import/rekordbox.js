const REKORDBOX_INTEGER = /^\+?[0-9]+$/;
const REKORDBOX_BPM = /^\+?(?:[0-9]+(?:[.,][0-9]+)?|[.,][0-9]+)(?:[eE][+-]?[0-9]+)?$/;
const REKORDBOX_NUMBER_LIMITS = {Entries: 2147483647, TotalTime: 86400, AverageBpm: 400, PlayCount: 1e9, BitRate: 1e6, Year: 9999};

function readRekordboxNumber(raw, field, trackNumber) {
 const count = field === 'Entries';
 const fractional = field === 'AverageBpm';
 const max = REKORDBOX_NUMBER_LIMITS[field];
 if(raw === null) return count ? null : 0;

 const where = count ? 'COLLECTION Entries' : `${field} on TRACK ${trackNumber}`;
 if(raw.length > 64) throw Error(`Invalid ${where}: numeric value exceeds 64 characters`);
 const text = raw.replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '');
 if(!text && !count) return 0;
 if(!(fractional ? REKORDBOX_BPM : REKORDBOX_INTEGER).test(text)) {
  const format = fractional ? 'a nonnegative decimal BPM (dot or comma)' : 'a nonnegative whole number in base 10';
  throw Error(`Invalid ${where}: expected ${format}`);
 }

 const value = Number(fractional ? text.replace(',', '.') : text);
 if(!Number.isFinite(value) || value > max) throw Error(`Invalid ${where}: expected a value from 0 to ${max}`);
 // A nonzero BPM rounded down to zero would be mistaken for missing metadata.
 if(fractional && value === 0 && /[1-9]/.test(text.split(/[eE]/, 1)[0])) {
  throw Error(`Invalid ${where}: BPM is too small to represent`);
 }
 return value;
}

function extractRekordboxXML(xmlText){
 if(typeof xmlText!=='string'||xmlText.length>45000000)throw Error('XML exceeds the 45 MB limit.');
 if(/<!DOCTYPE|<!ENTITY/i.test(xmlText))throw Error('DTD and entity declarations are not accepted.');
 const doc=new DOMParser().parseFromString(xmlText,'application/xml');
 const err=doc.querySelector('parsererror');
 if(err)throw Error('The XML is malformed. '+(err.textContent||'').slice(0,140));
 const root=doc.documentElement;
 if(!root||root.localName!=='DJ_PLAYLISTS')throw Error('This is not a Rekordbox DJ_PLAYLISTS XML export.');
 const collections=Array.from(root.children).filter(node=>node.localName==='COLLECTION');
 if(collections.length>1)throw Error('Ambiguous XML: multiple collections.');
 const collection=collections[0];
 if(!collection)throw Error('No COLLECTION was found in that Rekordbox XML.');
 const nodes=Array.from(collection.children).filter(node=>node.localName==='TRACK');
 if(!nodes.length)throw Error('The collection contains no tracks. Your current library was kept unchanged.');
 const expected=readRekordboxNumber(collection.getAttribute('Entries'),'Entries');
 if(expected!==null&&expected!==nodes.length)throw Error('The XML specifies '+expected+' entries but contains '+nodes.length+'. Import cancelled to avoid replacing your library with incomplete data.');
 if(nodes.length>100000||doc.getElementsByTagName('*').length>1000000)throw Error('XML structure is too large.');
 const pending=[[root,0]];while(pending.length){const [node,depth]=pending.pop();if(depth>64)throw Error('XML nesting exceeds 64 levels.');for(const child of node.children)pending.push([child,depth+1]);}
 const tracks=nodes.map((node,i)=>{
  const a=k=>node.getAttribute(k)||'';
  const numeric=field=>readRekordboxNumber(node.getAttribute(field),field,i+1);
  const seconds=numeric('TotalTime');
  const location=a('Location');
  const kind=a('Kind');
  if(location&&/^[a-z][a-z0-9+.-]*:/i.test(location)&&!/^file:|^apple-music:/i.test(location))throw Error('Unsupported media location scheme.');
  return {id:a('TrackID'),title:a('Name')||'Untitled',artist:a('Artist'),genre:a('Genre'),bpm:numeric('AverageBpm'),key:a('Tonality'),seconds,
          stream:/apple-music:/i.test(location)||(Number(a('Size'))===0&&/unknown format/i.test(kind)),
          sample:seconds<90||/\/Sampler\//i.test(location)||a('Genre')==='Loop Samples',
          plays:numeric('PlayCount'),bitrate:numeric('BitRate'),kind,date:a('DateAdded'),year:numeric('Year'),label:a('Label'),
          ...(node.hasAttribute('Remixer')||node.hasAttribute('Mix')?{versionEvidence:validateVersionEvidence({version:1,source:'rekordbox-xml',remixer:node.getAttribute('Remixer'),mix:node.getAttribute('Mix')})}:{})};
 });
 if(tracks.some(t=>!t.id))throw Error('At least one track has an invalid ID.');
 return validateCatalog(tracks);
}
