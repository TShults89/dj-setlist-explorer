
function pinnedAt(i){return currentPinSlots.get(i)||null;}
function pushUndo(){swapUndo.push({frame:selectionFrame(),pins:pinSnapshot(),locks:lockSnapshot(),manualOrder:Array.isArray(cfg.manualOrder)?[...cfg.manualOrder]:null});if(swapUndo.length>40)swapUndo.shift();}
function changePin(slot,trackId){return runEditorCommand(()=>{
 if(!playlist[slot])return;
 const candidate=library.find(t=>String(t.id)===String(trackId));if(!candidate)return;
 const status=swapEligibility(candidate,slot);
 if(status)return document.getElementById('notify').textContent='Cannot use that track: '+status;
 if(selectedLock(playlist[slot].id))throw new ConstraintError('Unlock the protected song before replacing it.');
 pushUndo();clearAutoSnapshot();const ids=playlist.map(track=>String(track.id));ids[slot]=String(trackId);if(Array.isArray(cfg.manualOrder))cfg.manualOrder=ids;const previousPin=pinnedAt(slot)?.pin;const replacedId=String(playlist[slot].id);cfg.locks=lockSnapshot().filter(l=>l.id!==replacedId&&l.id!==String(trackId));
 cfg.pins=pinSnapshot().filter(p=>!(previousPin&&p.id===previousPin.id&&Math.abs(p.position-previousPin.position)<.000001));
 cfg.pins.push({id:String(trackId),slot,position:playlist.length>1?slot/(playlist.length-1):0});
 if(!Array.isArray(cfg.manualOrder))adoptAutoSnapshot(ids);
 closeSwapPicker();updateAndRender();document.getElementById('notify').textContent='Replaced track '+(slot+1)+' with '+candidate.title+'. This slot is now pinned.';
},'swap');}

