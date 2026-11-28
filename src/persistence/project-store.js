// The head, revision and immutable catalog records publish in one transaction.
const PROJECT_DB='dj_setlist_projects_v1';
const PROJECT_STORES=['projects','revisions','catalogs'];
const PROJECT_AUTOMATIC_LIMIT=5,PROJECT_EXPLICIT_LIMIT=12,PROJECT_TIMEOUT=8000;

function openProjectDatabase(){
 return new Promise((resolve,reject)=>{
  let settled=false;
  const timer=setTimeout(()=>finish(Error('Project storage timed out.')),PROJECT_TIMEOUT);
  function finish(error,db){
   if(settled){db?.close();return;}
   settled=true;clearTimeout(timer);
   if(error)reject(error);else resolve(db);
  }
  try{
   const request=indexedDB.open(PROJECT_DB,1);
   request.onupgradeneeded=()=>{for(const name of PROJECT_STORES)request.result.createObjectStore(name);};
   request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();finish(null,request.result);};
   request.onerror=()=>finish(request.error||Error('Project storage is unavailable.'));
   request.onblocked=()=>finish(Error('Project storage is blocked by another window.'));
  }catch(error){finish(error);}
 });
}

async function projectTransaction(mode,action){
 const db=await openProjectDatabase();
 try{
  return await new Promise((resolve,reject)=>{
   let tx,result,failure;
   try{tx=mode==='readwrite'?db.transaction(PROJECT_STORES,mode,{durability:'strict'}):db.transaction(PROJECT_STORES,mode);}
   catch(error){if(!(error instanceof TypeError))throw error;tx=db.transaction(PROJECT_STORES,mode);}
   const timer=setTimeout(()=>abort(Error('Project storage transaction timed out.')),PROJECT_TIMEOUT);
   function abort(error){failure=error;try{tx.abort();}catch{clearTimeout(timer);reject(error);}}
   tx.oncomplete=()=>{clearTimeout(timer);resolve(result);};
   tx.onabort=()=>{clearTimeout(timer);reject(failure||tx.error||Error('Project storage transaction was interrupted.'));};
   const stores=Object.fromEntries(PROJECT_STORES.map(name=>[name,tx.objectStore(name)]));
   try{action(stores,value=>result=value,abort);}catch(error){abort(error);}
  });
 }finally{db.close();}
}
const projectId=()=>crypto.randomUUID();

function validateProjectHead(head){
 const validId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
 const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
 const version=v=>v&&validId(v.id)&&hash(v.integrity)&&Array.isArray(v.catalogs)&&v.catalogs.length>=1&&v.catalogs.length<=2&&v.catalogs.every(hash)&&
  Number.isFinite(v.savedAt)&&v.savedAt>=0&&v.savedAt<=8640000000000000&&Number.isFinite(v.duration)&&Number.isInteger(v.tracks)&&v.tracks>=0&&v.tracks<=120&&
  ['automatic','saved','checkpoint','before restore'].includes(v.kind)&&
  (v.collection==null||typeof v.collection.scope==='string'&&/^[a-zA-Z0-9-]{1,128}$/.test(v.collection.scope)&&
   Number.isFinite(v.collection.importedAt)&&/^v1-sha256-[a-f0-9]{64}$/.test(v.collection.revision));
 if(!head||![1,2].includes(head.schema)||!validId(head.id)||!validId(head.token)||projectName(head.name)!==head.name||
    !version(head.current)||!Array.isArray(head.versions)||head.versions.length>PROJECT_AUTOMATIC_LIMIT+PROJECT_EXPLICIT_LIMIT||!head.versions.every(version)||
    !Number.isFinite(head.modifiedAt)||head.modifiedAt<0||head.modifiedAt>8640000000000000||
    new Set([head.current.id,...head.versions.map(v=>v.id)]).size!==head.versions.length+1)throw Error('Saved project metadata is damaged.');
 return head;
}

async function listProjects(){
 const rows=await projectTransaction('readonly',(stores,done)=>{const req=stores.projects.getAll();req.onsuccess=()=>done(req.result);});
 const projects=[];let damaged=0;
 for(const row of rows){try{projects.push(validateProjectHead(row));}catch{damaged++;}}
 return {projects:projects.sort((a,b)=>b.modifiedAt-a.modifiedAt||a.name.localeCompare(b.name)),damaged};
}
async function readProject(id,versionId=null){
 const result=await projectTransaction('readonly',(stores,done,abort)=>{
  const request=stores.projects.get(id);
  request.onsuccess=()=>{
   try{
    if(!request.result)throw Error('This saved set no longer exists.');
    const head=validateProjectHead(request.result);
    if(head.id!==id)throw Error('Saved project identity mismatch.');
    const summary=versionId?head.versions.find(version=>version.id===versionId):head.current;
    if(!summary)throw Error('This version is no longer available.');
    const entry=stores.revisions.get(summary.id),catalogs=new Map();
    entry.onsuccess=()=>{
     for(const key of summary.catalogs){
      const catalog=stores.catalogs.get(key);
      catalog.onsuccess=()=>catalogs.set(key,catalog.result);
     }
     done({head,summary,record:entry.result,catalogs});
    };
   }catch(error){abort(error);}
  };
 });
 return {...result,payload:await unpackProjectRevision(result.record,result.catalogs,result.summary)};
}

