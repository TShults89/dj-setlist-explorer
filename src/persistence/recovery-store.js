// Append-only, verified checkpoints. No musical state is read from storage unless
// the user explicitly resumes. Older writers must not prune newer payloads.
const RECOVERY_DB='dj_setlist_recovery_v1',RECOVERY_STORE='checkpoints',RECOVERY_LIMIT=5,RECOVERY_TIMEOUT=5000;
let recoveryWriteQueue=Promise.resolve();
function recoveryWorkspace(href=globalThis.location?.href||'standalone'){return String(href).split('#')[0].split('?')[0];}
function recoveryGroup(workspace,scope,version=1){return JSON.stringify(version===1?[workspace,scope]:[workspace,scope,'session-v'+version]);}
async function recoveryStoreScope(items){return items[0]?.collectionId||'legacy-'+await catalogRevision(items);}
function openRecoveryDatabase(){
 return new Promise((resolve,reject)=>{
  let request,settled=false;
  const timer=setTimeout(()=>finish(Error('Browser recovery database timed out or is blocked.')),RECOVERY_TIMEOUT);
  function finish(error,db){if(settled){db?.close();return;}settled=true;clearTimeout(timer);error?reject(error):resolve(db);}
  try{
   request=indexedDB.open(RECOVERY_DB,1);
   request.onupgradeneeded=()=>{const store=request.result.createObjectStore(RECOVERY_STORE,{keyPath:'id',autoIncrement:true});store.createIndex('group','group');};
   request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();finish(null,request.result);};
   request.onerror=()=>finish(request.error||Error('IndexedDB is unavailable.'));
   request.onblocked=()=>finish(Error('Recovery storage is blocked by another app window.'));
  }catch(error){finish(error);}
 });
}
async function recoveryTransaction(mode,action){
 const db=await openRecoveryDatabase();
 try{return await new Promise((resolve,reject)=>{
  let tx,result,failure;
  try{tx=mode==='readwrite'?db.transaction(RECOVERY_STORE,mode,{durability:'strict'}):db.transaction(RECOVERY_STORE,mode);}
  catch(error){if(!(error instanceof TypeError))return reject(error);try{tx=db.transaction(RECOVERY_STORE,mode);}catch(e){return reject(e);}}
  const timer=setTimeout(()=>{failure=Error('Recovery storage transaction timed out.');try{tx.abort();}catch{}reject(failure);},RECOVERY_TIMEOUT);
  tx.oncomplete=()=>{clearTimeout(timer);resolve(result);};
  tx.onabort=tx.onerror=()=>{clearTimeout(timer);reject(failure||tx.error||Error('Recovery storage transaction was cancelled.'));};
  try{action(tx.objectStore(RECOVERY_STORE),value=>result=value,error=>{failure=error;tx.abort();});}catch(error){failure=error;try{tx.abort();}catch{}clearTimeout(timer);reject(error);}
 });}finally{db.close();}
}
async function readRecoveryRecord(id){return recoveryTransaction('readonly',(store,done)=>{const r=store.get(id);r.onsuccess=()=>done(r.result);});}
async function validateRecoveryRecord(record,staged=false){
 if(!record||record.schema!==1||(!staged&&record.verified!==true)||typeof record.verified!=='boolean'||!Number.isSafeInteger(record.id)||record.id<1||typeof record.workspace!=='string'||record.workspace.length>16384||!Number.isFinite(record.savedAt)||!Number.isFinite(new Date(record.savedAt).getTime()))throw Error('Invalid recovery checkpoint.');
 const payload=parseSessionPayload(record.text);await verifySessionIntegrity(payload);
 if(!payload.session||record.scope!==await recoveryStoreScope(payload.library)||record.group!==recoveryGroup(record.workspace,record.scope,payload.version))throw Error('Recovery checkpoint collection mismatch or format mismatch.');
 return {record,payload};
}
function sameRecoveryRecord(current,checked){
 return !!current&&['id','schema','workspace','scope','group','verified','savedAt','text'].every(key=>current[key]===checked[key]);
}
async function pruneRecoveryCheckpoints(final){
 const {group}=final;
 const keys=await recoveryTransaction('readonly',(store,done)=>{
  const request=store.index('group').getAllKeys(group);
  request.onsuccess=()=>done(request.result);
 });
 const retained=[];
 // Web Crypto runs outside the write transaction. Keep at most five exact
 // stored records so deletion can confirm them, without their decoded payloads.
 for(let index=keys.length-1;index>0;index--){
  if(retained.length+index<RECOVERY_LIMIT)break; // Leave a key eligible for deletion.
  const row=await readRecoveryRecord(keys[index]);
  if(row?.group!==group||row.verified!==true)continue;
  if(!sameRecoveryRecord(row,final)){
   try{await validateRecoveryRecord(row);}catch{continue;}
  }
  retained.push(row);
  if(retained.length===RECOVERY_LIMIT)break;
 }
 const cutoff=retained.length===RECOVERY_LIMIT?retained.at(-1).id:0;
 const expiredBefore=Date.now()-60000;
 await recoveryTransaction('readwrite',(store,done,abort)=>{
  function prune(){
   const scan=store.index('group').openCursor(group,'prev');
   scan.onsuccess=()=>{
    const cursor=scan.result;
    if(!cursor){done();return;}
    const row=cursor.value;
    if(row.verified===true?cursor.primaryKey<cutoff:row.savedAt<expiredBefore)cursor.delete();
    cursor.continue();
   };
  }
  if(!cutoff){prune();return;}
  // Another tab could have changed a retained row since validation. Recheck all
  // five in the same write transaction as deletion, which excludes other writers.
  let confirmed=0;
  for(const checked of retained){
   const request=store.get(checked.id);
   request.onsuccess=()=>{
    if(!sameRecoveryRecord(request.result,checked))return abort(Error('Recovery checkpoints changed before cleanup.'));
    if(++confirmed===retained.length)prune();
   };
  }
 });
}
function storeRecoveryPayload(payload,reason='automatic',onProtected){
 const work=recoveryWriteQueue.then(()=>performStoreRecovery(payload,reason,onProtected));recoveryWriteQueue=work.catch(()=>{});return work;
}
async function performStoreRecovery(payload,reason,onProtected){
 const sealed=await sealSessionPayload(payload),text=encodeSessionPayload(sealed);await verifySessionIntegrity(parseSessionPayload(text));
 const workspace=recoveryWorkspace(),scope=await recoveryStoreScope(sealed.library),group=recoveryGroup(workspace,scope,sealed.version);
 const record={schema:1,workspace,scope,group,savedAt:Date.now(),reason,text,verified:false};
 // Stage without deleting anything. Interrupted/unreadable writes never prune
 // the previous known-good checkpoints.
 const id=await recoveryTransaction('readwrite',(store,done)=>{const r=store.add(record);r.onsuccess=()=>done(r.result);});
 const staged=await readRecoveryRecord(id);await validateRecoveryRecord(staged,true);
 if(staged.text!==text)throw Error('Recovery read-back did not match the session written.');
 await recoveryTransaction('readwrite',(store,done,abort)=>{
  const get=store.get(id);get.onsuccess=()=>{
   const candidate=get.result;if(!candidate||candidate.text!==text||candidate.group!==group)return abort(Error('Recovery checkpoint changed before verification.'));
   store.put({...candidate,verified:true});
   done(id);
  };
 });
 const final=await readRecoveryRecord(id);await validateRecoveryRecord(final);
 if(final.text!==text)throw Error('Recovery checkpoint could not be verified after commit.');
 // Read-back must succeed before any older known-good checkpoints are removed.
 let cleanupPending=false;
 try{await pruneRecoveryCheckpoints(final);}catch{cleanupPending=true;}
 let restored=false;
 try{
  await recoveryTransaction('readonly',(store,done,abort)=>{
   const request=store.get(id);
   request.onsuccess=()=>{
    try{
     if(!sameRecoveryRecord(request.result,final))throw Error('Recovery checkpoint changed or expired during save. Retry the save.');
     // Resume swaps synchronously while this transaction still excludes pruning.
     if(onProtected){onProtected();restored=true;}
     done();
    }catch(error){abort(error);}
   };
  });
 }catch(error){
  // A later read-only abort cannot undo a completed in-memory Resume.
  if(!restored)throw error;
 }
 return {id,digest:sealed.integrity,savedAt:final.savedAt,cleanupPending};
}
// Validate a bounded batch at a time. The recovery chooser keeps compact
// metadata; choosing Resume always reads and verifies the selected row again.
async function listRecoveryCheckpoints({summaries=false,active=library}={}){
 const valid=[];let invalid=0,pending=0;
 let upper=null;
 while(true){
  const rows=await recoveryTransaction('readonly',(store,done)=>{
   const batch=[],req=store.openCursor(upper===null?null:IDBKeyRange.upperBound(upper,true),'prev');
   req.onsuccess=()=>{
    const cursor=req.result;
    if(!cursor){done(batch);return;}
    batch.push({key:cursor.primaryKey,record:cursor.value});
    if(batch.length===4)done(batch);else cursor.continue();
   };
  });
  if(!rows.length)break;
  upper=rows[rows.length-1].key;
  for(const {record} of rows){
   if(!record||typeof record!=='object'){invalid++;continue;}
   if(record.verified!==true){pending++;continue;}
   try{
    const entry=await validateRecoveryRecord(record);
    valid.push(summaries?{record:{id:record.id,workspace:record.workspace,savedAt:record.savedAt,reason:record.reason},
     name:record.reason==='before-new-set'?entry.payload.session.frame.cfg.setName||'Untitled set':entry.payload.info.name,
     count:entry.payload.library.length,match:recoveryCompatibility(entry.payload,active)}:entry);
   }catch{invalid++;}
  }
  if(rows.length<4)break;
 }
 return {valid,invalid,pending};
}
function recoveryCompatibility(payload,active=library){
 if(!active.length)return {compatible:true,replaceCatalog:true};
 if(collectionScope(payload.library)!==collectionScope(active))return {compatible:false,reason:'Different collection — start from a clean HTML to resume it separately.'};
 if((!payload.library[0]?.collectionId||!active[0]?.collectionId)&&canonicalCatalog(payload.library)!==canonicalCatalog(active))return {compatible:false,reason:'Legacy collection identity is uncertain. Resume it in a clean HTML separately.'};
 try{
  const history=historyReferences(payload.session.history,payload.library);
  reconcileReferences(payload.library,active,{...payload.session.frame.cfg,savedPlaylist:[...new Set([...payload.session.frame.playlist,...history])]});
  return {compatible:true,replaceCatalog:false};
 }catch(error){return {compatible:false,reason:'Conflicts with the active XML: '+error.message};}
}
