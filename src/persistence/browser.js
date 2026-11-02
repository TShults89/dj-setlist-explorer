function openLibraryDatabase(){
 return new Promise((resolve,reject)=>{
  if(!('indexedDB' in window))return reject(Error('IndexedDB unavailable'));
  let settled=false;
  const timer=setTimeout(()=>{settled=true;reject(Error('Library cache timed out.'));},5000);
  const req=indexedDB.open(LIBRARY_DB_NAME,1);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(LIBRARY_STORE))req.result.createObjectStore(LIBRARY_STORE)};
  req.onsuccess=()=>{clearTimeout(timer);if(settled)req.result.close();else{settled=true;resolve(req.result);}};
  req.onerror=req.onblocked=()=>{clearTimeout(timer);settled=true;reject(req.error||Error('Browser database unavailable or blocked'));};
 });
}
async function storeCurrentLibrary(){
 const payload={library,info:libraryInfo};
 const db=await openLibraryDatabase();
 try{
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(LIBRARY_STORE,'readwrite');
   const timer=setTimeout(()=>{try{tx.abort();}catch{}reject(Error('Library cache transaction timed out.'));},5000);
   tx.objectStore(LIBRARY_STORE).put(payload,'current');
   tx.oncomplete=()=>{clearTimeout(timer);resolve();};tx.onerror=()=>{clearTimeout(timer);reject(tx.error||Error('Unable to save library'));};
   tx.onabort=()=>{clearTimeout(timer);reject(tx.error||Error('Library storage cancelled'));};
  });
 }finally{db.close();}
}
async function restoreStoredLibrary(){
 try{
  const db=await openLibraryDatabase();
  let stored;
  try{stored=await new Promise((resolve,reject)=>{
   const tx=db.transaction(LIBRARY_STORE,'readonly');const r=tx.objectStore(LIBRARY_STORE).get('current');
   r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });}finally{db.close();}
  if(stored&&Array.isArray(stored.library)&&stored.library.length){
    const st=stored.info&&stored.info.importedAt?Date.parse(stored.info.importedAt):0;
    const embedded=libraryInfo&&libraryInfo.importedAt?Date.parse(libraryInfo.importedAt):0;
    // A saved HTML snapshot has a deliberately embedded library. Never overwrite it
    // with unrelated browser cache data, even when that cache has a newer timestamp.
    const isPortableSnapshot=Boolean(EMBEDDED_LIBRARY_INFO&&EMBEDDED_LIBRARY_INFO.importedAt);
    if(!isPortableSnapshot&&!userImportStarted&&!libraryChangedThisSession&&st>embedded){
     applyLibrary(stored.library,stored.info,false);
     importNotice('Restored a more recently imported XML from this browser: '+(stored.info?.name||'unknown source')+'. The active library audit above shows exactly what is loaded. Save updated HTML for a portable copy.','success');
    }
  }
 }catch{/* IndexedDB may be disabled for local HTML; snapshot download always works. */}
}
