// Append-only, verified checkpoints. No musical state is read from storage unless
// the user explicitly resumes. The portable version-1 payload remains unchanged.
const RECOVERY_DB='dj_setlist_recovery_v1',RECOVERY_STORE='checkpoints',RECOVERY_LIMIT=5,RECOVERY_TIMEOUT=5000;
let recoveryWriteQueue=Promise.resolve();
function recoveryWorkspace(href=globalThis.location?.href||'standalone'){return String(href).split('#')[0].split('?')[0];}
function recoveryGroup(workspace,scope){return JSON.stringify([workspace,scope]);}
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
 if(!payload.session||record.scope!==await recoveryStoreScope(payload.library)||record.group!==recoveryGroup(record.workspace,record.scope))throw Error('Recovery checkpoint collection mismatch.');
 return {record,payload};
}
function storeRecoveryPayload(payload,reason='automatic'){
 const work=recoveryWriteQueue.then(()=>performStoreRecovery(payload,reason));recoveryWriteQueue=work.catch(()=>{});return work;
}
async function performStoreRecovery(payload,reason){
 const sealed=await sealSessionPayload(payload),text=encodeSessionPayload(sealed);await verifySessionIntegrity(parseSessionPayload(text));
 const workspace=recoveryWorkspace(),scope=await recoveryStoreScope(sealed.library),group=recoveryGroup(workspace,scope);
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
   const scan=store.index('group').getAll(group);scan.onsuccess=()=>{
    const rows=scan.result.sort((a,b)=>b.id-a.id),verified=rows.filter(r=>r.verified===true),keep=new Set(verified.slice(0,RECOVERY_LIMIT).map(r=>r.id));
    // Another tab can be verifying its own staged record. Keep fresh stages;
    // only clean abandoned ones after the bounded operations have expired.
    for(const row of rows)if(row.verified===true?!keep.has(row.id):row.savedAt<Date.now()-60000)store.delete(row.id);
    done(id);
   };
  };
 });
 const final=await readRecoveryRecord(id);await validateRecoveryRecord(final);
 if(final.text!==text)throw Error('Recovery checkpoint could not be verified after commit.');
 return {id,digest:sealed.integrity,savedAt:final.savedAt};
}
async function listRecoveryCheckpoints(){
 const rows=await recoveryTransaction('readonly',(store,done)=>{const r=store.getAll();r.onsuccess=()=>done(r.result);});
 const valid=[];let invalid=0,pending=0;
 for(const record of rows.sort((a,b)=>(Number(b?.id)||0)-(Number(a?.id)||0))){
  if(!record||typeof record!=='object'){invalid++;continue;}
  if(record.verified!==true){pending++;continue;}
  try{valid.push(await validateRecoveryRecord(record));}catch{invalid++;}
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
