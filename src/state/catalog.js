

// === Rekordbox XML library replacement (no changes to Rekordbox or device files) ===
let libraryInfo={...EMBEDDED_LIBRARY_INFO},undoState=null;
let importBusy=false;
let libraryChangedThisSession=false, userImportStarted=false;
function catalogFingerprint(items){
 let hash=2166136261>>>0;
 for(const t of items){
  const value=JSON.stringify(Object.keys(t).sort().map(k=>[k,t[k]]));
  for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619);}
 }
 return (hash>>>0).toString(16).toUpperCase().padStart(8,'0');
}
function catalogStats(items){
 return {count:items.length,apple:items.filter(t=>t.stream).length,local:items.filter(t=>!t.stream).length,fingerprint:catalogFingerprint(items)};
}

const LIBRARY_DB_NAME='dj_setlist_explorer_imported_library_v1';
const LIBRARY_STORE='library';
function updateLibraryImportStatus(){
 const name=libraryInfo&&libraryInfo.name?libraryInfo.name:'Embedded Rekordbox XML';
 const when=libraryInfo&&libraryInfo.importedAt?' · Imported '+new Date(libraryInfo.importedAt).toLocaleString():'';
 document.getElementById('libraryImportCount').textContent=library.length.toLocaleString()+' indexed entries';
 document.getElementById('libraryImportOrigin').textContent='Active XML source: '+name+when;
 const stats=catalogStats(library);
 document.getElementById('libraryAuditNumbers').textContent=stats.count.toLocaleString()+' total · '+stats.local.toLocaleString()+' local references · '+stats.apple.toLocaleString()+' Apple Music references';
 document.getElementById('libraryAuditSignature').textContent='Catalog signature: '+stats.fingerprint+' · This fingerprint changes when the indexed track catalog changes.';
 const originalCatalog=!libraryInfo?.importedAt&&!libraryInfo?.filteredSnapshot;
 const sourceTitle=String(name);
 const sourceMessage=originalCatalog
  ? '<strong style="color:#ffcf85">No imported catalog selected</strong>'
  : '<strong style="color:#8af1c8">Active XML catalog</strong>';
 const sourceBanner=document.getElementById('browserSourceBanner');
 if(sourceBanner){
   sourceBanner.innerHTML=sourceMessage+' · <b>'+escapeHTML(sourceTitle)+'</b> · '+stats.count.toLocaleString()+' entries · <b>'+stats.apple.toLocaleString()+' Apple Music references</b>'
    +(originalCatalog?'<div style="color:#ffcf85">Import your XML above, verify the count, and save an updated HTML.</div>':'<div style="color:#b1c0d0">Active library signature: '+stats.fingerprint+'. This is the catalog used by search and set generation.</div>');
 }
 document.getElementById('libraryAuditWarning').textContent=originalCatalog
  ? 'Import your Rekordbox XML and save updated HTML to retain it.'
  : (stats.apple
   ? 'The currently imported/saved catalog includes '+stats.apple.toLocaleString()+' Apple Music references. Inspect the selected XML if you expected zero.'
   : 'Verified: zero Apple Music references in this ACTIVE imported/saved library.');
}
function importNotice(text,kind=''){
 const el=document.getElementById('libraryImportMessage');el.textContent=text;el.className='import-notice'+(kind?' '+kind:'');
}

function canonicalCatalog(items){
 return JSON.stringify(items.map(t=>Object.keys(t).filter(k=>!['collectionId','sourceId'].includes(k)).sort().map(k=>[k,t[k]])));
}
async function catalogRevision(items){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonicalCatalog(items)));
 return 'v1-sha256-'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
