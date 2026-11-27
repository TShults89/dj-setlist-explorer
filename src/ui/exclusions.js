function exclusionActions(track,cycle){
 const id=escapeHTML(String(track.id));
 return '<details><summary>Suggestion options</summary><div class="actions">'+
  [['once','Not This Time'],['track','Don’t Suggest Again'],['recording','Don’t Suggest This Recording']].map(([mode,label])=>
   '<button class="button tiny" type="button" data-exclusion-mode="'+mode+'" data-exclusion-track="'+id+'" data-exclusion-cycle="'+cycle+'">'+label+'</button>'
  ).join('')+'</div></details>';
}
function handleRecommendationExclusion(button){
 const track=library.find(t=>String(t.id)===button.dataset.exclusionTrack);
 if(!track)return;
 const {exclusionMode:mode,exclusionCycle:cycle}=button.dataset;
 const status=document.getElementById(cycle==='swap'?'swapSuggestionHelp':cycle==='neighbor'?'moveAssistNotice':'editorTrackNotice');
 try{
  if(projectBusy||autoRecovering||importBusy||refreshBusy)throw Error('Finish the current operation before changing suggestions.');
  let note;
  if(mode==='once'){
   notThisTime(track,cycle);
   note=cycle==='next'?'Skipped for the next successful automatic rebuild.':'Hidden for this suggestion cycle.';
  }else{
   const stored=setRecommendationExclusion(track,mode);
   note=(mode==='recording'?'This recording family':'This exact track')+' will be skipped in automatic recommendations. Manual selection stays available.'+
    (stored?'':' Browser storage could not save this rule. Use an HTML backup or export the project to keep it.');
  }
  if(playlist.some(t=>t.id===track.id))note+=' The current set is unchanged.'+(selectedLock(track.id)?' Its protection takes precedence during automatic rebuilding.':'');
  if(cycle==='swap'){showSwapOptions();document.getElementById('closeSwap').focus({preventScroll:true});}
  else if(cycle==='neighbor'){renderMoveAssist();document.getElementById('suggestMoveNeighbors').focus({preventScroll:true});}
  if(status)status.textContent=note;
  else document.getElementById('notify').textContent=note;
  renderBrowser();
 }catch(error){if(status)status.textContent=error.message;}
}
function initializeExclusionManagement(root){
 root.insertAdjacentHTML('beforeend',`
 <dialog id="excludedTracksDialog" class="editor-dialog home-dialog" aria-labelledby="excludedTracksTitle" data-project-runtime>
  <header><h2 id="excludedTracksTitle">Manage Excluded Tracks</h2><button class="button" type="button" data-editor-close>Done</button></header>
  <p>Rules apply to this verified collection across sets. Manual Add, Swap, and protected songs remain available.</p>
  <label for="excludedTracksSearch">Search by title, artist or scope</label><input id="excludedTracksSearch" type="search">
  <div class="actions"><button class="button" type="button" id="restoreSelectedExclusions">Restore selected</button><button class="button" type="button" id="restoreAllExclusions">Restore all in this collection</button></div>
  <p id="excludedTracksStatus" role="status"></p><div id="excludedTracksList" class="editor-secondary-actions"></div>
 </dialog>`);
 const el=id=>document.getElementById(id);
 const dialog=el('excludedTracksDialog'),search=el('excludedTracksSearch'),list=el('excludedTracksList'),status=el('excludedTracksStatus');
 let selected=new Set(),visible=[];
 function render(){
  const entries=currentExclusions()?.entries||[],query=search.value.trim().toLowerCase();
  const resolved=resolveExclusionTracks(entries);
  const families=new Set(entries.some(e=>e.mode==='recording')?library.map(recordingKey):[]);
  visible=entries.filter(e=>[e.title,e.artist,e.mode==='recording'?'recording family':'exact track'].some(s=>s.toLowerCase().includes(query)));
  list.replaceChildren(...visible.map((entry,index)=>{
   const row=document.createElement('div'),label=document.createElement('label'),box=document.createElement('input'),restore=document.createElement('button');
   const key=exclusionKey(entry),hint=entry.mode==='recording'?'Recording family':'Exact track';
   const match=entry.mode==='recording'?families.has(resolvedRecordingExclusionKey(entry)):resolved.has(entry);
   box.type='checkbox';box.checked=selected.has(key);box.dataset.exclusionSelect=String(index);
   label.append(box,' '+entry.title+' · '+entry.artist+' · '+hint+(match?'':' · No corroborated match in current XML'));
   restore.type='button';restore.className='button';restore.dataset.restoreExclusion=String(index);restore.textContent='Restore';
   restore.setAttribute('aria-label','Restore '+entry.title+' · '+hint);
   row.append(label,restore);
   return row;
  }));
  el('restoreSelectedExclusions').disabled=!selected.size;
  el('restoreAllExclusions').disabled=!entries.length;
  if(!visible.length)list.textContent=entries.length?'No exclusions match that search.':'This collection has no exclusions.';
 }
 function restore(keys){
  try{
   if(projectBusy||autoRecovering||importBusy||refreshBusy)throw Error('Finish the current operation before changing exclusions.');
   const remaining=(currentExclusions()?.entries||[]).filter(entry=>!keys.has(exclusionKey(entry)));
   const stored=saveExclusionEntries(remaining);
   selected=new Set();render();
   status.textContent='Restored '+keys.size+' recommendation rule(s).'+(stored?'':' Browser storage could not save this change. Export a new backup.');
   renderBrowser();search.focus({preventScroll:true});
  }catch(error){status.textContent=error.message;}
 }
 el('manageExcludedTracks').addEventListener('click',()=>{
  selected=new Set();search.value='';status.textContent='';render();dialog.showModal();search.focus();
 });
 search.addEventListener('input',render);
 list.addEventListener('change',event=>{
  const index=event.target.dataset.exclusionSelect;
  if(index===undefined)return;
  const key=exclusionKey(visible[Number(index)]);
  if(event.target.checked)selected.add(key);else selected.delete(key);
  el('restoreSelectedExclusions').disabled=!selected.size;
 });
 list.addEventListener('click',event=>{
  const index=event.target.closest('[data-restore-exclusion]')?.dataset.restoreExclusion;
  if(index!==undefined)restore(new Set([exclusionKey(visible[Number(index)])]));
 });
 el('restoreSelectedExclusions').addEventListener('click',()=>{if(confirm('Restore the selected recommendation rules?'))restore(selected);});
 el('restoreAllExclusions').addEventListener('click',()=>{
  if(confirm('Restore all tracks and recording families for automatic suggestions in this collection?'))
   restore(new Set((currentExclusions()?.entries||[]).map(exclusionKey)));
 });
 document.addEventListener('click',event=>{const button=event.target.closest('[data-exclusion-mode]');if(button)handleRecommendationExclusion(button);});
}
