function placeAnalysis(t,index){const n=playlist.length;const prev=index>0?playlist[index-1]:null,next=index<n?playlist[index]:null;
 const position=index/Math.max(1,n),tempo=desiredBpm(position),energy=desiredEnergy(position);
 let score=quality(t)*.6+preferenceImpact(t)*.75-Math.abs(t.bpm-tempo)*5-Math.abs(energyGuess(t)-energy)*7;
 const details=[],neighbors=[prev,next].filter(Boolean);let compatible=0,known=0,unknownTempo=0;
 for(let other of neighbors){const gap=tempoDelta(other,t),good=match(other.key,t.key),haveKeys=!!(camel(other.key)&&camel(t.key));
   if(haveKeys){known++;if(good){compatible++;score+=32}else score-=17;}else score-=4;
   if(gap===null)unknownTempo++;
   else score-=Math.max(0,Math.abs(gap)-1)*8;
 }
 if(prev&&next){const existingCompatible=match(prev.key,next.key);if(existingCompatible)score-=9;}
 if(index===0&&t.bpm>cfg.start+6)score-=10;
 if(index===n&&t.bpm<cfg.peak-7)score-=10;
 const fmt=(x)=>x.title+' ('+tempoLabel(x)+', '+(camel(x.key)||'?')+')';
 details.push(prev?'After '+fmt(prev):'Opening track');details.push(next?'Before '+fmt(next):'Closing track');
 details.push(keyEvidenceLabel({compatible,known,unknown:neighbors.length-known},'neighboring'));
 if(neighbors.length)details.push('BPM gap'+(neighbors.length>1?'s':'')+': '+neighbors.map(x=>{const gap=tempoDelta(x,t);return gap===null?'unknown':Number(Math.abs(gap).toFixed(1));}).join(' / '));
 return {index,score,details:details.join(' · '),compatible,known,unknownTempo};
}
function addEligibility(t){if(!t)return 'Track not found';if(!Number.isFinite(t.bpm)||t.bpm<=0)return 'No usable BPM';
 if(t.stream&&!cfg.allowStreams)return 'Apple Music references are excluded. Enable under Advanced library exclusions and reimport XML';
 if((t.sample||t.seconds<100)&&!cfg.allowSamples)return 'Enable “Include short / sampler tracks” in Library scope';
 if(genreFamily(t)==='outside')return 'Non-electronic tracks are excluded from generated sets';
 if(cfg.style==='blend'&&!['tech','house','deep','afro','melodic','funky','bass','unknown'].includes(genreFamily(t)))return 'Change Musical direction to DJ-led or Explore electronic to add this style';
 if(playlist.some(x=>String(x.id)===String(t.id)||recordingKey(x)===recordingKey(t)))return 'Already in set';return unresolvedCreditAdditionIssue(t,playlist);
}
// Rank placements with fewer unknown tempo comparisons first. An unmeasured
// edge has no numeric penalty and cannot outrank a measured placement merely
// by avoiding its measured gaps. The options remain available to the editor.
function getPlacementChoices(t){return Array.from({length:playlist.length+1},(_,i)=>placeAnalysis(t,i))
 .sort((a,b)=>a.unknownTempo-b.unknownTempo||b.score-a.score);}
