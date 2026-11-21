// A named project owns the active working session only after an explicit open or save.
let activeProject=null,projectBusy=false,projectExperience=null,projectSaveAsOpen=false;
let activeProjectRevision=0;
const hasProjectWork=()=>!!(library.length||playlist.length||cfg.buildDraft);
const workingProjectName=()=>activeProject?.name||(cfg.buildDraft?.mode==='new'?cfg.buildDraft.settings.setName:cfg.setName)||'Untitled set';

function setActiveProject(head,stamp=autosaveStamp()){
 clearTimeout(autoObserveTimer);autoObserveTimer=null;
 clearTimeout(autoSaveTimer);autoSaveTimer=null;
 if(activeProject?.id!==head?.id)activeProjectRevision++;
 activeProject=head;
 autoLastSaved=null;autoStorageFailure=false;autoObservedStamp=stamp;
 autoDirty=stamp===null||!head&&hasProjectWork();autoRevision++;
 setAutoSaveStatus(head&&!autoDirty?'saved':'unsaved',head?(autoDirty?'Unsaved':'Saved'):'Unsaved set');
 if(typeof renderStudio==='function')renderStudio();
 if(typeof homeExperience!=='undefined')homeExperience?.render();
 projectExperience?.render();
 if(autosaveStamp()!==stamp)requestAutoSave();
}

async function saveActiveProjectRevision(payload,kind){
 const target=activeProject,prepared=await packProjectRevision(payload);
 const head=await writeProjectRevision(prepared,target,target.name,{kind});
 activeProject=head;
 projectExperience?.update(head);
 return {id:head.current.id,digest:head.current.integrity,savedAt:head.current.savedAt};
}

async function withProjectAction(action){
 if(projectBusy||autoRecovering||autoSaveBusy())throw Error('Finish the current track or library action first.');
 projectBusy=true;
 try{
  if(autoSaving)await autoSaving;
  return await action();
 }finally{
  projectBusy=false;
  requestAutoSave();
 }
}

async function protectWorkingSet(){
 if(!hasProjectWork())return true;
 if(!activeProject)return confirm('Leave this unsaved working set? Cancel to use Save As or Export .djset first.');
 if(await flushAutoSave(true))return true;
 return confirm('The current set could not be saved. Leave it anyway? Cancel to export a .djset or use Save As first.');
}

async function saveProjectAs(name,payload){
 name=projectName(name);
 if(autoSaving)await autoSaving;
 const stamp=autosaveStamp();
 const prepared=await packProjectRevision(payload??payloadFromSession());
 // Branch the current working copy without flushing pending edits to its source.
 let head;
 setAutoSaveStatus('saving','Saving…');
 try{head=await writeProjectRevision(prepared,{id:projectId(),token:null},name,{kind:'saved'});}
 catch(error){setAutoSaveStatus('failed','Save Failed · '+error.message);throw error;}
 setActiveProject(head,stamp);
 projectExperience?.update(head);
 return head;
}

async function openSavedProject(id){
 if(!await protectWorkingSet())return false;
 const {head,payload}=await readProject(id);
 const keepActiveCatalog=!!library[0]?.collectionId&&payload.library[0]?.collectionId===collectionScope()&&
  !!libraryInfo.revision&&!!payload.info.revision&&libraryInfo.revision!==payload.info.revision&&
  Date.parse(libraryInfo.importedAt)>Date.parse(payload.info.importedAt);
 const newer=keepActiveCatalog?null:await findNewerProjectCatalog(payload,id);
 const useNewer=!!newer&&confirm('A newer verified XML for this collection is saved in “'+newer.head.name+'”. Use that catalog while retaining this set’s exact selections? Cancel opens the set with its stored catalog.');
 try{sessionTransaction(()=>{
  if(useNewer){
   if(newer.payload.library[0].collectionId!==collectionScope())clearRecommendationCycles();
   library=cloneSessionValue(newer.payload.library);libraryInfo=cloneSessionValue(newer.payload.info);
  }
  applyPortableSession(payload,!keepActiveCatalog&&!useNewer);
 });}
 catch(error){
  if(keepActiveCatalog||useNewer)throw Error('Could not open this set with the newer '+(useNewer?'saved':'active')+' XML. '+error.message+' Your working set and saved projects are unchanged.');
  throw error;
 }
 // The restored set now uses different catalog data from its durable head.
 setActiveProject(head,keepActiveCatalog||useNewer?null:autosaveStamp());
 projectExperience?.update(head);
 if(keepActiveCatalog||useNewer)importNotice('Opened '+head.name+' with the newer '+(useNewer?'saved':'active')+' XML. The exact running order was retained. Import Undo from the older catalog was cleared.','success');
 return true;
}

