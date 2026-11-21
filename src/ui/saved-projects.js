function initializeSavedProjects(root,onOpened){
 const home=document.getElementById('application-home'),el=id=>document.getElementById(id);
 el('projectSave').insertAdjacentHTML('afterend','<button class="button" id="editorSaveAs" type="button" data-project-runtime title="Create and edit an independent copy">Save As…</button>');
 el('projectSave').title='Save changes to the active project';
 el('appCompatibility').insertAdjacentHTML('beforebegin',`
  <section id="savedSets" data-project-runtime aria-labelledby="savedSetsTitle">
   <h2 id="savedSetsTitle">My Saved Sets</h2>
   <p>Save your work in this browser. Export a .djset to keep an editable copy in a folder or cloud drive.</p>
   <div class="project-actions">
    <button type="button" class="button" id="projectSaveAs">Save As</button>
    <button type="button" class="button" id="projectOpenFile">Open Project</button>
    <button type="button" class="button" id="projectExport">Export .djset</button>
    <input type="file" id="projectFile" accept=".djset,application/json" hidden>
   </div>
   <p id="projectStatus" role="status"></p>
   <div class="project-filter">
    <label>Find a saved set <input type="search" id="projectSearch" autocomplete="off"></label>
    <label>Sort by <select id="projectSort"><option value="recent">Last modified</option><option value="name">Name</option></select></label>
   </div>
   <ul id="projectList"></ul>
  </section>`);
 root.insertAdjacentHTML('beforeend',`
  <dialog id="projectNameDialog" class="editor-dialog" aria-labelledby="projectNameTitle" data-project-runtime>
   <h2 id="projectNameTitle"></h2>
   <form id="projectNameForm">
    <label for="projectName">Set name</label>
    <input id="projectName" maxlength="80" required autocomplete="off">
    <div class="project-actions"><button type="submit" class="button primary">Save</button><button type="button" class="button" data-editor-close>Cancel</button></div>
   </form>
   <p class="project-dialog-status" role="status"></p>
  </dialog>
  <dialog id="projectManageDialog" class="editor-dialog" aria-labelledby="projectManageTitle" data-project-runtime>
   <header><h2 id="projectManageTitle"></h2><button type="button" class="button" data-editor-close>Done</button></header>
   <div class="project-actions">
    <button type="button" class="button" id="projectRename">Rename</button>
    <button type="button" class="button" id="projectDuplicate">Duplicate</button>
    <button type="button" class="button" id="projectDelete">Delete</button>
   </div>
   <h3>Version history</h3>
   <p id="projectVersionCurrent"></p>
   <button type="button" class="button" id="projectCheckpoint">Save checkpoint</button>
   <ul id="projectVersions"></ul>
   <p class="project-dialog-status" role="status"></p>
  </dialog>`);
 const projects=new Map();
 let loaded=false,loadNumber=0,storageMessage='',actionMessage='',managedId=null,saveName=null,nameOpener=null,manageOpener=null;
 const meta=summary=>summary.duration+' min · '+summary.tracks+' tracks · '+new Date(summary.savedAt).toLocaleString();
 function render(){
  const search=el('projectSearch').value.trim().toLowerCase(),sort=el('projectSort').value;
  const visible=[...projects.values()].filter(project=>project.name.toLowerCase().includes(search));
  visible.sort(sort==='name'?(a,b)=>a.name.localeCompare(b.name):(a,b)=>b.modifiedAt-a.modifiedAt||a.name.localeCompare(b.name));
  el('projectStatus').textContent=actionMessage||storageMessage||(loaded?(projects.size?'':'No sets saved yet.'):'Checking browser storage…');
  el('projectList').innerHTML=visible.map(project=>{
   const active=project.id===activeProject?.id;
   return '<li><div><strong>'+escapeHTML(project.name)+'</strong>'+ (active?' <span class="project-active">Active</span>':'')+
    '<small>'+project.current.duration+' min · '+project.current.tracks+' tracks · '+escapeHTML(new Date(project.modifiedAt).toLocaleString())+'</small></div>'+
    '<div class="project-actions"><button type="button" class="button" data-project-open="'+project.id+'" aria-label="Open '+escapeHTML(project.name)+'">Open</button>'+
    '<button type="button" class="button" data-project-manage="'+project.id+'" aria-label="Manage '+escapeHTML(project.name)+'">Manage</button></div></li>';
  }).join('');
  if(loaded&&projects.size&&!visible.length)el('projectStatus').textContent='No saved sets match your search.';
  const managed=projects.get(managedId);
  if(!managed||!el('projectManageDialog').open)return;
  el('projectManageTitle').textContent=managed.name;
  el('projectVersionCurrent').textContent='Current · '+meta(managed.current);
  el('projectCheckpoint').hidden=managed.id!==activeProject?.id;
  el('projectVersions').innerHTML=managed.versions.map(version=>'<li><div><strong>'+escapeHTML(version.kind==='before restore'?'Before restore':version.kind[0].toUpperCase()+version.kind.slice(1))+'</strong><small>'+escapeHTML(meta(version))+'</small></div>'+
   '<button class="button" type="button" data-project-restore="'+version.id+'">Restore</button></li>').join('');
  if(!managed.versions.length)el('projectVersions').innerHTML='<li>No earlier versions yet.</li>';
 }
 function update(head){projects.set(head.id,head);loadNumber++;loaded=true;render();}
 function remove(id){projects.delete(id);loadNumber++;render();}
 async function refresh(){
  const number=++loadNumber;
  try{
   const {projects:rows,damaged}=await listProjects();
   if(number!==loadNumber)return;
   projects.clear();for(const head of rows)projects.set(head.id,head);
   storageMessage=damaged?'Some saved sets have damaged metadata. Other saved sets are available.':'';
  }catch{if(number===loadNumber)storageMessage='Saved Sets storage is unavailable. Export .djset to keep an editable file.';}
  if(number===loadNumber){loaded=true;render();}
 }
 function notice(message){
  actionMessage=message;
  el('projectStatus').textContent=message;
  for(const panel of root.querySelectorAll('dialog[open] .project-dialog-status'))panel.textContent=message;
  if(applicationView.screen!=='home'&&!root.querySelector('dialog[open] .project-dialog-status'))importNotice(message);
 }
 async function perform(action){
  if(projectBusy)return false;
  const panels=[root,document.querySelector('.studio-top'),el('studioMain'),...root.querySelectorAll('dialog[open]')];
  const prior=panels.map(node=>node.inert);
  panels.forEach(node=>node.inert=true);
  let result,error;
  try{result=await withProjectAction(action);}
  catch(problem){error=problem;}
  finally{panels.forEach((node,index)=>node.inert=prior[index]);}
  if(error){notice(error.message);return false;}
  return result;
 }
 function showName(title,value,action,opener=document.activeElement){
  nameOpener=opener;
  el('projectNameTitle').textContent=title;
  el('projectName').value=value;
  saveName=action;
  const dialog=el('projectNameDialog');
  dialog.querySelector('.project-dialog-status').textContent='';
  dialog.showModal();el('projectName').select();
 }
 function saveAs(){
  if(!hasProjectWork())return;
  const name=workingProjectName(),suggestion=activeProject?name.slice(0,75)+' copy':name;
  projectSaveAsOpen=true;
  showName('Save As',suggestion,async value=>{
   const head=await saveProjectAs(value);
   const message='Now editing “'+head.name+'”. Saved as an independent set. Earlier AutoSave versions of the source remain in its Version history.';
   notice(message);
   if(applicationView.screen!=='home')importNotice(message,'success');
   return true;
  });
 }
 async function save(kind='saved'){
  if(!activeProject){saveAs();return;}
  const result=await perform(async()=>{autoDirty=true;return flushAutoSave(true,kind);});
  if(result)notice(kind==='checkpoint'?'Checkpoint saved.':'Set saved.');
  else if(autoStatusCurrent.state==='failed')notice('Save failed. Export .djset or use Save As to protect your edits.');
 }
 function openManage(id,opener){
  managedId=id;manageOpener=opener;
  const dialog=el('projectManageDialog');
  dialog.querySelector('.project-dialog-status').textContent='';
  dialog.showModal();
  render();
 }
 function enterEditor(){
  el('projectManageDialog').close();
  el('projectNameDialog').close();
  onOpened();
 }
 el('projectNameForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const input=el('projectName');
  if(await perform(()=>saveName(input.value)))el('projectNameDialog').close();
 });
 el('projectNameDialog').addEventListener('close',()=>{
  projectSaveAsOpen=false;
  requestAutoSave();
  flushAutoSave();
  if(nameOpener?.isConnected)nameOpener.focus({preventScroll:true});
 });
 el('projectManageDialog').addEventListener('close',()=>manageOpener?.isConnected&&manageOpener.focus({preventScroll:true}));
 el('projectSave').addEventListener('click',()=>save());
 el('projectSaveAs').addEventListener('click',saveAs);
 el('editorSaveAs').addEventListener('click',saveAs);
 el('projectExport').addEventListener('click',()=>perform(async()=>{await exportWorkingProject();notice('Editable .djset download created.');}));
 el('projectOpenFile').addEventListener('click',()=>el('projectFile').click());
 el('projectFile').addEventListener('change',async event=>{
  const file=event.target.files[0];event.target.value='';
  if(file&&await perform(()=>openProjectFile(file)))enterEditor();
 });
 el('projectSearch').addEventListener('input',render);
 el('projectSort').addEventListener('change',render);
 home.addEventListener('click',async event=>{
  const open=event.target.closest('[data-project-open]'),manage=event.target.closest('[data-project-manage]');
  if(open&&await perform(()=>openSavedProject(open.dataset.projectOpen)))enterEditor();
  if(manage)openManage(manage.dataset.projectManage,manage);
 });
 function manageName(verb,initial,action){
  const project=projects.get(managedId);
  if(!project)return;
  el('projectManageDialog').close();
  showName(verb,initial(project),async name=>{await action(project,name);notice(verb==='Rename'?'Set renamed.':'A separate copy was saved.');return true;},manageOpener);
 }
 el('projectRename').addEventListener('click',()=>manageName('Rename',project=>project.name,renameSavedProject));
 el('projectDuplicate').addEventListener('click',()=>manageName('Duplicate',project=>project.name.slice(0,75)+' copy',(project,name)=>duplicateSavedProject(project.id,name)));
 el('projectDelete').addEventListener('click',async()=>{
  const project=projects.get(managedId);
  if(project&&await perform(()=>removeSavedProject(project))){el('projectManageDialog').close();notice('Set deleted.');}
 });
 el('projectCheckpoint').addEventListener('click',()=>save('checkpoint'));
 el('projectVersions').addEventListener('click',async event=>{
  const button=event.target.closest('[data-project-restore]');
  if(button&&await perform(()=>restoreSavedProjectVersion(managedId,button.dataset.projectRestore)))enterEditor();
 });
 function startNew(begin){
  if(!activeProject){begin();return;}
  return perform(async()=>{
   if(!await protectWorkingSet())return false;
   setActiveProject(null);begin();return true;
  });
 }
 return {render,refresh,update,remove,startNew};
}
