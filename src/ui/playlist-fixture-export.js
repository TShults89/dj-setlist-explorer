// Review-only transport. Only the exact allowlisted synthetic fixture can emit bytes.
const PLAYLIST_EXPORT_FIXTURE='309d1d6cc97fbecdf0e75c93b01673b85d27ab0cac560310bdcdb9835b92a551';
let takeFixtureImportRequest=null, captureFixtureImport=null;
function fixtureRecordingEvidence(track){
 return JSON.stringify([String(track.id),track.title,track.artist,track.seconds,track.kind,
  track.versionEvidence??null,recordingVersion(track).signature]);
}
function fixtureLocalPath(location){
 if(typeof location!=='string'||!/^file:\/\/localhost\/synthetic\//.test(location)||
    /[?#\\]|%(?![0-9a-f]{2})|%(?:00|0a|0d|2f|5c)/i.test(location))return null;
 try{
  const path=decodeURIComponent(location.replace('file://localhost',''));
  if(/[\x00-\x1f\x7f\\]/.test(path)||path.slice(1).split('/').some(part=>!part||part==='.'||part==='..'))return null;
  return path;
 }catch{return null;}
}
async function fixtureExportSource(file){
 if(file.size>1024*1024)throw Error('The fixture preview accepts source files up to 1 MiB.');
 const bytes=await file.arrayBuffer();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
 if(digest!==PLAYLIST_EXPORT_FIXTURE)throw Error('Stale or unauthorized source bytes. Choose the original synthetic fixture. Changed editions and relocated copies require separate verified binding.');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const tracks=extractRekordboxXML(text),doc=new DOMParser().parseFromString(text,'application/xml');
 const normalized=new Map(tracks.map(track=>[track.id,track]));
 const collection=[...doc.documentElement.children].find(node=>node.localName==='COLLECTION');
 const byId=new Map(),paths=new Map();
 for(const node of collection.children){
  if(node.localName!=='TRACK')continue;
  const id=node.getAttribute('TrackID'),location=node.getAttribute('Location'),path=fixtureLocalPath(location);
  const track=normalized.get(id);
  byId.set(id,{node,location,path,evidence:fixtureRecordingEvidence(track),editionStatus:recordingVersion(track).status});
  if(path)paths.set(path,(paths.get(path)||0)+1);
 }
 return {digest,doc,byId,paths};
}
function playlistFixtureDecision(rows,source){
 const seen=new Set();
 return rows.map(row=>{
  let reason=row.refusal||'';
  const actual=source.byId.get(row.id);
  if(!reason&&seen.has(row.occurrence))reason='Ambiguous occurrence identity.';
  seen.add(row.occurrence);
  if(!reason&&!actual)reason='Missing exact source TrackID.';
  if(!reason&&(!actual.path||source.paths.get(actual.path)!==1))reason='Missing or ambiguous local media reference.';
  if(!reason&&actual.location!==row.location)reason='Relocated source reference.';
  if(!reason&&(actual.evidence!==row.evidence||['unknown','conflict'].includes(actual.editionStatus))){
   reason='Changed or unresolved recording-version binding.';
  }
  return {...row,reason,actual};
 });
}
function playlistFixtureBytes(name,resolved,source,format){
 if(!resolved.length||resolved.some(row=>row.reason))throw Error('Resolve every source reference before exporting.');
 if(format==='m3u8')return '#EXTM3U\n'+resolved.map(row=>row.actual.path).join('\n')+'\n';
 if(format!=='xml')throw Error('Unsupported fixture format.');
 const output=document.implementation.createDocument(null,'DJ_PLAYLISTS'),root=output.documentElement;
 root.setAttribute('Version','1.0.0');
 const add=(parent,type,attrs)=>{
  const node=output.createElement(type);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
  parent.append(node);
  return node;
 };
 const product=[...source.doc.documentElement.children].find(node=>node.localName==='PRODUCT');
 if(product)root.append(output.importNode(product,true));
 const collection=add(root,'COLLECTION',{Entries:new Set(resolved.map(row=>row.id)).size});
 const copied=new Set();
 for(const row of resolved){
  if(copied.has(row.id))continue;
  copied.add(row.id);
  collection.append(output.importNode(row.actual.node,true));
 }
 const tree=add(root,'PLAYLISTS',{}),folder=add(tree,'NODE',{Type:0,Name:'ROOT',Count:1});
 const playlistNode=add(folder,'NODE',{Type:1,Name:name,KeyType:0,Entries:resolved.length});
 for(const row of resolved)add(playlistNode,'TRACK',{Key:row.id});
 return '<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(output)+'\n';
}

function initializeFixtureExport(root,opener){
 root.insertAdjacentHTML('beforeend',`<dialog id="fixtureExport" class="editor-dialog" aria-labelledby="fixtureExportTitle">
 <header><h2 id="fixtureExportTitle">Rekordbox export fixture preview</h2><button class="button" type="button" data-fixture-close>Done</button></header>
 <p>Only the synthetic review fixture can produce a download. Native Rekordbox compatibility has not been qualified.</p>
 <button type="button" id="fixtureArm">Capture source evidence on the next fixture collection import</button>
 <label for="fixtureMode">Export from</label><select id="fixtureMode"><option value="finalized">Current finalized set</option><option value="revision">Current playlist preview revision</option></select>
 <label for="fixtureSource">Select the original fixture XML</label><input id="fixtureSource" type="file" accept=".xml,text/xml,application/xml">
 <label for="fixtureName">Playlist name</label><input id="fixtureName" maxlength="80" value="Synthetic review playlist">
 <label for="fixtureFormat">Format</label><select id="fixtureFormat"><option value="xml">Rekordbox XML fixture</option><option value="m3u8">M3U8 fixture</option></select>
 <p id="fixtureLimit"></p><p id="fixtureStatus" role="status"></p>
 <label><input type="checkbox" id="fixtureShowPaths"> Show synthetic media paths</label>
 <button type="button" id="fixtureReview">Verify exact order and bindings</button>
 <button type="button" id="fixtureDownload" disabled>Download synthetic fixture</button><ol id="fixtureRows"></ol>
 </dialog>`);
 const get=id=>root.querySelector('#'+id), dialog=get('fixtureExport');
 const report=message=>{get('fixtureStatus').textContent=message;};
 const bindingTokens=new WeakMap();
 let armed=false,importSerial=0,captured=null,fileSerial=0,source=null,receipt=null;
 const revokePreview=()=>{receipt=null;get('fixtureDownload').disabled=true;get('fixtureRows').replaceChildren();};
 get('fixtureArm').addEventListener('click',()=>{
  armed=true;
  report('The next collection import can capture an exact synthetic fixture binding in this tab.');
 });
 takeFixtureImportRequest=()=>{
  const requested=armed;
  armed=false;
  return requested;
 };
 captureFixtureImport=async(file,requested,catalog)=>{
  const serial=++importSerial;
  captured=null;
  if(!requested)return;
  try{
   const previous=await fixtureExportSource(file);
   if(serial!==importSerial||library!==catalog)return;
   const token={};
   bindingTokens.set(catalog,token);
   captured={token,scope:collectionScope(),revision:libraryInfo.revision,digest:previous.digest,
    evidence:new Map(catalog.map(track=>[track.id,{evidence:fixtureRecordingEvidence(track),location:previous.byId.get(track.id)?.location}]))};
   report('The active fixture import has independent runtime source evidence.');
  }catch(error){
   if(serial===importSerial)report(error.message);
  }
 };
 opener.addEventListener('click',()=>dialog.showModal());
 dialog.querySelector('[data-fixture-close]').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{if(opener.getClientRects().length)opener.focus({preventScroll:true});});
 get('fixtureSource').addEventListener('change',async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(!file)return;
  const serial=++fileSerial;
  source=null;revokePreview();report('Verifying the exact source file…');
  try{
   const next=await fixtureExportSource(file);
   if(serial!==fileSerial)return;
   source=next;
   report('Source verified. Review the working order before downloading.');
  }catch(error){if(serial===fileSerial)report(error.message);}
 });
 function readSelection(){
  if(get('fixtureMode').value==='finalized'){
   if(!captured||bindingTokens.get(library)!==captured.token||captured.scope!==collectionScope()||
      captured.revision!==libraryInfo.revision||captured.digest!==source.digest){
    throw Error('Missing or stale working-set source binding. Arm capture, then import the original fixture as the active collection.');
   }
   return playlist.map((track,i)=>{
    const id=String(track.id), binding=captured.evidence.get(id);
    return {id,occurrence:'set:'+i,location:binding?.location??null,evidence:fixtureRecordingEvidence(track),
     refusal:!binding||track.sourceId!==id||track.collectionId!==captured.scope||binding.evidence!==fixtureRecordingEvidence(track)
      ?'Working-set recording evidence has changed. Review the collection and source.':''};
   });
  }
  const active=readPlaylistRevision?.();
  if(!active||active.sourceSha256!==source.digest)throw Error('No current revision bound to this source. Open the original fixture in Playlist preview first.');
  return active.entries.map(row=>{
   const item=row.track;
   if(row.state!=='resolved'||!item)return {id:null,occurrence:row.occurrenceId,refusal:'Original source occurrence is '+row.state+'.'};
   const track={id:item.id,title:item.title,artist:item.artist,seconds:readRekordboxNumber(item.totalTime,'TotalTime',1),kind:item.kind??''};
   if(item.remixer!==null||item.mix!==null)track.versionEvidence={version:1,source:'rekordbox-xml',remixer:item.remixer,mix:item.mix};
   return {id:item.id,occurrence:row.occurrenceId,evidence:fixtureRecordingEvidence(track),location:item.location};
  });
 }
 function currentPreview(){
  if(!source)throw Error('Select the exact authorized fixture XML first.');
  const rawName=get('fixtureName').value,format=get('fixtureFormat').value,mode=get('fixtureMode').value;
  // The Unicode flag treats a valid surrogate pair as one allowed XML code point.
  if(format==='xml'&&/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u.test(rawName)){
   throw Error('Remove the invalid character from the XML playlist name, then verify the preview again.');
  }
  const name=rawName.trim();
  if(!name||name.length>80||/[\x00-\x1f\x7f]/.test(name))throw Error('Enter a valid playlist name.');
  const rows=playlistFixtureDecision(readSelection(),source);
  return {rows,name,format,mode,signature:JSON.stringify([source.digest,name,format,mode,
   rows.map(row=>[row.occurrence,row.id,row.evidence,row.location,row.reason])])};
 }
 function drawPreview(){
  revokePreview();
  try{
   const next=currentPreview(),blocked=next.rows.filter(row=>row.reason).length;
   receipt=next.signature;
   get('fixtureStatus').textContent=next.name+' · '+next.rows.length+' ordered tracks · '+(next.rows.length-blocked)+' resolved · '+blocked+' blocked · '+next.format.toUpperCase();
   get('fixtureDownload').disabled=!next.rows.length||!!blocked;
   const show=get('fixtureShowPaths').checked, list=get('fixtureRows');
   for(const row of next.rows){
    const item=document.createElement('li');
    item.textContent=(row.id?'Source TrackID '+row.id:'Unresolved occurrence')+' · '+(row.reason||'Resolved')+
     (show&&row.actual?.path?' · '+row.actual.path:'');
    list.append(item);
   }
  }catch(error){report(error.message);}
 }
 function explain(){
  get('fixtureLimit').textContent=get('fixtureFormat').value==='m3u8'
   ?'M3U8 lists local paths, without embedded TrackIDs, cues, beatgrids or analysis.'
   :'XML copies fixture nodes for inspection. Native import safety, cue and beatgrid behavior are unverified.';
 }
 for(const id of ['fixtureMode','fixtureName','fixtureFormat'])get(id).addEventListener('input',()=>{revokePreview();explain();});
 get('fixtureShowPaths').addEventListener('change',drawPreview);
 get('fixtureReview').addEventListener('click',drawPreview);
 get('fixtureDownload').addEventListener('click',()=>{
  try{
   const next=currentPreview();
   if(!receipt||receipt!==next.signature)throw Error('Working order or source changed. Verify the new preview before downloading.');
   const content=playlistFixtureBytes(next.name,next.rows,source,next.format);
   const url=URL.createObjectURL(new Blob([content],{type:next.format==='xml'?'application/xml':'application/vnd.apple.mpegurl'}));
   const anchor=document.createElement('a');
   anchor.href=url;anchor.download='synthetic-playlist.'+next.format;anchor.click();
   setTimeout(()=>URL.revokeObjectURL(url),0);
  }catch(error){revokePreview();report(error.message);}
 });
 explain();
}