function unpin(slot){return runEditorCommand(()=>{const pin=pinnedAt(slot)?.pin;if(!pin)return;pushUndo();clearAutoSnapshot();cfg.pins=pinSnapshot().filter(p=>!(p.id===pin.id&&Math.abs(p.position-pin.position)<.000001));updateAndRender();document.getElementById('notify').textContent='Replacement unpinned. Automatic selection restored for that position.';},'protection');}
function swapEligibility(t,slot){
 if(playlist[slot]&&selectedLock(playlist[slot].id))return 'Unlock the protected song before replacing it';
 if(!t||!Number.isFinite(t.bpm)||t.bpm<=0)return 'No usable BPM';
 if(t.stream&&!cfg.allowStreams)return 'Apple Music reference: turn on “Also include Apple Music references” first';
 if((t.sample||t.seconds<100)&&!cfg.allowSamples)return 'Short or sampler track: turn on “Include short / sampler tracks” first';
 if(!cfg.allGenres&&!['tech','house','groovy','bass','unknown'].includes(tagType(t)))return 'Current genre filter excludes this track';
 if(playlist[slot]&&String(playlist[slot].id)===String(t.id))return 'Already at this position';
 if(playlist[slot]&&recordingKey(playlist[slot])===recordingKey(t))return 'Equivalent recording already at this position';
 if(playlist.some((p,i)=>i!==slot&&(String(p.id)===String(t.id)||recordingKey(p)===recordingKey(t))))return 'Already in the running order';
 return unresolvedCreditAdditionIssue(t,playlist.filter((_,i)=>i!==slot));
}
function swapMetric(t,slot){
 const prev=playlist[slot-1],next=playlist[slot+1];const pos=slot/Math.max(1,playlist.length-1),b=desiredBpm(pos),e=desiredEnergy(pos);
 let score=quality(t)*1.2-Math.abs(t.bpm-b)*3.8-Math.abs(energyGuess(t)-e)*10.5+preferenceImpact(t);
 const original=playlist[slot];if(original){if(t.genre&&t.genre===original.genre)score+=10;else if(tagType(t)===tagType(original))score+=5;else if(tagType(t)==='other'||tagType(t)==='dance')score-=15;}
 if(['tech','house','groovy','bass'].includes(tagType(t)))score+=7;else if(tagType(t)==='other')score-=28;
 let hits=0,total=0;
 for(const neighbor of [prev,next])if(neighbor){total++;const keyGood=match(neighbor.key,t.key);if(keyGood){score+=38;hits++;}else score-=camel(t.key)&&camel(neighbor.key)?16:4;
   const delta=Math.abs(neighbor.bpm-t.bpm);score-=Math.max(0,delta-1)*6;
 }
 const artist=(t.artist||'').split(/[,/&]/)[0].toLowerCase().trim();
 if(artist.length>4&&[prev,next].some(n=>n&&n.artist.toLowerCase().includes(artist)))score-=10;
 if(t.seconds/60<Math.max(1.25,cfg.interval-1.35))score-=21;
 return {score,hits,total,delta:t.bpm-b,fit:artistSimilarity(t)};
}
function swapReason(t,slot,metric){
 let parts=[`${metric.hits}/${metric.total} adjacent keys compatible`,`${t.bpm} BPM`];
 const prev=playlist[slot-1],next=playlist[slot+1];
 if(prev)parts.push(`${(t.bpm-prev.bpm)>=0?'+':''}${Number((t.bpm-prev.bpm).toFixed(1))} vs prior`);
 if(next)parts.push(`${(next.bpm-t.bpm)>=0?'+':''}${Number((next.bpm-t.bpm).toFixed(1))} into next`);
 if(Math.abs(metric.delta)>8)parts.push('Large tempo difference — audition transition');
 if(soundProfiles.length&&metric.fit.score>.3)parts.push(metric.fit.label+' · '+Math.round(metric.fit.score*85)+'% fit');
 return parts.join(' · ');
}
// Rank with the existing score first, then keep its best eligible representative
// per recording family. Apply the cap last so copies cannot consume the list.
function rankedReplacementCandidates(slot,include=()=>true,limit=12,cycle='swap'){
 if(!Number.isInteger(slot)||!playlist[slot])return [];
 const families=new Set(),ids=new Set();
 return filterRecommendationPool(cycle).filter(t=>!swapEligibility(t,slot)&&include(t))
  .map(track=>({track,metric:swapMetric(track,slot)}))
  .sort((a,b)=>b.metric.score-a.metric.score)
  .filter(({track})=>{const family=recordingKey(track),id=String(track.id);if(families.has(family)||ids.has(id))return false;families.add(family);ids.add(id);return true;})
  .slice(0,limit);
}
function suggestedSwapGenreAllowed(track){
 if(['tech','house','groovy','bass','unknown'].includes(tagType(track)))return true;
 // Explore already admits these explicit tags in its generation pool. Keep
 // legacy filters, mixed tags, and the broader taxonomy on their current policy.
 return cfg.style==='explore'&&cfg.allGenres&&
  /^(techno|trance|drum (?:&|and) bass)$/i.test(track.genre.trim());
}
function showSwapOptions(){
 if(swapSlot===null||!playlist[swapSlot])return;
 const results=document.getElementById('swapResults');const query=document.getElementById('swapSearch').value.trim();
 let candidates;
 if(swapTab==='suggested'){
  candidates=rankedReplacementCandidates(swapSlot,suggestedSwapGenreAllowed).map(({track:t,metric})=>({t,metric}));
 }else{
  if(!query){results.innerHTML='<div class="swap-empty">Search by song or artist to browse all '+library.length.toLocaleString()+' Rekordbox entries.</div>';return;}
  candidates=searchLibraryTracks(query,{metadata:true}).slice(0,60).map(t=>({t,metric:swapMetric(t,swapSlot)}));
 }
 results.innerHTML=candidates.length?candidates.map(({t,metric})=>{
  const reason=swapReason(t,swapSlot,metric),disabled=swapEligibility(t,swapSlot);
  const label=disabled?disabled:reason;
  return `<div class="swap-choice"><div class="swap-choice-main"><div class="track-name">${escapeHTML(t.title)}</div><div class="artist">${escapeHTML(t.artist||'Artist not provided')} · ${escapeHTML(t.genre||'Unlabeled')} · ${t.bpm} BPM · ${escapeHTML(camel(t.key)||t.key||'Unknown key')}</div><div class="swap-reason">${escapeHTML(label)}</div>${swapTab==='suggested'?exclusionActions(t,'swap'):''}</div><button class="button ${disabled?'':'primary'}" type="button" data-use-track="${escapeHTML(t.id)}" ${disabled?'disabled title="'+escapeHTML(disabled)+'"':''}>${disabled?'Unavailable':'Use track'}</button></div>`;
 }).join(''):'<div class="swap-empty">No matching alternatives. Try another artist or title.</div>';
}
function openSwapPicker(slot){if(!playlist[slot])return;if(typeof editorExperience!=='undefined')editorExperience?.closeTrackTool();swapPreviousFocus=document.activeElement;swapSlot=slot;swapTab='suggested';
 document.getElementById('swapSuggestionHelp').textContent='Suggested alternatives favor tempo, neighboring keys, and musical direction.';
 const t=playlist[slot],prev=playlist[slot-1],next=playlist[slot+1],backdrop=document.getElementById('swapBackdrop');
 document.getElementById('swapTitle').textContent='Replace track '+(slot+1);
 document.getElementById('swapCurrent').textContent=t.title+' · '+(t.artist||'Artist unknown')+' · '+t.bpm+' BPM';
 const info=[prev?'Previous: '+prev.title+' ('+prev.bpm+' BPM, '+(camel(prev.key)||'?')+')':'Opening track',next?'Next: '+next.title+' ('+next.bpm+' BPM, '+(camel(next.key)||'?')+')':'Closing track'];
 document.getElementById('swapContext').textContent=info.join('   →   ');
 document.getElementById('swapSearch').value='';backdrop.hidden=false;document.body.style.overflow='hidden';setSwapTab('suggested');document.getElementById('closeSwap').focus();
}
function setSwapTab(tab){
 swapTab=tab;
 document.querySelectorAll('[data-swap-tab]').forEach(button=>button.classList.toggle('active',button.dataset.swapTab===tab));
 const focused=typeof editorExperience!=='undefined'&&editorExperience?.setReplacementLibrary(tab==='manual');
 const search=document.getElementById('swapSearch'),results=document.getElementById('swapResults');
 search.hidden=tab!=='manual'||focused;
 results.hidden=!!focused;
 document.getElementById('swapSuggestionHelp').hidden=tab==='manual';
 if(!focused){
  showSwapOptions();
  if(tab==='manual')search.focus();
 }
}
function closeSwapPicker(){
 const backdrop=document.getElementById('swapBackdrop');
 backdrop.hidden=true;
 document.body.style.overflow='';
 swapSlot=null;
 finishRecommendationCycle('swap');
 if(typeof editorExperience!=='undefined'&&editorExperience)editorExperience.closeReplacementLibrary(swapPreviousFocus);
 else if(swapPreviousFocus?.isConnected)swapPreviousFocus.focus({preventScroll:true});
}
function renderSwapState(){const activePins=pinSnapshot().filter(p=>playlist.some(t=>String(t.id)===p.id)).length;document.getElementById('swapsCount').textContent=activePins+' pinned replacement'+(activePins===1?'':'s')+(cfg.pins.length>activePins?' · '+(cfg.pins.length-activePins)+' unavailable in current scope':'');document.getElementById('undoSwap').disabled=!swapUndo.length;document.getElementById('clearSwaps').disabled=!cfg.pins.length;}