let addFromLibrary=false;
function insertionTracks(track,index){const tracks=[...playlist];tracks.splice(index,0,track);return tracks;}
function insertionIssue(track,index){
 try{assertProtectedSet(insertionTracks(track,index));return '';}catch(error){if(!(error instanceof ConstraintError))throw error;return error.message;}
}
function showPositionDetail(){
 if(!addCandidate)return;
 const position=document.getElementById('addPosition'),i=Number(position.value),metric=placeAnalysis(addCandidate,i);
 document.querySelectorAll('[data-recommended-position]').forEach(el=>el.classList.toggle('active',Number(el.dataset.recommendedPosition)===i));
 const issue=position.value===''?'No available position. Review the current set’s protections.':insertionIssue(addCandidate,i);
 document.getElementById('addPlacementReason').textContent=issue||'Position '+(i+1)+': '+metric.details;
 const confirm=document.getElementById('confirmAdd');confirm.disabled=!!issue;
 confirm.textContent=position.value===''?'Add track':'Add at position '+(i+1);
}
function openAddPicker(trackId,fromLibrary=false){const t=library.find(x=>String(x.id)===String(trackId));if(!t)return;
 const reason=addEligibility(t);if(reason){document.getElementById('notify').textContent='Cannot add '+t.title+': '+reason;return;}
 addCandidate=t;addFromLibrary=fromLibrary;addPreviousFocus=document.activeElement;
 const blocked=new Set();
 for(let i=0;i<=playlist.length;i++)if(insertionIssue(t,i))blocked.add(i);
 const picks=getPlacementChoices(t).filter(choice=>!blocked.has(choice.index)),options=document.getElementById('addPosition');
 document.getElementById('addTitle').textContent='Where should it go?';
 document.getElementById('addTrackDetail').textContent=`${t.title} · ${t.artist||'Artist not provided'} · ${tempoLabel(t)} · ${camel(t.key)||'Unknown key'}`;
 options.innerHTML=Array.from({length:playlist.length+1},(_,i)=>`<option value="${i}" ${blocked.has(i)?'disabled':''}>Position ${i+1} · ${i===0?'Before '+escapeHTML(playlist[0]?.title||'start'):'After '+escapeHTML(playlist[i-1].title)}${blocked.has(i)?' · unavailable':''}</option>`).join('');
 const best=picks.slice(0,3);document.getElementById('addPlacements').innerHTML=best.map((p,j)=>`<button type="button" class="placement-option" data-recommended-position="${p.index}"><div><strong>${j===0?'★ Best fit':`Option ${j+1}`} · Position ${p.index+1}</strong><small>${escapeHTML(p.details)}</small></div></button>`).join('');
 options.value=picks.length?String(picks[0].index):'';showPositionDetail();document.getElementById('addBackdrop').hidden=false;document.body.style.overflow='hidden';document.getElementById('closeAdd').focus();
}
function closeAddPicker(returnToLibrary=true){
 const id=addCandidate?.id,returnToPicker=returnToLibrary&&addFromLibrary;
 document.getElementById('addBackdrop').hidden=true;document.body.style.overflow='';addCandidate=null;addFromLibrary=false;
 if(returnToPicker&&typeof editorExperience!=='undefined')editorExperience?.returnToLibrary(id);
 else if(addPreviousFocus?.isConnected)addPreviousFocus.focus({preventScroll:true});
}
function confirmAddPicker(){const t=addCandidate;if(!t)return;const reason=addEligibility(t);if(reason){document.getElementById('addPlacementReason').textContent='Cannot add: '+reason;return;}
 const position=document.getElementById('addPosition'),i=Number(position.value);if(!position.value||!Number.isInteger(i)||i<0||i>playlist.length)return;
 const issue=insertionIssue(t,i);
 if(issue){showPositionDetail();return;}
 const next=insertionTracks(t,i).map(track=>String(track.id));
 if(!manualChange(next,'Added '+t.title+' at position '+(i+1)+'. Your order is saved, and implied row spacing has been recalculated. The configured interval is unchanged.')){
  document.getElementById('addPlacementReason').textContent=document.getElementById('libraryImportMessage').textContent;
  return;
 }
 closeAddPicker(false);
 if(typeof discoveryReady!=='undefined'&&discoveryReady){returnDiscoveryToSet(t.id);return;}
 const row=document.querySelectorAll('#tbody tr')[i];if(row){row.classList.add('just-added');row.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>row.classList.remove('just-added'),2300);}}
function renderManualState(){const active=Array.isArray(cfg.manualOrder),missing=active?cfg.manualOrder.length-manualTracks().length:0;
 document.getElementById('orderStatus').textContent=active?'Manual running order · '+playlist.length+' tracks'+(missing?' · '+missing+' missing after library update':''):'Automatic running order';
 document.getElementById('orderHelp').innerHTML=active?'Your custom order is preserved across settings changes and new variations. <b>To let the generator choose and reorder songs again, return to automatic order.</b>':'Add songs from the library, or move rows using ↑ / ↓, drag and drop, or the position selector. Your first edit switches into manual arrangement mode.';
 renderUndoAction();
 document.getElementById('clearOrder').disabled=!active;
 document.getElementById('mix').textContent=playlist.length?planningRowSpacing().toFixed(2)+'m':'—';
}