async function openProjectFile(file){
 if(file.size>PROJECT_LIMIT)throw Error('The project exceeds the 45 MB file limit.');
 const data=await decodeProjectFile(await file.text());
 const prepared=await packProjectRevision(data.payload);
 if(!await protectWorkingSet())return false;
 const before=captureSession();
 sessionTransaction(()=>applyPortableSession(data.payload,true));
 let head;
 try{head=await writeProjectRevision(prepared,{id:projectId(),token:null},projectName(data.name),{kind:'saved'});}
 catch(error){
  restoreSession(before);
  if(!confirm('Browser storage could not save the imported project. Open an unsaved working copy? You can export it again.'))throw error;
  sessionTransaction(()=>applyPortableSession(data.payload,true));
  setActiveProject(null);
  setAutoSaveStatus('failed','Save Failed · Opened a working copy. Export .djset to keep your edits.');
  return true;
 }
 setActiveProject(head);
 projectExperience?.update(head);
 return true;
}

async function duplicateSavedProject(id,name){
 if(activeProject?.id===id&&!await flushAutoSave(true))throw Error('The active set could not be saved. Use Save As to copy its working state.');
 const {payload}=await readProject(id);
 const head=await writeProjectRevision(await packProjectRevision(payload),{id:projectId(),token:null},projectName(name),{kind:'saved'});
 projectExperience?.update(head);
 return head;
}
async function renameSavedProject(expected,name){
 const head=await renameStoredProject(activeProject?.id===expected.id?activeProject:expected,name);
 if(activeProject?.id===head.id){activeProject=head;renderStudio();homeExperience?.render();}
 projectExperience?.update(head);
 return head;
}
async function removeSavedProject(expected){
 const active=activeProject?.id===expected.id;
 if(!confirm('Delete “'+expected.name+'” and its saved versions?'+(active?' The current working copy will stay open.':'')))return false;
 await deleteStoredProject(active?activeProject:expected);
 if(active)setActiveProject(null);
 projectExperience?.remove(expected.id);
 return true;
}
async function restoreSavedProjectVersion(id,versionId){
 if(!await protectWorkingSet())return false;
 const {head,payload}=await readProject(id,versionId);
 if(!confirm('Restore this earlier version of “'+head.name+'”? The current saved version will be kept in Version history.'))return false;
 const prepared=await packProjectRevision(payload),before=captureSession();
 sessionTransaction(()=>applyPortableSession(payload,true));
 let updated;
 try{updated=await writeProjectRevision(prepared,head,head.name,{kind:'checkpoint',restoring:true});}
 catch(error){restoreSession(before);throw error;}
 setActiveProject(updated);
 projectExperience?.update(updated);
 return true;
}

async function exportWorkingProject(){
 const name=workingProjectName();
 const text=await encodeProjectFile(name,payloadFromSession());
 const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
 const link=document.createElement('a');
 link.href=url;link.download=(name.replace(/[^a-z0-9_. -]/gi,'_').replace(/^[. ]+|[. ]+$/g,'')||'DJ set')+'.djset';
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