async function findNewerProjectCatalog(payload,excludedProject){
 const scope=payload.library[0]?.collectionId,oldDate=Date.parse(payload.info.importedAt);
 if(!scope||!payload.info.revision||!Number.isFinite(oldDate))return null;
 const {projects}=await listProjects();
 const candidates=[];
 for(const head of projects){
  if(head.id===excludedProject)continue;
  for(const summary of [head.current,...head.versions]){
   if(summary.savedAt<oldDate)continue;
   let collection=summary.collection;
   if(collection===undefined&&summary===head.current){
    // Older IndexedDB heads have no collection hint. Inspect just their
    // packed session info; full catalog verification is deferred until chosen.
    try{
     const packed=await projectTransaction('readonly',(stores,done)=>{
      const r=stores.revisions.get(summary.id);r.onsuccess=()=>done(r.result);
     });
     const info=JSON.parse(packed.text).info;
     collection={scope:info.collectionId,importedAt:Date.parse(info.importedAt),revision:info.revision};
    }catch{continue;}
   }
   if(collection?.scope===scope&&collection.revision!==payload.info.revision&&collection.importedAt>oldDate)
    candidates.push({head,summary,importedAt:collection.importedAt});
  }
 }
 for(const {head,summary,importedAt} of candidates.sort((a,b)=>b.importedAt-a.importedAt)){
  try{
   const {payload:other}=await readProject(head.id,summary===head.current?null:summary.id);
   if(other.library[0]?.collectionId===scope&&other.info.revision!==payload.info.revision&&Date.parse(other.info.importedAt)===importedAt&&
      await catalogRevision(other.library)===other.info.revision)return {head,payload:other};
  }catch{}
 }
 return null;
}

