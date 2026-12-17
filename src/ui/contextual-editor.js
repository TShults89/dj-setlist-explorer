// Editor presentation. Selection, discovery filters and open dialogs do not
// change the session. All edits use the existing command listeners.
let editorExperience=null;
function initializeContextualEditor(root,returnToEditor){
 const el=id=>document.getElementById(id);
 const center=el('studioWorkspace').querySelector('.studio-center');
 const order=el('studioWorkspace').querySelector('.studio-order');
 const nativeDialogs=[
  ['editorTrackDialog','Track actions'],
  ['editorSetDialog','More set actions'],
  ['editorLibraryDialog','Browse music']
 ];
 root.insertAdjacentHTML('beforeend',nativeDialogs.map(([id,title])=>`
  <dialog id="${id}" class="editor-dialog" aria-labelledby="${id}Title"${id==='editorTrackDialog'?' aria-describedby="studioTrackTitle"':''}>
   <header><h2 id="${id}Title">${title}</h2><button class="button" type="button" data-editor-close>Done</button></header>
  </dialog>`).join(''));
 const toolbar=document.createElement('div');
 toolbar.id='editorToolbar';
 toolbar.innerHTML=`
  <button class="button" id="editorAdd" type="button">Add tracks</button>
  <button class="button" id="editorMore" type="button">More set actions</button>`;
 order.prepend(toolbar);
 const summary=document.createElement('p');
 summary.id='editorSetSummary';
 center.querySelector('.studio-heading > div').append(summary);
 const bar=document.createElement('div');
 bar.id='editorTrackBar';
 bar.hidden=true;
 bar.setAttribute('role','group');
 bar.setAttribute('aria-labelledby','editorSelectedTitle');
 bar.innerHTML=`
  <div class="editor-selection"><strong id="editorSelectedTitle"></strong><span id="editorSelectedFacts"></span></div>
  <div class="editor-track-actions">
   <button class="button" id="editorSwap" type="button" data-editor-command="studioSwap">Swap</button>
   <button class="button" id="editorMove" type="button" data-editor-tool="move" aria-haspopup="dialog" aria-controls="editorTrackDialog">Move</button>
   <button class="button" id="editorProtection" type="button" data-editor-tool="protection" aria-haspopup="dialog" aria-controls="editorTrackDialog">Keep / Lock</button>
   <button class="button" id="editorRemove" type="button" data-editor-command="studioRemove">Remove</button>
   <button class="button" id="editorTrackMore" type="button" data-editor-tool="more" aria-label="More track actions" aria-haspopup="dialog" aria-controls="editorTrackDialog">More</button>
  </div>`;
 el('studioList').after(bar);
 el('editorSetDialog').insertAdjacentHTML('beforeend',`
  <div class="editor-secondary-actions">
   <button class="button" type="button" data-editor-command="reroll">Re-roll automatic selection</button>
   <button class="button" type="button" data-editor-tool="rating" id="editorRatePrevious" hidden>Rate previous selection</button>
  </div>
  <h3 class="editor-history-heading">Undo &amp; restore</h3>
  <div class="editor-secondary-actions">
   <button class="button" type="button" id="legacyUndoEdit">Undo edit history</button>
   <button class="button" type="button" data-editor-command="undoSwap">Undo swap</button>
   <button class="button" type="button" data-editor-command="restoreFullSet">Restore before refresh</button>
   <button class="button" type="button" data-editor-command="restoreReflow">Restore before anchored rebuild</button>
  </div>`);
 el('editorTrackDialog').insertAdjacentHTML('beforeend','<div id="editorExclusionActions" hidden></div><p id="editorTrackNotice" role="status"></p>');
 el('editorSwapLibraryHost').hidden=true;
 el('legacyUndoEdit').addEventListener('click',()=>{try{undoManualEdit();renderUndoAction();}catch(error){importNotice('Undo failed: '+error.message,'error');}});
 const destinations={
  studioInspector:el('editorTrackDialog'),
  studioSetTools:el('editorSetDialog'),
  legacyDiscovery:el('editorLibraryDialog'),
  studioRefreshHost:toolbar,
  undoOrder:toolbar
 };
 for(const id of Object.keys(destinations)){
  if(document.querySelector(`[data-application-slot="${id}"]`))continue;
  const slot=document.createElement('span');
  slot.hidden=true;
  slot.dataset.applicationSlot=id;
  el(id).before(slot);
 }
 let mode='';
 let libraryOpener=null;
 let trackToolOpener=null;
 let wasCompatibility=null;
 const isActive=()=>document.body.classList.contains('application-active');
 function place(compatibility){
  if(wasCompatibility!==compatibility)el('discoveryFilters').open=compatibility;
  wasCompatibility=compatibility;
  for(const [id,host] of Object.entries(destinations)){
   const node=el(id);
   if(compatibility)document.querySelector(`[data-application-slot="${id}"]`).after(node);
   else if(node.parentElement!==host)host.append(node);
  }
  if(!compatibility){
   toolbar.prepend(el('undoOrder'));
   toolbar.prepend(el('studioRefreshHost'));
  }
 }
 function render(){
  el('legacyUndoEdit').disabled=!manualUndo.length;
  const index=playlist.findIndex(track=>String(track.id)===studioSelectedId);
  const track=playlist[index];
  bar.hidden=!track||!document.body.classList.contains('studio-editor-open');
  summary.textContent=playlist.length+' tracks · '+cfg.duration+' min · '+(Array.isArray(cfg.manualOrder)?'Manual order':'Automatic order');
  if(track){
   el('editorSelectedTitle').textContent='#'+(index+1)+' · '+track.title;
   el('editorSelectedFacts').textContent=(track.artist||'Artist not provided')+' · '+track.bpm+' BPM · '+(camel(track.key)||track.key||'Unknown key');
  }
  for(const button of root.querySelectorAll('[data-editor-command]')){
   const command=el(button.dataset.editorCommand);
   button.disabled=command.disabled||command.hidden||(button.id==='editorSwap'&&!track)||(button.id==='editorRemove'&&!track);
   button.title=command.title;
  }
  el('editorMove').disabled=!track;
  el('editorProtection').disabled=!track;
  el('editorTrackMore').disabled=!track;
  el('editorAdd').disabled=!library.length;
  el('editorRatePrevious').hidden=!!track||!library.some(item=>String(item.id)===studioSelectedId);
 }
 function revealSelected(){
  const row=[...el('studioTracks').rows].find(item=>item.dataset.studioId===studioSelectedId);
  if(!row)return;
  const list=el('studioList'),bounds=list.getBoundingClientRect(),track=row.getBoundingClientRect();
  const header=list.querySelector('thead').getBoundingClientRect().height;
  if(track.top<bounds.top+header)list.scrollTop-=bounds.top+header-track.top;
  else if(track.bottom>bounds.bottom)list.scrollTop+=track.bottom-bounds.bottom;
 }
 function showTrackTool(tool,focusId){
  const tracks=tool==='rating'?library:playlist;
  if(!isActive()||!tracks.some(track=>String(track.id)===studioSelectedId))return;
  const dialog=el('editorTrackDialog');
  dialog.dataset.trackTool=tool;
  const exclusions=el('editorExclusionActions');
  exclusions.hidden=tool!=='more';
  exclusions.innerHTML=tool==='more'?exclusionActions(playlist.find(track=>String(track.id)===studioSelectedId),'next'):'';
  el('editorTrackDialogTitle').textContent=tool==='move'?'Move track':tool==='protection'?'Keep / Lock':tool==='rating'?'Rate track':'More track actions';
  el('editorTrackNotice').textContent='';
  if(!dialog.open){
   trackToolOpener=document.activeElement;
   dialog.showModal();
  }
  const control=el(focusId||(tool==='move'?'studioPosition':''));
  if(control&&!control.disabled&&control.getClientRects().length)control.focus({preventScroll:true});
 }
 function openLibrary(opener=document.activeElement){
  libraryOpener=opener;
  mode='add';
  const dialog=el('editorLibraryDialog');
  dialog.showModal();
  renderBrowser();
  el('findTrack').focus({preventScroll:true});
 }
 function beforePlacement(){
  const dialog=el('editorLibraryDialog');
  if(!dialog.open)return;
  dialog.close();
  mode='';
  libraryOpener?.focus({preventScroll:true});
  return true;
 }
 function setReplacementLibrary(show){
  if(!isActive())return false;
  const host=el('editorSwapLibraryHost');
  host.hidden=!show;
  mode=show?'swap':'';
  (show?host:el('editorLibraryDialog')).append(el('legacyDiscovery'));
  if(show){renderBrowser();el('findTrack').focus({preventScroll:true});}
  return show;
 }
 function afterDiscovery(id){
  returnToEditor(id);
  revealSelected();
  el('editorSelectedTitle').closest('#editorTrackBar').querySelector('button:not(:disabled)')?.focus({preventScroll:true});
 }
 el('editorLibraryDialog').addEventListener('close',()=>{
  if(!el('editorLibraryDialog').open&&mode==='add'){
   mode='';
   libraryOpener?.focus({preventScroll:true});
  }
 });
 el('editorTrackDialog').addEventListener('close',()=>{
  const dialog=el('editorTrackDialog');
  if(dialog.open||!isActive()||el('application-editor').hidden)return;
  const opener=trackToolOpener;
  trackToolOpener=null;
  // Native dialog close may have restored focus already. Its queued close
  // event must not steal focus from a control the user has since selected.
  const active=document.activeElement;
  if(active!==document.body&&active!==opener&&!dialog.contains(active))return;
  revealSelected();
  if(opener&&!opener.disabled&&opener.getClientRects().length)opener.focus({preventScroll:true});
  else if(!bar.hidden)el('editorTrackMore').focus({preventScroll:true});
  else el('studioSetTitle').focus({preventScroll:true});
 });
 el('editorAdd').addEventListener('click',event=>openLibrary(event.currentTarget));
 el('editorMore').addEventListener('click',()=>{
  el('studioSetTools').open=true;
  render();
  el('editorSetDialog').showModal();
 });
 root.addEventListener('keydown',event=>{
  const dialog=event.target.closest('.editor-dialog[open]');
  if(event.key==='Escape'&&dialog){event.preventDefault();dialog.close();}
 });
 root.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.hasAttribute('data-editor-close'))button.closest('dialog').close();
  if(button.dataset.editorTool){
   const tool=button.dataset.editorTool;
   if(tool==='rating'){
    el('editorSetDialog').close();
    el('editorMore').focus({preventScroll:true});
    showTrackTool(tool,'studioRating');
   }else{
    button.focus({preventScroll:true});
    showTrackTool(tool);
   }
  }
  if(button.dataset.editorCommand){
   const command=el(button.dataset.editorCommand);
   if(command.disabled)return;
   button.closest('dialog')?.close();
   command.click();
  }
 });
 el('studioTracks').addEventListener('click',event=>{
  if(isActive()&&event.target.closest('[data-studio-select]'))revealSelected();
 });
 const notice=new MutationObserver(()=>{
  if(el('editorTrackDialog').open)el('editorTrackNotice').textContent=el('studioActionStatus').textContent||el('notify').textContent;
  render();
 });
 notice.observe(el('studioActionStatus'),{childList:true});
 notice.observe(el('notify'),{childList:true});
 return {
  place,render,revealSelected,showTrackTool,openLibrary,beforePlacement,setReplacementLibrary,afterDiscovery,
  closeReplacementLibrary(opener){
   if(mode==='swap')setReplacementLibrary(false);
   if(opener?.getClientRects().length)opener.focus({preventScroll:true});
   else if(isActive())el('editorSwap').focus({preventScroll:true});
  },
  returnToLibrary(id){
   openLibrary(libraryOpener);
   [...el('discoverViewport').querySelectorAll('[data-add-track]')].find(button=>button.dataset.addTrack===String(id))?.focus({preventScroll:true});
  },
  closeTrackTool(){el('editorTrackDialog').close();},
  get discoveryMode(){return mode;}
 };
}
