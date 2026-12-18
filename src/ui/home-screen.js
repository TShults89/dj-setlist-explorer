// Home routes to the existing local library, session and recovery commands.
let homeExperience=null;
function initializeHomeScreen(root,goToEditor,openLibrary){
 const el=id=>document.getElementById(id);
 const home=el('application-home');
 home.insertAdjacentHTML('beforeend',`
  <div class="home-lead">
   <p>Pick up your working set or start a new one.</p>
   <button type="button" class="button primary" id="appStartNewSet">Start a new set</button>
  </div>
  <div class="home-grid">
   <section class="home-card" aria-labelledby="homeWorkingHeading">
    <h2 id="homeWorkingHeading">Working set</h2><strong id="homeSetName"></strong><p id="homeSetInfo"></p>
    <button class="button" type="button" id="homeContinue" data-application-screen="editor">Continue editing</button>
   </section>
   <section class="home-card" aria-labelledby="homeMusicHeading">
    <h2 id="homeMusicHeading">My Music</h2><strong id="homeCollectionName"></strong><p id="homeTrackCount"></p>
    <div class="actions">
     <button class="button" type="button" data-home-task="homeImportDialog">Import / update XML</button>
     <button class="button" type="button" data-home-task="homeVerifyDialog" id="homeVerify">Verify library</button>
     <button class="button" type="button" id="appBrowseMusic">Browse music</button>
     <button class="button" type="button" id="openPlaylistWorkspace" aria-haspopup="dialog">Playlist preview</button>
     <button class="button" type="button" id="openFixtureExport" aria-haspopup="dialog">Export fixture preview</button>
     <button class="button" type="button" id="manageExcludedTracks">Manage Excluded Tracks</button>
    </div>
   </section>
   <section class="home-card" aria-labelledby="homeRecoveryHeading">
    <h2 id="homeRecoveryHeading">Browser recovery</h2>
    <p id="homeRecoverySummary"></p>
    <button class="button" type="button" data-home-task="homeRecoveryDialog" id="homeOpenRecovery">Recovery checkpoints</button>
   </section>
   <section class="home-card" aria-labelledby="homeBackupsHeading">
    <h2 id="homeBackupsHeading">Saved HTML backups</h2>
    <p>Keep a portable copy on your device. Choose an HTML file to restore a session.</p>
    <button class="button" type="button" data-home-task="homeBackupsDialog">Save or restore HTML</button>
   </section>
  </div>
  <button type="button" id="appCompatibility" data-application-screen="compat">Temporary Compatibility view</button>`);
 const dialogs=[
  ['homeImportDialog','Import or update Rekordbox XML',['libraryXmlTools']],
  ['homeVerifyDialog','Verify active collection',['libraryVerificationTools']],
  ['homeRecoveryDialog','Browser recovery',['sessionRecoverySection']],
  ['homeBackupsDialog','Saved HTML backups',['portableBackupTools','libraryRestoreTools']]
 ];
 initializeExclusionManagement(root);
 initializePlaylistWorkspace(root,el('openPlaylistWorkspace'));
 initializeFixtureExport(root,el('openFixtureExport'));
 for(const [id,title,nodes] of dialogs){
  root.insertAdjacentHTML('beforeend',`
   <dialog id="${id}" class="editor-dialog home-dialog" aria-labelledby="${id}Title">
    <header><h2 id="${id}Title">${title}</h2><button type="button" class="button" data-editor-close>Done</button></header>
    ${id==='homeImportDialog'||id==='homeBackupsDialog'?'<p class="home-task-notice" role="status"></p>':''}
   </dialog>`);
  for(const nodeId of nodes){
   if(document.querySelector(`[data-application-slot="${nodeId}"]`))continue;
   const slot=document.createElement('span');
   slot.hidden=true;slot.dataset.applicationSlot=nodeId;el(nodeId).before(slot);
  }
 }
 let recoveryOpener=null;
 function place(compatibility){
  for(const [id,,nodes] of dialogs){
   const dialog=el(id);
   for(const nodeId of nodes){
    const node=el(nodeId);
    if(compatibility)document.querySelector(`[data-application-slot="${nodeId}"]`).after(node);
    else if(node.parentElement!==dialog)dialog.insertBefore(node,dialog.querySelector('.home-task-notice'));
   }
  }
  el('xmlImportMode').querySelector('[value="review"]').hidden=!compatibility;
  if(compatibility&&el('xmlImportMode').value==='')el('xmlImportMode').value='review';
 }
 function render(){
  el('homeSetName').textContent=playlist.length?workingProjectName():'No working set';
  el('homeSetInfo').textContent=playlist.length?playlist.length+' tracks · '+cfg.duration+' min':'Import a collection, then build a set.';
  el('homeContinue').disabled=!playlist.length;
  el('homeCollectionName').textContent=library.length?libraryInfo.name:'No collection imported';
  el('homeTrackCount').textContent=library.length?library.length.toLocaleString()+' indexed tracks':'Choose a Rekordbox XML export. Your music stays on this device.';
  el('homeVerify').disabled=!library.length;
  el('appBrowseMusic').disabled=!library.length;
  el('manageExcludedTracks').disabled=!library[0]?.collectionId;
  el('projectSave').disabled=!hasProjectWork();
  el('projectSaveAs').disabled=!hasProjectWork();
  el('editorSaveAs').disabled=!hasProjectWork();
  el('projectExport').disabled=!hasProjectWork();
  const failed=el('autoSaveStatus').dataset.state==='failed';
  const compatible=!activeProject&&!el('resumeLastSession').disabled;
  el('homeRecoverySummary').textContent=activeProject?'Named sets keep their own versions in My Saved Sets.':failed?'Browser storage needs attention. Export .djset to keep an editable file.':compatible?'A compatible checkpoint is available in this browser.':'Check for recent work saved in this browser.';
  el('homeRecoverySummary').classList.toggle('home-storage-warning',failed);
  el('homeOpenRecovery').textContent=compatible&&!failed?'Resume Last Session':'Recovery checkpoints';
 }
 function open(id,opener){
  const dialog=el(id);
  opener?.focus({preventScroll:true});
  const notice=dialog.querySelector('.home-task-notice');
  if(notice)notice.textContent='';
  if(id==='homeImportDialog')el('xmlImportMode').value=library.length?'update':'new';
  if(id==='homeRecoveryDialog'){
   recoveryOpener=opener;
   refreshRecoveryChoices();
  }
  dialog.showModal();
 }
 for(const button of home.querySelectorAll('[data-home-task]')){
  button.addEventListener('click',()=>open(button.dataset.homeTask,button));
 }
 el('appBrowseMusic').addEventListener('click',event=>openLibrary(event.currentTarget));
 el('homeImportDialog').addEventListener('close',()=>{el('xmlImportMode').value='review';});
 el('homeRecoveryDialog').addEventListener('close',()=>{
  if(recoveryOpener?.getClientRects().length)recoveryOpener.focus({preventScroll:true});
 });
 document.addEventListener('dj-session-recovered',()=>{
  if(!el('homeRecoveryDialog').open)return;
  // The explicit Resume command has completed. An ordinary screen change
  // never invokes it. Close this task before focusing the editor.
  recoveryOpener=null;
  el('homeRecoveryDialog').close();
  goToEditor();
 });
 const status=new MutationObserver(render);
 status.observe(el('autoSaveStatus'),{attributes:true,childList:true});
 status.observe(el('resumeLastSession'),{attributes:true,attributeFilter:['disabled']});
 const notices=new MutationObserver(()=>{
  const source=el('libraryImportMessage');
  for(const notice of root.querySelectorAll('.home-dialog[open] .home-task-notice')){
   notice.textContent=source.textContent;
   notice.className='home-task-notice '+source.className;
  }
 });
 notices.observe(el('libraryImportMessage'),{attributes:true,childList:true,subtree:true,characterData:true});
 return {place,render,open};
}
