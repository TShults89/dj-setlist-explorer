const PROJECT_FORMAT='dj-set-project',PROJECT_VERSION=1,PROJECT_LIMIT=45000000;
const PROJECT_TRACK_FIELDS=new Set(['id','sourceId','collectionId','title','artist','genre','bpm','key','seconds','stream','sample','plays','bitrate','kind','date','year','label']);
const PROJECT_CONFIG_FIELDS=new Set([...Object.keys(DEFAULT_SETTINGS),'setName','buildDraft']);
const PROJECT_INFO_FIELDS=new Set(['name','importedAt','filteredSnapshot','excludedAppleMusic','xmlEntries','revision','collectionId','identityVersion']);

function projectName(value){
 if(typeof value!=='string'||!value.trim()||value.trim().length>80||/[\x00-\x1f\x7f]/.test(value))throw Error('Enter a project name of up to 80 characters.');
 return value.trim();
}
function validateProjectSession(payload){
 validateSessionPayload(payload);
 if(!payload.session||payload.bootstrap!==undefined)throw Error('A project needs an editable session.');
 const validateFrames=(value,key)=>{
  if(!value||typeof value!=='object')return;
  if(key==='cfg'){
   if(Object.keys(value).some(field=>!PROJECT_CONFIG_FIELDS.has(field))||
      ['locks','pins','refreshAvoid','refreshHistory'].some(field=>!Array.isArray(value[field]))||
      !value.energyRatings||!value.manualStyles)throw Error('Invalid project configuration.');
   return;
  }
  for(const [field,child] of Object.entries(value))validateFrames(child,field);
 };
 for(const part of [payload,payload.importUndo].filter(Boolean)){
  if(Object.keys(part).some(key=>!['format','version','library','info','session','importUndo','integrity','exclusions'].includes(key)))throw Error('Unexpected project session fields.');
  if(Object.keys(part.info).some(key=>!PROJECT_INFO_FIELDS.has(key)))throw Error('Unexpected project collection information.');
  validateFrames(part.session);
  if(part.library.some(track=>Object.keys(track).some(key=>!PROJECT_TRACK_FIELDS.has(key)&&!(part.version===2&&key==='versionEvidence'))||(track.sourceId!=null&&track.sourceId!==track.id)))throw Error('Unexpected track metadata in project. Reimport the XML to remove unsupported fields.');
 }
 return payload;
}
async function shaProjectData(text){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}
async function encodeProjectFile(name,payload){
 validateProjectSession(payload);
 const value=await sealSessionPayload({format:PROJECT_FORMAT,version:payload.version===2?2:PROJECT_VERSION,name:projectName(name),payload});
 const text=JSON.stringify(value);
 if(new TextEncoder().encode(text).length>PROJECT_LIMIT)throw Error('The project exceeds the 45 MB file limit.');
 return text;
}
async function decodeProjectFile(text){
 if(typeof text!=='string'||text.length>PROJECT_LIMIT)throw Error('The project exceeds the 45 MB file limit.');
 let value;
 try{value=JSON.parse(text);}catch{throw Error('This file is not valid DJ set project data.');}
 if(!value||value.format!==PROJECT_FORMAT||![PROJECT_VERSION,2].includes(value.version)||value.version!==value.payload?.version)throw Error('Unsupported DJ set project format or version.');
 if(Object.keys(value).sort().join(',')!=='format,integrity,name,payload,version')throw Error('Unexpected project file fields.');
 if(projectName(value.name)!==value.name)throw Error('Invalid project name.');
 validateProjectSession(value.payload);
 await verifySessionIntegrity(value);
 return value;
}

async function packProjectRevision(payload){
 validateProjectSession(payload);
 if(new TextEncoder().encode(JSON.stringify(payload)).length>PROJECT_LIMIT)throw Error('The project exceeds the 45 MB session limit.');
 const catalogs=new Map();
 async function pack(part){
  const text=JSON.stringify(part.library),key=await shaProjectData(text);
  catalogs.set(key,text);
  return {...part,library:key,importUndo:part.importUndo?await pack(part.importUndo):null};
 }
 const text=JSON.stringify(await pack(payload));
 const scope=payload.library[0]?.collectionId;
 const importedAt=Date.parse(payload.info.importedAt);
 const collection=scope&&Number.isFinite(importedAt)&&/^v1-sha256-[a-f0-9]{64}$/.test(payload.info.revision)?{scope,importedAt,revision:payload.info.revision}:null;
 return {text,integrity:await shaProjectData(text),catalogs,duration:payload.session.frame.cfg.duration,tracks:payload.session.frame.playlist.length,collection};
}
// Distinguish proven invalid stored data from a failed hash/storage operation.
// Retention may discard the former, but must cancel/retry on the latter.
class ProjectRevisionDataError extends Error{}
async function unpackProjectRevision(record,catalogs,summary){
 if(!record||typeof record.text!=='string'||record.text.length>PROJECT_LIMIT||await shaProjectData(record.text)!==summary.integrity)throw new ProjectRevisionDataError('Project version failed its integrity check.');
 for(const key of summary.catalogs){
  const catalog=catalogs.get(key);
  if(typeof catalog!=='string'||await shaProjectData(catalog)!==key)throw new ProjectRevisionDataError('The project library is missing or damaged.');
 }
 const state=(()=>{try{return JSON.parse(record.text);}catch(error){throw new ProjectRevisionDataError(error.message);}})();
 function unpack(part){
  if(!catalogs.has(part.library))throw Error('The project library reference is invalid.');
  return {...part,library:JSON.parse(catalogs.get(part.library)),importUndo:part.importUndo?unpack(part.importUndo):null};
 }
 try{return validateProjectSession(unpack(state));}
 catch(error){throw new ProjectRevisionDataError(error.message);}
}
