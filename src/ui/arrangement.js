// Studio integration for the existing editor commands and distinct histories.
let studioAnchorView=null;
function reviewStudioTrack(id,focusId='studioPosition'){
 const index=playlist.findIndex(t=>String(t.id)===String(id));if(index<0)return;
 studioSelectedId=String(id);studioSelectedIndex=index;document.body.classList.add('studio-editor-open');
 renderStudio();renderBrowser();
 if(document.body.classList.contains('application-active'))return;
 document.querySelectorAll('.studio-nav a').forEach(a=>{a.removeAttribute('aria-current');if(a.getAttribute('href')==='#studioWorkspace')a.setAttribute('aria-current','page');});
 document.getElementById('studioWorkspace').scrollIntoView({block:'start'});
 // Explicit Review navigation reveals the requested row. Routine edits never do.
 const list=document.getElementById('studioList'),row=[...document.getElementById('studioTracks').rows].find(r=>r.dataset.studioId===String(id));
 if(row){const a=row.getBoundingClientRect(),b=list.getBoundingClientRect();if(a.top<b.top+35)list.scrollTop-=b.top+35-a.top;else if(a.bottom>b.bottom)list.scrollTop+=a.bottom-b.bottom;}
 const control=document.getElementById(focusId);(control&&!control.disabled?control:document.getElementById('studioRating')).focus({preventScroll:true});
}
function renderStudioArrangement(){
 const index=playlist.findIndex(t=>String(t.id)===studioSelectedId),select=document.getElementById('studioPosition');
 const options=Array.from({length:playlist.length},(_,i)=>'<option value="'+i+'">#'+(i+1)+'</option>').join('');
 if(select.innerHTML!==options)select.innerHTML=options;select.value=String(index);select.disabled=index<0||selectedLock(studioSelectedId)?.mode==='position';
 document.getElementById('studioAnchorSelected').disabled=index<0;
 const unpinButton=document.getElementById('studioUnpin');
 unpinButton.hidden=index<0||Array.isArray(cfg.manualOrder)||!pinSnapshot().some(pin=>pin.id===studioSelectedId);
 unpinButton.title='Remove this replacement pin and resume automatic selection for its slot. Undo swap restores it.';
 document.getElementById('studioPositionHelp').textContent=index<0?'Select a track in the running order to arrange it.':selectedLock(studioSelectedId)?.mode==='position'?(cfg.mustPlay||[]).some(v=>v.id===studioSelectedId&&v.locked)?'Must-Play fixes this slot. Change Lock Position in Configure → Must-Play Tracks before moving it.':'This slot is protected. Choose Keep Song or Replaceable before moving it.':'Move preserves selected songs and switches to manual order. Other fixed slots cannot be shifted.';
 document.getElementById('studioHistoryCounts').textContent=manualUndo.length+' edit step(s) · '+swapUndo.length+' swap step(s) · '+(lastFullRefresh?'refresh restore available':'no refresh restore')+' · '+(lastReflow?'pre-rebuild restore available':'no rebuild restore');
 const anchor=document.getElementById('studioArrangement');
 if(moveAssist&&studioAnchorView!==moveAssist.id)anchor.open=true;
 studioAnchorView=moveAssist?.id||null;
 anchor.querySelector('summary').textContent=moveAssist?'Anchor & neighbor tools · #'+(moveAssist.index+1):'Anchor & neighbor tools';
}
function initializeStudioArrangement(){
 const el=id=>document.getElementById(id);if(!el('studioPosition'))return;
 el('studioPosition').addEventListener('change',event=>{
  const from=playlist.findIndex(t=>String(t.id)===studioSelectedId);moveTrack(from,Number(event.target.value));
 });
 el('studioUnpin').addEventListener('click',()=>{
  const index=playlist.findIndex(t=>String(t.id)===studioSelectedId);if(index<0)return;
  unpin(index);if(playlist[index]&&!playlist.some(t=>String(t.id)===studioSelectedId))studioSelectedId=String(playlist[index].id);
  renderStudio();renderBrowser();el('studioLock').focus({preventScroll:true});
 });
 el('studioAnchorSelected').addEventListener('click',()=>{
  const index=playlist.findIndex(t=>String(t.id)===studioSelectedId);if(index<0)return;
  finishRecommendationCycle('neighbor');
  moveAssist={id:String(studioSelectedId),index,show:false};el('moveAssistNotice').textContent='Anchor tools are ready. The set is unchanged until you choose a replacement or rebuild.';
  renderMoveAssist();renderStudioArrangement();
 });
 el('studioArrangement').addEventListener('toggle',()=>{if(el('studioArrangement').open&&moveAssist)renderMoveAssist();});
 el('studioSetTools').addEventListener('toggle',()=>fitStudioList());
 el('dismissMoveAssist').addEventListener('click',()=>el('studioArrangement').querySelector('summary').focus({preventScroll:true}));
 el('moveNeighborSuggestions').addEventListener('click',event=>{
  if(event.target.closest('[data-move-swap-id]')&&moveAssist)el('suggestMoveNeighbors').focus({preventScroll:true});
 });
 // When replacing the selected song, follow its successful replacement rather
 // than leaving the inspector on the removed library record. Neighbor browsing
 // keeps its independently selected anchor. Eligibility remains in changePin.
 let selectedSwap=false;
 el('swapResults').addEventListener('click',()=>{selectedSwap=swapSlot!==null&&String(playlist[swapSlot]?.id)===studioSelectedId;},true);
 el('swapResults').addEventListener('click',event=>{
  const button=event.target.closest('[data-use-track]');
  if(selectedSwap&&button&&!button.disabled&&playlist.some(t=>String(t.id)===button.dataset.useTrack)){
   studioSelectedId=button.dataset.useTrack;renderStudio();renderBrowser();
  }
  selectedSwap=false;
 });
 el('undoSwap').addEventListener('click',()=>{
  if(!playlist.some(t=>String(t.id)===studioSelectedId)&&playlist[studioSelectedIndex]){
   studioSelectedId=String(playlist[studioSelectedIndex].id);renderStudio();renderBrowser();
  }
 });
 // The real buttons were moved into Studio. Existing command listeners remain.
 for(const id of ['suggestMoveNeighbors','reflowAroundMoved','restoreReflow','dismissMoveAssist'])el(id).addEventListener('click',()=>renderStudioArrangement());
}
if(typeof document.addEventListener==='function')initializeStudioArrangement();