function pruneProjectCatalogs(stores){
 const heads=stores.projects.getAll();
 heads.onsuccess=()=>{
  const used=new Set();
  for(const row of heads.result){
   // Leave catalog records alone if a damaged project cannot declare its references.
   try{validateProjectHead(row);}catch{return;}
   for(const version of [row.current,...row.versions])for(const key of version.catalogs)used.add(key);
  }
  const keys=stores.catalogs.getAllKeys();
  keys.onsuccess=()=>{for(const key of keys.result)if(!used.has(key))stores.catalogs.delete(key);};
 };
}
function changeProjectHead(expected,mutate){
 return projectTransaction('readwrite',(stores,done,abort)=>{
  const req=stores.projects.get(expected.id);
  req.onsuccess=()=>{
   try{
    const existing=req.result;
    if(expected.token===null?existing!==undefined:!existing||existing.token!==expected.token)throw Error('This set changed in another window. Reopen it or save your work as a new set.');
    if(existing&&validateProjectHead(existing).id!==expected.id)throw Error('Saved project identity mismatch.');
    done(mutate(stores,existing,abort));
   }catch(error){abort(error);}
  };
 });
}
const PROJECT_RETENTION_CHECK_LIMIT=90000000;
function projectHistoryCandidates(head,restoring){
 return head?[{...head.current,kind:restoring?'before restore':head.current.kind},...head.versions]:[];
}
function limitedProjectHistory(previous){
 let automatic=0,explicit=0;
 return previous.filter(v=>v.kind==='automatic'?++automatic<=PROJECT_AUTOMATIC_LIMIT:++explicit<=PROJECT_EXPLICIT_LIMIT);
}
async function planProjectRetention(expected,restoring,prepared){
 const snapshot=await projectTransaction('readonly',(stores,done,abort)=>{
  const request=stores.projects.get(expected.id);
  request.onsuccess=()=>{
   try{
    const head=request.result;
    if(expected.token===null?head!==undefined:!head||head.token!==expected.token)throw Error('This set changed in another window. Reopen it or save your work as a new set.');
    if(head&&validateProjectHead(head).id!==expected.id)throw Error('Saved project identity mismatch.');
    const previous=projectHistoryCandidates(head,restoring);
    const snapshot={head,previous,records:new Map(),catalogs:new Map(),pruning:limitedProjectHistory(previous).length!==previous.length};
    if(!snapshot.pruning){done(snapshot);return;}
    // Read one cell at a time. Bound the validation working set and fail closed
    // rather than grow history or allocate unbounded old catalog snapshots.
    let size=0,index=0;
    function account(value){size+=typeof value==='string'?value.length:0;if(size>PROJECT_RETENTION_CHECK_LIMIT)throw Error('Project history verification is too large. Use Save As or export a backup before retrying.');}
    function next(){
     if(index===previous.length){done(snapshot);return;}
     const summary=previous[index++],record=stores.revisions.get(summary.id);
     record.onsuccess=()=>{
      try{
       account(record.result?.text);snapshot.records.set(summary.id,record.result);
       const keys=summary.catalogs.filter(key=>!snapshot.catalogs.has(key));
       function catalog(){
        if(!keys.length){next();return;}
        const key=keys.shift(),read=stores.catalogs.get(key);
        read.onsuccess=()=>{try{account(read.result);snapshot.catalogs.set(key,read.result);catalog();}catch(error){abort(error);}};
       }
       catalog();
      }catch(error){abort(error);}
     };
    }
    next();
   }catch(error){abort(error);}
  };
 });
 if(!snapshot.pruning)return {...snapshot,versions:snapshot.previous};
 const valid=[];
 for(const summary of snapshot.previous){
  // New verified catalog text will be repaired atomically with the publication.
  // Never borrow an undeclared catalog from another historical revision.
  const catalogs=new Map(summary.catalogs.map(key=>[key,prepared.catalogs.has(key)?prepared.catalogs.get(key):snapshot.catalogs.get(key)]));
  try{await unpackProjectRevision(snapshot.records.get(summary.id),catalogs,summary);valid.push(summary);}
  catch(error){if(!(error instanceof ProjectRevisionDataError))throw Error('Could not verify project history. Save cancelled; retry or use Save As. '+error.message);}
 }
 return {...snapshot,versions:limitedProjectHistory(valid)};
}
async function writeProjectRevision(prepared,expected,name,{kind='automatic',restoring=false}={}){
 const time=Date.now(),next={id:projectId(),integrity:prepared.integrity,catalogs:[...prepared.catalogs.keys()],savedAt:time,kind,duration:prepared.duration,tracks:prepared.tracks,collection:prepared.collection??null};
 // Hashing/decoding is deliberately outside all live readwrite transactions.
 const payload=await unpackProjectRevision({text:prepared.text},prepared.catalogs,next);
 const plan=await planProjectRetention(expected,restoring,prepared);
 return changeProjectHead(expected,(stores,existing,abort)=>{
  if(JSON.stringify(existing)!==JSON.stringify(plan.head))throw Error('Project history changed before saving. Retry or use Save As.');
  const {previous,versions}=plan;
  const kept=new Set(versions.map(version=>version.id));
  // Capability is derived from validated data, never a caller-supplied flag.
  // Keep it sticky: restoring v1 must not expose retained v2 history to old
  // metadata-only writers or their unsupported-revision garbage collection.
  const schema=payload.version===2||existing?.schema===2?2:1;
  const head=validateProjectHead({schema,id:expected.id,token:projectId(),name:projectName(name),modifiedAt:time,current:next,versions});
  function publish(){
   try{
    for(const version of previous)if(!kept.has(version.id))stores.revisions.delete(version.id);
    for(const [key,text] of prepared.catalogs){
     const stored=stores.catalogs.get(key);
     stored.onsuccess=()=>{try{if(stored.result!==text)stores.catalogs.put(text,key);}catch(error){abort(error);}};
    }
    stores.revisions.add({text:prepared.text},next.id);
    stores.projects.put(head,head.id);
    if(previous.length!==versions.length)pruneProjectCatalogs(stores);
   }catch(error){abort(error);}
  }
  if(!plan.pruning)publish();
  else{
   // Confirm every observed cell, including corrupt deletion candidates. A tab
   // repairing any one of them invalidates the old destructive decision too.
   let remaining=plan.records.size+plan.catalogs.size;
   const changed=()=>abort(Error('Project history changed during verification. Save cancelled; retry or use Save As.'));
   for(const [id,record] of plan.records){
    const read=stores.revisions.get(id);
    read.onsuccess=()=>{try{if(JSON.stringify(read.result)!==JSON.stringify(record))changed();else if(!--remaining)publish();}catch(error){abort(error);}};
   }
   for(const [key,text] of plan.catalogs){
    const read=stores.catalogs.get(key);
    read.onsuccess=()=>{if(read.result!==text)changed();else if(!--remaining)publish();};
   }
  }
  return head;
 });
}
function renameStoredProject(expected,name){
 name=projectName(name);
 return changeProjectHead(expected,(stores,head)=>{
  const next={...head,token:projectId(),name,modifiedAt:Date.now()};
  stores.projects.put(next,next.id);
  return next;
 });
}
function deleteStoredProject(expected){
 return changeProjectHead(expected,(stores,head)=>{
  stores.projects.delete(head.id);
  for(const version of [head.current,...head.versions])stores.revisions.delete(version.id);
  pruneProjectCatalogs(stores);
 });
}
