// Read-only views of the existing metadata rules. No planning or scoring writes.
function plannedDurationNote(tracks=playlist,duration=cfg.duration){
 if(!tracks.length)return '';
 const planning='Timeline starts are evenly spaced planning estimates. Cue points, playback tempo and overlap affect performance time.';
 if(tracks.some(track=>!Number.isFinite(track.seconds)||track.seconds<=0))return planning+' Some track durations are missing.';
 const nativeSeconds=tracks.reduce((seconds,track)=>seconds+track.seconds,0);
 return nativeSeconds<duration*60?planning+' The selected files total '+stamp(nativeSeconds/60)+' at original speed, before cue points or overlap, for a '+duration+' min plan.':planning;
}
function selectionDiagnostic(message){
 const severity=message.startsWith('Discovery: ')||message.startsWith('Recommendation exclusions filtered ')
  ?'info':message.startsWith('Starter set cancelled: ')?'error':'warning';
 return {message,id:null,kind:'selection',severity};
}
function setInsightData(){
 const n=playlist.length,rows=playlist.map((track,index)=>{
  const position=index/Math.max(1,n-1),previous=playlist[index-1];
  return {track,index,position,energy:energyGuess(track),target:desiredEnergy(position),
   targetBpm:desiredBpm(position),rated:energyIsRated(track),previous,
   keyState:keyTransition(previous,track).state,transition:keyDescription(previous,track),fit:artistSimilarity(track)};
 });
 const diagnostics=selectionDiagnostics.map(selectionDiagnostic);
 const information=diagnostics.filter(entry=>entry.severity==='info');
 const warnings=diagnostics.filter(entry=>entry.severity!=='info');
 for(const row of rows){
  const {track:t,index:i,energy:actual,target,previous:prev}=row;
  const add=(message,kind)=>warnings.push({message,id:String(t.id),kind,severity:'warning'});
  if(Math.abs(actual-target)>2)add('Track '+(i+1)+': energy '+actual.toFixed(1)+' vs planned '+target.toFixed(1),'energy');
  if(prev){
   const jump=Math.abs(t.bpm-prev.bpm),shift=actual-energyGuess(prev),expected=target-desiredEnergy((i-1)/Math.max(1,n-1));
   if(jump>2.6)add('Tracks '+i+'→'+(i+1)+': '+jump.toFixed(1)+' BPM jump','tempo');
   if(Math.abs(shift)>1.9)add('Tracks '+i+'→'+(i+1)+': energy '+(shift>0?'+':'')+shift.toFixed(1),'energy');
   if(expected>.2&&shift<-.7||expected<-.2&&shift>.7)add('Tracks '+i+'→'+(i+1)+': moves against planned energy','energy');
  }
 }
 return {rows,warnings,information,keys:keyEvidence(rows.map(row=>row.keyState)),rated:rows.filter(row=>row.rated).length};
}
function renderMusicalInsights(){
 const el=id=>document.getElementById(id),data=setInsightData(),{rows,warnings:operationWarnings,information,keys,rated}=data;
 const warnings=operationWarnings.filter(entry=>!entry.message.startsWith('Could not include'));
 const keyReviews=rows.filter(row=>row.keyState==='incompatible');
 const total=warnings.length+keyReviews.length;
 const preview=warnings.map(w=>w.message).concat(keyReviews.map(row=>'Tracks '+row.index+'→'+(row.index+1)+': '+row.transition));
 el('flowCheck').innerHTML='<strong>Set progression check: '+(total?total+' potential issue'+(total===1?'':'s'):'No major metadata warnings')+'</strong><div class="profile-help">Planned profile: '+escapeHTML(profileDescriptions[cfg.profile]||'')+' · '+rated+' manually rated song'+(rated===1?'':'s')+'. Musical energy is estimated until you rate/audition tracks.</div>'+(total?'<div class="profile-warn">'+preview.slice(0,5).map(escapeHTML).join(' · ')+(total>5?' · …':'')+'</div>':'');
 el('studioInsightSummary').textContent=rows.length?rows.length+' selected tracks · '+rated+' manually rated · '+keyEvidenceLabel(keys,'adjacent'):'Import a library and build a set to see musical insights.';
 el('harmonic').textContent=keyEvidenceLabel(keys,'adjacent');
 el('studioDurationNote').textContent=plannedDurationNote();
 renderPlanningDetails();
 const byId=new Map(rows.map(row=>[String(row.track.id),row]));
 // Key guidance already appears in the per-track ledger. Surface the same
 // classifications here without adding new progression rules or thresholds.
 const reviewButton=(id,title,focus)=>'<button type="button" class="button" data-insight-track="'+escapeHTML(id)+'" data-insight-focus="'+focus+'" aria-label="Review '+escapeHTML(title)+'">Review track</button>';
 const warningCards=warnings.map(w=>{
  const row=byId.get(w.id);
  const titles=row?(row.previous&&w.message.startsWith('Tracks ')?row.previous.title+' → ':'')+row.track.title:'';
  return '<div class="insight-warning" data-warning-kind="'+w.kind+'" data-severity="'+w.severity+'"><span>'+escapeHTML(w.message)+(titles?'<small>'+escapeHTML(titles)+'</small>':'')+'</span>'+(row?reviewButton(w.id,row.track.title,w.kind==='energy'?'studioRating':'studioSwap'):'<a class="button" href="#studioDirection" data-insight-config>Review settings</a>')+'</div>';
 });
 const keyCards=keyReviews.map(({track,previous,index,transition})=>'<div class="insight-key-warning" data-warning-kind="key"><span>Tracks '+index+'→'+(index+1)+': '+escapeHTML(transition)+'<small>'+escapeHTML(previous.title)+' → '+escapeHTML(track.title)+'</small></span>'+reviewButton(track.id,track.title,'studioSwap')+'</div>');
 el('studioWarnings').innerHTML=warningCards.concat(keyCards).join('')+'<p class="hint" id="insightNoWarnings">'+(rows.length?'No transitions to review in this category.':'Build a set to review its transitions.')+'</p>';
 el('studioInformation').innerHTML=information.length?'<strong>Selection information</strong><ul>'+information.map(note=>'<li data-severity="info">'+escapeHTML(note.message)+'</li>').join('')+'</ul>':'';
 el('studioInsightRows').innerHTML=rows.map(({track:t,index,energy,target,rated,transition,fit})=>{
  const id=escapeHTML(t.id),lock=selectedLock(t.id);
  return '<tr><td><strong>#'+(index+1)+' · '+escapeHTML(t.title)+'</strong><small>'+escapeHTML(t.artist||'Artist not provided')+'</small><small>'+escapeHTML(sectionLabel(index,rows.length))+' · '+(lock?.mode==='position'?'Fixed slot':lock?'Kept song':'Replaceable')+'</small></td><td>'+t.bpm+' BPM · '+escapeHTML(camel(t.key)||t.key||'Unknown key')+'<small>'+escapeHTML(transition)+'</small></td><td>'+energy.toFixed(1)+' / '+target.toFixed(1)+'<small>'+(rated?'Your rating':'Metadata estimate')+'</small></td><td>'+(soundProfiles.length?escapeHTML(fit.label||'No metadata match')+'<small>'+Math.round(fit.score*85)+'% uncalibrated metadata score</small>':'No artist guidance selected')+'</td><td><div class="insight-row-actions"><button type="button" class="button" data-insight-track="'+id+'" data-insight-focus="studioRating">Review #'+(index+1)+'</button><button type="button" class="button" data-insight-swap="'+id+'" '+(lock?'disabled title="Unlock this protected track in its editor first"':'')+'>Find replacement</button></div></td></tr>';
 }).join('');
 const names=cfg.preferredArtists.join(', ');
 el('studioArtistInsight').textContent=names?names+' · '+formatArtistInfluence(cfg.influence)+' sound influence · Direct inclusion '+(cfg.featureArtists?'on':'off')+'. '+rows.filter(r=>preferredDirectIds.has(r.track.id)).length+' selected tracks credit a preferred artist. Fit percentages are uncalibrated heuristic scores from genre, tempo, label and artist metadata. Use them as relative guidance only.':'No preferred artists selected. Add artist guidance in Build a Set to see metadata fit.';
 renderBpmJourney(rows);
 if(typeof applyInsightFilter==='function')applyInsightFilter();
 observeQ01Insights(data,{pool:el('planningPoolDetails').textContent,constraints:el('studioCurrentConstraints').textContent,harmonic:el('harmonic').textContent});
}
let planningDetailsPending=false;
function schedulePlanningDetails(){
 if(planningDetailsPending||typeof document.defaultView?.queueMicrotask!=='function')return;
 planningDetailsPending=true;
 queueMicrotask(()=>{
  planningDetailsPending=false;
  renderPlanningDetails();
 });
}
function renderPlanningDetails(){
 const byId=id=>document.getElementById(id),stages=generationPoolStages(lastPool),requests=protectedRequests();
 const counts=generationPoolReadback(stages,requests);
 byId('poolSize').textContent=counts.basic.toLocaleString();
 byId('planningPoolDetails').textContent=counts.candidates.toLocaleString()+' eligible candidate entries for free slots · '+counts.families.toLocaleString()+' distinct recording families including protected songs. '+counts.protected+' protected songs, '+counts.reserved+' pool entries reserved, '+counts.exceptions+' protected exceptions outside ordinary candidacy.';
 const issues=currentArtistInclusionIssues(playlist,stages.pool,requests);
 byId('studioCurrentConstraints').textContent=issues.length?'Unresolved preferred-artist inclusion in this order: '+issues.join('; ')+'.':'';
 byId('planningEnergyNotice').textContent=planningPeakNote();
 byId('studioTimingDefinitions').textContent=planningTimingDefinitions();
}
function renderBpmJourney(rows){
 const chart=document.getElementById('studioBpmChart');
 if(!rows.length){chart.innerHTML='<text x="20" y="90" fill="currentColor">No selected tracks yet</text>';return;}
 const values=rows.flatMap(r=>[r.track.bpm,r.targetBpm]),lo=Math.floor(Math.min(...values)-1),hi=Math.ceil(Math.max(...values)+1);
 const y=v=>145-(v-lo)/Math.max(1,hi-lo)*120,x=i=>40+680*i/Math.max(1,rows.length-1);
 const line=key=>rows.map((r,i)=>x(i)+','+y(key(r))).join(' ');
 chart.innerHTML='<title>Target and actual track tempo, '+lo+' to '+hi+' BPM</title><path d="M40 25H720M40 85H720M40 145H720" fill="none" stroke="#353743" stroke-dasharray="4 6"/><polyline points="'+line(r=>r.targetBpm)+'" stroke="#ba9bff" stroke-width="2" fill="none"/><polyline points="'+line(r=>r.track.bpm)+'" stroke="#79e3cc" stroke-width="2" fill="none"/><g fill="currentColor" font-size="11"><text x="3" y="29">'+hi+'</text><text x="3" y="149">'+lo+'</text><text x="40" y="172">Track 1</text><text x="665" y="172">Track '+rows.length+'</text></g>';
}
function initializeMusicalInsights(){
 const area=document.getElementById('studioInsights');if(!area)return;
 area.addEventListener('click',event=>{
  const track=event.target.closest('[data-insight-track]');
  if(track){reviewStudioTrack(track.dataset.insightTrack,track.dataset.insightFocus);return;}
  const swap=event.target.closest('[data-insight-swap]');
  if(swap&&!swap.disabled){const id=swap.dataset.insightSwap,index=playlist.findIndex(t=>String(t.id)===id);if(index>=0&&!selectedLock(id)){reviewStudioTrack(id,'studioSwap');openSwapPicker(index);}return;}
  const config=event.target.closest('[data-insight-config],#studioInsightArtists');
  if(config){event.preventDefault();document.body.classList.add('studio-direction-open');if(config.id==='studioInsightArtists')document.getElementById('studioArtistOptions').open=true;document.getElementById('studioWorkspace').scrollIntoView({block:'start'});document.getElementById(config.id==='studioInsightArtists'?'artistSearch':'dur').focus({preventScroll:true});}
 });
}
if(typeof document.addEventListener==='function')initializeMusicalInsights();
