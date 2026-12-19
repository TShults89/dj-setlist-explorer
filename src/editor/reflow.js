function neighborCandidates(slot){
 return rankedReplacementCandidates(slot,t=>!preferredDirectIds.has(t.id)||cfg.featureArtists,3,'neighbor');
}
function renderMoveAssist(){
 if(typeof requestAutoSave==='function')requestAutoSave();
 const box=document.getElementById('moveAssist');if(!box)return;
 document.getElementById('restoreReflow').hidden=!lastReflow;
 const index=moveAssist?playlist.findIndex(t=>String(t.id)===moveAssist.id):-1;
 if(index<0){box.hidden=true;return;}
 moveAssist.index=index;box.hidden=false;
 const t=playlist[index];
 document.getElementById('moveAnchor').textContent='Fixed at #'+(index+1)+' · '+tempoLabel(t)+' · '+(camel(t.key)||'Key unknown');
 document.getElementById('moveAssistDescription').textContent='“'+t.title+'” stays at track #'+(index+1)+'. Replace just the neighboring tracks, or reselect and rearrange the rest of the set to flow into and out of this position.';
 const container=document.getElementById('moveNeighborSuggestions');container.hidden=!moveAssist.show;
 if(!moveAssist.show)return;
 const sides=[{label:'Before',slot:index-1},{label:'After',slot:index+1}];
 container.innerHTML=sides.map(({label,slot})=>{
  if(slot<0||slot>=playlist.length)return '<div class="move-neighbor"><h4>'+label+' the moved track</h4><p class="current">'+(slot<0?'Start of the set':'End of the set')+'. No adjacent song on this side.</p></div>';
  const curr=playlist[slot],opts=neighborCandidates(slot);
  return `<div class="move-neighbor"><h4>${label} the moved track · #${slot+1}</h4><div class="current">Current: <b>${escapeHTML(curr.title)}</b> · ${tempoLabel(curr)} · ${escapeHTML(camel(curr.key)||'Unknown key')}</div>${opts.length?opts.map(({track,metric})=>`<div class="move-choice"><div><div class="track-name">${escapeHTML(track.title)}</div><div class="small-note">${escapeHTML(track.artist||'Unknown artist')} · ${escapeHTML(swapReason(track,slot,metric))}</div>${exclusionActions(track,'neighbor')}</div><button type="button" class="button tiny" data-move-swap-slot="${slot}" data-move-swap-id="${escapeHTML(track.id)}">Use</button></div>`).join(''):'<p class="current">No eligible replacements in the current library filters.</p>'}<button type="button" class="button tiny" data-move-browse="${slot}">Browse more alternatives</button></div>`;
 }).join('');
}
function suggestMoveNeighbors(){if(!moveAssist)return;moveAssist.show=true;renderMoveAssist();document.getElementById('moveAssistNotice').textContent='Suggested changes are optional. Your moved song stays fixed.';}
function reflowAroundMoved(){
 let rebuilt=false;
 const changed=runEditorCommand(()=>{rebuilt=performReflowAroundMoved();},'rebuild');
 if(changed&&rebuilt){finishRecommendationCycle('next');finishRecommendationCycle('neighbor');}
 return changed;
}
function performReflowAroundMoved(){
 if(!moveAssist)return;
 const index=playlist.findIndex(t=>String(t.id)===moveAssist.id),anchor=playlist[index];if(index<0||!anchor)return;
 const prior=playlist.slice(),n=prior.length;
 if(n<3)return;
 requirePlanningPeak();
 const slots=new Map([[index,anchor]]),pinIds=new Set(protectedRequests().map(x=>x.id));
 for(let i=0;i<n;i++)if(i!==index&&pinIds.has(String(prior[i].id)))slots.set(i,prior[i]);
 const otherPins=slots.size-1;
 if(otherPins && !confirm('Rebuild around “'+anchor.title+'” at #'+(index+1)+'? '+otherPins+' other pinned track(s) will stay in their current positions. Unpinned songs may be replaced or reordered. You can restore the previous set afterward.'))return;
 const frame=selectionFrame();
 lastReflow={frame,history:historyFrame(),manualOrder:[...frame.playlist],pins:pinSnapshot(),locks:lockSnapshot(),lockUndo:lockUndo.map(x=>({locks:x.locks.map(v=>({...v})),pins:x.pins.map(v=>({...v}))})),manualUndo:cloneSessionValue(manualUndo),swapUndo:swapUndo.map(x=>({...cloneSessionValue(x),pins:x.pins.map(p=>({...p})),locks:(x.locks||[]).map(p=>({...p})),manualOrder:Array.isArray(x.manualOrder)?[...x.manualOrder]:null}))};
 const output=new Array(n).fill(null),usedIds=new Set(),usedNames=new Set();
 for(const [idx,t] of slots){output[idx]=t;usedIds.add(String(t.id));usedNames.add(recordingKey(t));}
 const previousIds=new Set(prior.map(t=>String(t.id)));
 buildProfiles();
 const skipNext=exclusionMatcher(),skipNeighbor=exclusionMatcher('neighbor');
 const excluded=track=>skipNext?.(track)||skipNeighbor?.(track);
 const pool=filterPool().filter(track=>!excluded(track));
 const anchorP=index/Math.max(1,n-1),anchorBpmOffset=anchor.bpm-desiredBpm(anchorP),anchorEnergyOffset=energyGuess(anchor)-desiredEnergy(anchorP);
 const order=Array.from({length:n},(_,i)=>i).filter(i=>!slots.has(i)).sort((a,b)=>Math.abs(a-index)-Math.abs(b-index)||a-b);
 for(const i of order){
  const p=i/Math.max(1,n-1),weight=Math.exp(-Math.abs(i-index)/Math.max(2,n*.15));
  const bpm=desiredBpm(p)+anchorBpmOffset*weight,energy=desiredEnergy(p)+anchorEnergyOffset*weight;
  const neighbors=[output[i-1],output[i+1]].filter(Boolean);
  let chosen=null,best=-Infinity;
  for(const t of pool){
   if(usedIds.has(String(t.id))||usedNames.has(recordingKey(t))||(!cfg.featureArtists&&preferredDirectIds.has(t.id)))continue;
   let score=quality(t)+preferenceImpact(t)-Math.abs(t.bpm-bpm)*5.6-Math.abs(energyGuess(t)-energy)*10.5;
   if(previousIds.has(String(t.id)))score+=15;
   const ty=tagType(t);if(cfg.style==='blend')score+=(p<.2?(ty==='house'||ty==='groovy'?6:0):(ty==='tech'?7:0));
   for(const other of neighbors){
    score+=match(t.key,other.key)?29:(camel(t.key)&&camel(other.key)?-14:-3);
    score-=Math.max(0,Math.abs(t.bpm-other.bpm)-1.1)*7;
    score-=Math.max(0,Math.abs(energyGuess(t)-energyGuess(other))-1.6)*2.1;
   }
   const lead=(t.artist||'').split(/[,/&]/)[0].trim().toLowerCase();
   if(lead.length>4&&output.some((s,j)=>s&&Math.abs(j-i)<=3&&s.artist.toLowerCase().includes(lead)))score-=13;
   if(t.seconds/60<Math.max(1.25,cfg.interval-1.35))score-=17;
   score+=hash(t.id,i,cfg.variation)*3;
   if(score>best){best=score;chosen=t;}
  }
  if(!chosen){chosen=prior.find(t=>!usedIds.has(String(t.id))&&!usedNames.has(recordingKey(t))&&!excluded(t));}
  if(chosen){output[i]=chosen;usedIds.add(String(chosen.id));usedNames.add(recordingKey(chosen));}
 }
 const rebuilt=output.filter(Boolean);if(rebuilt.length!==n)throw new ConstraintError('Not enough eligible songs to rebuild all positions. Review library filters or recommendation exclusions.');
 assertRecordingSet(rebuilt);assertCreditRiskSet(rebuilt,playlist);
 pushManualUndo();cfg.manualOrder=rebuilt.map(t=>String(t.id));
 // Save the fixed moved track at its new relative position, and keep all other pinned songs at their existing slots.
 cfg.pins=pinSnapshot().filter(p=>slots.has(prior.findIndex(t=>String(t.id)===p.id))).map(p=>({...p,position:rebuilt.findIndex(t=>String(t.id)===p.id)/(n-1)}));cfg.locks=lockSnapshot().map(l=>({...l,position:rebuilt.findIndex(t=>String(t.id)===l.id)/(n-1),slot:rebuilt.findIndex(t=>String(t.id)===l.id)}));if(!selectedLock(anchor.id))cfg.locks.push({id:String(anchor.id),mode:'position',position:index/(n-1),slot:index});

 updateAndRender();moveAssist.show=true;renderMoveAssist();
 const changed=rebuilt.filter((t,i)=>String(t.id)!==String(prior[i].id)).length;
 const txt='Rebuilt '+n+' slots around “'+anchor.title+'” at #'+(index+1)+'. '+changed+' position(s) changed; '+(n-changed)+' kept the same. Other pinned songs stayed fixed. Restore is available.';
 document.getElementById('moveAssistNotice').textContent=txt;document.getElementById('notify').textContent=txt;
 return true;
}
function restorePreReflow(){
 if(!lastReflow)return;
 try{
  restoreEditorHistory(()=>{
   const saved=cloneSessionValue(lastReflow);
   if(!saved.frame||!saved.history)throw Error('This old rebuild history has no exact session frame.');
   const h=saved.history;manualUndo=h.manualUndo;lockUndo=h.lockUndo;swapUndo=h.swapUndo;lastFullRefresh=h.lastFullRefresh;lastReflow=h.lastReflow;moveAssist=h.moveAssist;
   applySelectionFrame(saved.frame);
  });

  saveSongLocks();saveManualOrder();keepSwaps();document.getElementById('notify').textContent='Exact pre-rebuild session restored.';renderUndoAction();return true;
 }catch(err){importNotice('Could not restore rebuild: '+err.message+'. Current session unchanged.','error');}
 return false;
}
