document.querySelector('#copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(csv());document.querySelector('#notify').textContent='Setlist copied.'}catch{document.querySelector('#notify').textContent='Clipboard unavailable. Use Download CSV instead.'}});
document.querySelector('#download').addEventListener('click',()=>{const blob=new Blob(['\ufeff'+csv()],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`${cfg.duration}min_Full_Library_House_Tech_House.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});


// Running-order replacement controls: event delegation survives rerenders.
document.getElementById('suggestMoveNeighbors').addEventListener('click',suggestMoveNeighbors);
document.getElementById('reflowAroundMoved').addEventListener('click',reflowAroundMoved);
document.getElementById('restoreReflow').addEventListener('click',restorePreReflow);
document.getElementById('dismissMoveAssist').addEventListener('click',()=>{moveAssist=null;lastReflow=null;renderMoveAssist();});
document.getElementById('moveNeighborSuggestions').addEventListener('click',e=>{
 const btn=e.target.closest('[data-move-swap-id]');if(btn){
  const slot=Number(btn.dataset.moveSwapSlot),id=btn.dataset.moveSwapId;
  if(moveAssist&&String(playlist[moveAssist.index]?.id)===String(id))return;
  changePin(slot,id);
  if(moveAssist){moveAssist.show=true;renderMoveAssist();document.getElementById('moveAssistNotice').textContent='Neighbor replaced. The moved track remains fixed.';}
  return;
 }
 const browse=e.target.closest('[data-move-browse]');if(browse)openSwapPicker(Number(browse.dataset.moveBrowse));
});
document.getElementById('tbody').addEventListener('click',e=>{
 const swap=e.target.closest('[data-swap-slot]'),unpinBtn=e.target.closest('[data-unpin-slot]'),shift=e.target.closest('[data-shift]'),remove=e.target.closest('[data-remove-slot]');
 if(remove){removeTrack(Number(remove.dataset.removeSlot));return;}
 if(shift){moveTrack(Number(shift.dataset.index),Number(shift.dataset.index)+Number(shift.dataset.shift));return;}
 if(swap)openSwapPicker(Number(swap.dataset.swapSlot));
 else if(unpinBtn)unpin(Number(unpinBtn.dataset.unpinSlot));
});
document.getElementById('tbody').addEventListener('change',e=>{const rating=e.target.closest('[data-energy-track]');if(rating){setTrackEnergy(rating.dataset.energyTrack,rating.value);return;}const lock=e.target.closest('[data-lock-track]');if(lock){setSongLock(lock.dataset.lockTrack,lock.value);return;}const sel=e.target.closest('[data-move-index]');if(sel)moveTrack(Number(sel.dataset.moveIndex),Number(sel.value));});
// Pointer-based drag handles also work with touch; up/down and position selects remain accessible alternatives.
document.getElementById('tbody').addEventListener('pointerdown',e=>{const handle=e.target.closest('.drag-handle');if(!handle||(e.pointerType==='mouse'&&e.button!==0))return;
 const row=handle.closest('tr[data-row-slot]');if(!row)return;
 pointerReorder={from:Number(row.dataset.rowSlot),startX:e.clientX,startY:e.clientY,to:null,handle};
 if(handle.setPointerCapture)handle.setPointerCapture(e.pointerId);
 e.preventDefault();
});
document.addEventListener('pointermove',e=>{if(!pointerReorder)return;
 if(Math.hypot(e.clientX-pointerReorder.startX,e.clientY-pointerReorder.startY)<5)return;
 const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('#tbody tr[data-row-slot]');
 document.querySelectorAll('#tbody tr.drop-target').forEach(x=>x.classList.remove('drop-target'));
 if(target){pointerReorder.to=Number(target.dataset.rowSlot);target.classList.add('drop-target');}else pointerReorder.to=null;
});
document.addEventListener('pointerup',e=>{if(!pointerReorder)return;
 const {from,to}=pointerReorder;pointerReorder=null;document.querySelectorAll('#tbody tr.drop-target').forEach(x=>x.classList.remove('drop-target'));
 if(to!==null&&to!==from)moveTrack(from,to);
});
document.addEventListener('pointercancel',()=>{pointerReorder=null;document.querySelectorAll('#tbody tr.drop-target').forEach(x=>x.classList.remove('drop-target'));});
document.getElementById('tbody').addEventListener('dragstart',e=>{const row=e.target.closest('tr[data-row-slot]');if(!row)return;dragOrigin=Number(row.dataset.rowSlot);row.classList.add('dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(dragOrigin));});
document.getElementById('tbody').addEventListener('dragover',e=>{const row=e.target.closest('tr[data-row-slot]');if(row&&dragOrigin!==null){e.preventDefault();e.dataTransfer.dropEffect='move';document.querySelectorAll('#tbody tr.drop-target').forEach(x=>x.classList.remove('drop-target'));row.classList.add('drop-target');}});
document.getElementById('tbody').addEventListener('drop',e=>{const row=e.target.closest('tr[data-row-slot]');if(row&&dragOrigin!==null){e.preventDefault();const origin=dragOrigin;dragOrigin=null;moveTrack(origin,Number(row.dataset.rowSlot));}document.querySelectorAll('#tbody tr.drop-target').forEach(x=>x.classList.remove('drop-target'));});
document.getElementById('tbody').addEventListener('dragend',()=>{dragOrigin=null;document.querySelectorAll('#tbody tr.drop-target,#tbody tr.dragging').forEach(x=>x.classList.remove('drop-target','dragging'));});
document.getElementById('catalogue').addEventListener('click',e=>{const btn=e.target.closest('[data-add-track]');if(btn&&!btn.disabled)openAddPicker(btn.dataset.addTrack);});
document.getElementById('addPlacements').addEventListener('click',e=>{const btn=e.target.closest('[data-recommended-position]');if(btn){document.getElementById('addPosition').value=btn.dataset.recommendedPosition;showPositionDetail();}});
document.getElementById('addPosition').addEventListener('change',showPositionDetail);
document.getElementById('confirmAdd').addEventListener('click',confirmAddPicker);
document.getElementById('closeAdd').addEventListener('click',closeAddPicker);
document.getElementById('addBackdrop').addEventListener('click',e=>{if(e.target.id==='addBackdrop')closeAddPicker();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.getElementById('addBackdrop').hidden)closeAddPicker();});
document.getElementById('undoOrder').addEventListener('click',()=>{if(!manualUndo.length)return;cfg.manualOrder=manualUndo.pop();const lockState=lockUndo.pop();if(lockState){cfg.locks=lockState.locks;cfg.pins=lockState.pins;saveSongLocks();keepSwaps();}saveManualOrder();render();document.getElementById('notify').textContent='Last manual edit undone.';});
document.getElementById('clearOrder').addEventListener('click',()=>{if(Array.isArray(cfg.manualOrder)&&confirm('Return to automatic generation? This discards manual additions and custom track order. Previously pinned swaps are retained.'))clearManualOrder();});
document.getElementById('swapResults').addEventListener('click',e=>{const b=e.target.closest('[data-use-track]');if(b&&!b.disabled&&swapSlot!==null)changePin(swapSlot,b.dataset.useTrack);});
document.querySelectorAll('[data-swap-tab]').forEach(b=>b.addEventListener('click',()=>setSwapTab(b.dataset.swapTab)));
document.getElementById('swapSearch').addEventListener('input',showSwapOptions);
document.getElementById('closeSwap').addEventListener('click',closeSwapPicker);
document.getElementById('swapBackdrop').addEventListener('click',e=>{if(e.target.id==='swapBackdrop')closeSwapPicker();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.getElementById('swapBackdrop').hidden)closeSwapPicker();});
document.getElementById('undoSwap').addEventListener('click',()=>{if(!swapUndo.length)return;const undone=swapUndo.pop();cfg.pins=undone.pins;cfg.locks=undone.locks||cfg.locks;cfg.manualOrder=undone.manualOrder;saveSongLocks();keepSwaps();saveManualOrder();render();document.getElementById('notify').textContent='Last pin change undone.';});
document.getElementById('clearSongLocks').addEventListener('click',()=>{if(!cfg.locks.length&&!cfg.pins.length)return;if(!confirm('Unlock all protected songs? They can then be replaced on refresh.'))return;cfg.locks=[];cfg.pins=[];saveSongLocks();keepSwaps();render();document.getElementById('notify').textContent='All songs unlocked.';});
document.getElementById('clearSwaps').addEventListener('click',()=>{if(!cfg.pins.length)return;pushUndo();cfg.pins=[];keepSwaps();render();document.getElementById('notify').textContent='All pinned replacements cleared. Automatic track selection restored.';});

// Preferred artists and sound reference controls.
document.querySelector('#artistAdd').addEventListener('click',()=>addArtist(document.querySelector('#artistSearch').value));
document.querySelector('#artistSearch').addEventListener('input',renderSuggestions);
document.querySelector('#artistSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const first=document.querySelector('#artistSuggestions button');addArtist(first?artistDisplay.get(first.dataset.artistId):document.querySelector('#artistSearch').value);}if(e.key==='Escape')document.querySelector('#artistSuggestions').innerHTML='';});
document.querySelectorAll('#artistIdeas button').forEach(b=>b.addEventListener('click',()=>addArtist(b.dataset.artist)));
document.querySelector('#influence').addEventListener('input',e=>{cfg.influence=Number(e.target.value);render();savePrefs()});
document.querySelector('#featureArtists').addEventListener('change',e=>{cfg.featureArtists=e.target.checked;render();savePrefs()});
document.querySelector('#exportArtistPrefs').addEventListener('click',downloadPrefs);
document.querySelector('#importArtistPrefs').addEventListener('change',e=>{loadPreferenceFile(e.target.files[0]);e.target.value='';});
document.querySelector('#clearArtists').addEventListener('click',()=>{cfg.preferredArtists=[];cfg.manualStyles={};render();savePrefs()});
