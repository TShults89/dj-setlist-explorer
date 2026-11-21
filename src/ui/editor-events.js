document.querySelector('#copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(csv());document.querySelector('#notify').textContent='Setlist copied.'}catch{document.querySelector('#notify').textContent='Clipboard unavailable. Use Download CSV instead.'}});
document.querySelector('#download').addEventListener('click',()=>{const blob=new Blob(['\ufeff'+csv()],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${cfg.duration}min_Full_Library_House_Tech_House.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});


// Running-order replacement controls: event delegation survives rerenders.
document.getElementById('suggestMoveNeighbors').addEventListener('click',suggestMoveNeighbors);
document.getElementById('reflowAroundMoved').addEventListener('click',reflowAroundMoved);
document.getElementById('restoreReflow').addEventListener('click',restorePreReflow);
document.getElementById('dismissMoveAssist').addEventListener('click',()=>{moveAssist=null;lastReflow=null;finishRecommendationCycle('neighbor');renderMoveAssist();});
document.getElementById('moveNeighborSuggestions').addEventListener('click',e=>{
 const btn=e.target.closest('[data-move-swap-id]');if(btn){
  const slot=Number(btn.dataset.moveSwapSlot),id=btn.dataset.moveSwapId;
  if(moveAssist&&String(playlist[moveAssist.index]?.id)===String(id))return;
  if(changePin(slot,id)&&String(playlist[slot]?.id)===id&&moveAssist){moveAssist.show=true;renderMoveAssist();document.getElementById('moveAssistNotice').textContent='Neighbor replaced. The moved track remains fixed.';}
  return;
 }
 const browse=e.target.closest('[data-move-browse]');if(browse)openSwapPicker(Number(browse.dataset.moveBrowse));
});
document.getElementById('addPlacements').addEventListener('click',e=>{const btn=e.target.closest('[data-recommended-position]');if(btn){document.getElementById('addPosition').value=btn.dataset.recommendedPosition;showPositionDetail();}});
document.getElementById('addPosition').addEventListener('change',showPositionDetail);
document.getElementById('confirmAdd').addEventListener('click',confirmAddPicker);
document.getElementById('closeAdd').addEventListener('click',closeAddPicker);
document.getElementById('addBackdrop').addEventListener('click',e=>{if(e.target.id==='addBackdrop')closeAddPicker();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.getElementById('addBackdrop').hidden){e.preventDefault();closeAddPicker();}});
document.getElementById('undoOrder').addEventListener('click',()=>{try{undoLatestEdit();}catch(e){importNotice('Undo failed: '+e.message,'error');}});
document.getElementById('clearOrder').addEventListener('click',()=>{if(Array.isArray(cfg.manualOrder)&&confirm('Return to automatic generation? This discards manual additions and custom track order. Previously pinned swaps are retained.'))clearManualOrder();});
document.getElementById('swapResults').addEventListener('click',e=>{const b=e.target.closest('[data-use-track]');if(b&&!b.disabled&&swapSlot!==null)changePin(swapSlot,b.dataset.useTrack);});
document.querySelectorAll('[data-swap-tab]').forEach(b=>b.addEventListener('click',()=>setSwapTab(b.dataset.swapTab)));
document.getElementById('swapSearch').addEventListener('input',showSwapOptions);
document.getElementById('closeSwap').addEventListener('click',closeSwapPicker);
document.getElementById('swapBackdrop').addEventListener('click',e=>{if(e.target.id==='swapBackdrop')closeSwapPicker();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.getElementById('swapBackdrop').hidden){e.preventDefault();closeSwapPicker();}});
document.getElementById('undoSwap').addEventListener('click',()=>{try{undoSwapEdit();}catch(e){importNotice('Undo failed: '+e.message,'error');}});
document.getElementById('clearSongLocks').addEventListener('click',()=>{if(!cfg.locks.length&&!cfg.pins.length)return;if(!confirm('Remove all additional locks and pins? Must-Play requirements and their configured fixed positions remain.'))return;if(changeSettings(()=>{cfg.locks=[];cfg.pins=[];}))document.getElementById('notify').textContent='Additional locks and pins removed. Must-Play requirements remain; change them in Configure → Must-Play Tracks.';});
document.getElementById('clearSwaps').addEventListener('click',()=>{if(!cfg.pins.length)return;if(runEditorCommand(()=>{pushUndo();cfg.pins=[];clearAutoSnapshot();updateAndRender();}))document.getElementById('notify').textContent='All pinned replacements cleared.';});

// Preferred artists and sound reference controls.
document.querySelector('#artistAdd').addEventListener('click',()=>addArtist(document.querySelector('#artistSearch').value));
document.querySelector('#artistSearch').addEventListener('input',renderSuggestions);
document.querySelector('#artistSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const first=document.querySelector('#artistSuggestions button');addArtist(first?artistDisplay.get(first.dataset.artistId):document.querySelector('#artistSearch').value);}if(e.key==='Escape')document.querySelector('#artistSuggestions').innerHTML='';});
document.querySelectorAll('#artistIdeas button').forEach(b=>b.addEventListener('click',()=>addArtist(b.dataset.artist)));
document.querySelector('#influence').addEventListener('input',e=>{if(changeSettings(()=>{cfg.influence=Number(e.target.value);}))savePrefs()});
document.querySelector('#featureArtists').addEventListener('change',e=>{if(changeSettings(()=>{cfg.featureArtists=e.target.checked;}))savePrefs()});
document.querySelector('#exportArtistPrefs').addEventListener('click',()=>downloadPrefs());
document.querySelector('#importArtistPrefs').addEventListener('change',e=>{loadPreferenceFile(e.target.files[0]);e.target.value='';});
document.querySelector('#clearArtists').addEventListener('click',()=>{if(changeSettings(()=>{cfg.preferredArtists=[];cfg.manualStyles={};}))savePrefs()});
