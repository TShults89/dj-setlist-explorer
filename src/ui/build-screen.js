function initializeBuildScreen(host,onCommitted){
 host.insertAdjacentHTML('beforeend',`
  <form id="buildSetForm" class="build-form">
   <p id="buildDraftSummary"></p>
   <div class="build-columns">
    <section class="build-panel" aria-label="Set direction">
     <label for="buildSetName">Set title</label>
     <input id="buildSetName" data-build-field="setName" maxlength="60" autocomplete="off">
     <label for="buildDuration">Duration (minutes)</label>
     <div class="build-presets" aria-label="Duration presets">
      <button type="button" data-build-duration="60">60 min</button>
      <button type="button" data-build-duration="90">90 min</button>
      <button type="button" data-build-duration="120">120 min</button>
     </div>
     <input id="buildDuration" type="number" min="1" max="720" step="any" required data-build-field="duration">
     <label for="buildStyle">Sound / Style</label>
     <select id="buildStyle" data-build-field="style">
      <option value="blend">House + Tech House</option>
      <option value="auto">Follow preferred DJs</option>
      <option value="explore">Explore electronic</option>
     </select>
     <label for="buildProfile">Energy journey</label>
     <select id="buildProfile" data-build-field="profile"></select>
     <p id="buildProfileHint" class="hint"></p>
     <button type="button" data-build-open="buildAdvanced">Advanced Settings</button>
    </section>
    <section class="build-panel" aria-label="Artists and Must-Play Tracks">
     <h2>Preferred DJs / producers</h2>
     <p id="buildArtistSummary"></p>
     <button type="button" data-build-open="buildArtists">Choose preferred artists</button>
     <h2>Must-Play Tracks</h2>
     <p class="hint">Choose tracks before generation and set their placement below.</p>
     <button type="button" data-build-open="buildTracks">Choose Must-Play Tracks</button>
     <div id="buildRequiredList"></div>
    </section>
   </div>
   <p id="buildCountPreview" class="hint" role="status"></p>
   <p id="buildPlanningPeak" class="hint" role="status"></p>
   <p id="buildError" role="alert"></p>
   <div class="build-submit">
    <button type="submit" id="buildGenerate" class="button primary">Generate Set</button>
    <button type="button" id="buildDiscard">Discard draft</button>
    <a href="#libraryImportSection">Library &amp; recovery</a>
   </div>
  </form>
  <dialog id="buildAdvanced" class="build-dialog" aria-labelledby="buildAdvancedTitle">
   <h2 id="buildAdvancedTitle">Advanced Settings</h2>
   <div class="build-advanced-fields">
    <label>Peak energy <input type="number" min="${MIN_PLANNING_PEAK}" max="10" step="any" required data-build-field="energy" aria-describedby="buildPeakHelp"></label>
    <label>Starting BPM reference <input aria-describedby="buildTempoGuidance" type="number" min="110" max="150" step="any" required data-build-field="start"></label>
    <label>Peak BPM <input type="number" min="110" max="150" step="any" required data-build-field="peak"></label>
    <label>Average mix interval (minutes) <input type="number" min="0.1" max="120" step="any" required data-build-field="interval"></label>
   </div>
   <p id="buildPeakHelp" class="hint"></p>
   <p id="buildTempoGuidance" class="hint" aria-live="polite"></p>
   <label>Discovery mode
    <select data-build-field="discovery"><option value="balanced">Balanced</option><option value="fresh">Fresh</option><option value="deep">Deep discovery</option></select>
   </label>
   <p class="hint">Sound / Style controls the genres used for generation. Set target tempos from 110 to 150 BPM.</p>
   <label class="build-check"><input type="checkbox" data-build-field="allowStreams" aria-describedby="buildAppleImportStatus buildAppleReimport"> Include Apple Music references</label>
   <p id="buildAppleImportStatus" class="hint" role="status"></p>
   <p id="buildAppleReimport" class="hint"></p>
   <label class="build-check"><input type="checkbox" data-build-field="allowSamples"> Include short / sampler tracks</label>
   <label class="build-check"><input type="checkbox" id="buildResetRotation"> Reset track rotation history when generating</label>
   <button type="button" id="buildResetControls">Reset musical controls</button>
   <button type="button" data-build-close>Done</button>
  </dialog>
  <dialog id="buildArtists" class="build-dialog" aria-labelledby="buildArtistsTitle">
   <h2 id="buildArtistsTitle">Preferred DJs / producers</h2>
   <label for="buildArtistSearch">Search library artists</label>
   <input type="search" id="buildArtistSearch" autocomplete="off">
   <div id="buildArtistResults" class="build-results"></div>
   <button type="button" id="buildUseArtist">Use typed artist</button>
   <div id="buildArtistChoices"></div>
   <label for="buildInfluence">Artist sound influence <output id="buildInfluenceValue"></output></label>
   <input type="range" id="buildInfluence" min="0" max="100" step="1" data-build-field="influence">
   <p class="hint">Influence weights sound similarity from metadata. Follow preferred DJs also uses their genre direction.</p>
   <label class="build-check"><input type="checkbox" data-build-field="featureArtists"> Include tracks by preferred artists</label>
   <p class="hint">When generating or rebuilding, aim for one eligible song per preferred artist, including collaborations. Existing protections and musical filters still apply.</p>
   <div class="build-submit">
    <button type="button" id="buildExportPrefs">Save artist preferences (JSON)</button>
    <button type="button" id="buildImportPrefs">Import artist preferences (JSON)</button>
    <input type="file" id="buildPreferenceFile" accept=".json,application/json" hidden>
    <button type="button" id="buildClearArtists">Clear artists</button>
   </div>
   <p id="buildArtistStatus" role="status"></p>
   <button type="button" data-build-close>Done</button>
  </dialog>
  <dialog id="buildTracks" class="build-dialog" aria-labelledby="buildTracksTitle">
   <h2 id="buildTracksTitle">Must-Play Tracks</h2>
   <label for="buildTrackSearch">Search by song, artist or TrackID</label>
   <input type="search" id="buildTrackSearch" autocomplete="off">
   <p id="buildTrackStatus" role="status"></p>
   <div id="buildTrackResults" class="build-results"></div>
   <button type="button" data-build-close>Done</button>
  </dialog>
 `);
 const el=id=>document.getElementById(id);
 const form=el('buildSetForm');
 const draft=()=>cfg.buildDraft||makeBuildDraft(activeProject?'edit':'new');
 const settings=()=>draft().settings;
 function updateDraft(action){
  const pending=draft();
  action(pending);
  setBuildDraft(pending);
  el('buildError').textContent='';
  renderSummary();
 }
 function renderSummary(){
  const pending=draft(),s=pending.settings;
  el('buildDraftSummary').textContent=pending.mode==='edit'
   ?'Edit Set Direction · Changes apply together when the rebuild succeeds.'
   :'Generate Set starts a new Undo history. Open a previous saved set in My Saved Sets, or find the prior working set in Browser recovery.';
  if(pending.mode==='edit'&&cfg.mustPlayDraft!=null){
   el('buildDraftSummary').textContent+=' Includes queued Must-Play choices from Compatibility.';
  }
  el('buildGenerate').textContent=pending.mode==='edit'?'Apply & rebuild':'Generate Set';
  el('buildAppleImportStatus').textContent=`Apple Music retention on XML import is ${cfg.allowStreams?'on':'off'}.`+
   (s.allowStreams!==cfg.allowStreams?` This change is pending until ${el('buildGenerate').textContent} succeeds.`:'');
  el('buildAppleReimport').textContent=library.length
   ?'To recover previously excluded references, enable this setting and apply the draft. Then go to Home / My Music → Import / update XML and reimport the original XML.'
   :EMPTY_LIBRARY_APPLE_REIMPORT+'.';
  el('buildGenerate').disabled=!library.length;
  el('buildDiscard').disabled=!cfg.buildDraft;
  el('buildProfileHint').textContent=(profileDescriptions[s.profile]||'')+' '+bpmOpeningGuidance(s);
  el('buildTempoGuidance').textContent=bpmOpeningGuidance(s);
  renderPlanningPreview(s);
  el('buildArtistSummary').textContent=s.preferredArtists.join(', ')||'No preferred artists selected.';
  el('buildInfluenceValue').textContent=formatArtistInfluence(s.influence);
  for(const button of host.querySelectorAll('[data-build-duration]')){
   button.setAttribute('aria-pressed',String(Number(button.dataset.buildDuration)===s.duration));
  }
  if(!library.length)el('buildError').textContent='Import a Rekordbox library in Home & My Music to generate a set.';
 }
 function renderPlanningPreview(s){
  const counts=generationTrackCounts(s);
  el('buildCountPreview').textContent=counts.requested===counts.effective?'Requested and effective target: '+counts.effective+' tracks.':generationCountMessage(counts)+' Confirm the bounded target when generating.';
  el('buildPlanningPeak').textContent=planningPeakNote(s);
  el('buildPeakHelp').textContent=planningPeakNote(s);
 }
 function renderRequired(){
  const entries=settings().mustPlay;
  const byId=new Map(library.map(track=>[track.id,track]));
  const active=document.activeElement;
  el('buildRequiredList').innerHTML=entries.length?entries.map(entry=>{
   const id=escapeHTML(entry.id);
   const name=escapeHTML(byId.get(entry.id)?.title||'Track '+entry.id);
   const endpoint=['opening','closing'].includes(entry.placement);
   return `<div class="build-required">
    <strong>${name}</strong>
    <label>Preferred placement
     <select data-build-track="${id}" data-placement-field="placement" aria-label="Placement for ${name}">
      ${Object.entries(MUST_PLAY_PLACEMENTS).map(([key,label])=>`<option value="${key}" ${key===entry.placement?'selected':''}>${label}</option>`).join('')}
     </select>
    </label>
    <label class="build-check"><input type="checkbox" data-build-track="${id}" data-placement-field="locked" aria-label="Lock position for ${name}" ${entry.locked?'checked':''}> Lock position</label>
    ${entry.locked&&!endpoint?`<label>Exact position <input type="number" min="1" max="120" required value="${entry.slot+1}" data-build-track="${id}" data-placement-field="slot" aria-label="Exact position for ${name}"></label>`:''}
    <button type="button" data-build-remove-track="${id}" aria-label="Remove ${name}">Remove</button>
   </div>`;
  }).join(''):'<p class="hint">No tracks selected.</p>';
  if(active?.dataset.buildTrack){
   [...el('buildRequiredList').querySelectorAll('[data-build-track]')]
    .find(node=>node.dataset.buildTrack===active.dataset.buildTrack&&node.dataset.placementField===active.dataset.placementField)
    ?.focus({preventScroll:true});
  }
 }
 function renderArtistChoices(){
  const s=settings();
  el('buildArtistChoices').innerHTML=s.preferredArtists.map((name,index)=>{
   const key=artistNorm(name),label=escapeHTML(name);
   const hasReference=(artistTracks.get(creditText(name))||[]).some(track=>track.seconds>=90&&track.bpm>=108&&track.bpm<=150);
   const proxy=hasReference?'':`<label>Genre proxy for ${label}
    <select data-build-proxy="${index}"><option value="">No style profile</option>
     ${Object.entries(genreChoices).map(([value,title])=>`<option value="${value}" ${s.manualStyles[key]===value?'selected':''}>${title}</option>`).join('')}
    </select></label>`;
   return `<div class="build-artist-choice"><strong>${label}</strong>${hasReference?'':'<small>'+escapeHTML(artistCreditExplanation(name))+'</small>'}<button type="button" data-build-remove-artist="${index}" aria-label="Remove ${label}">Remove</button>${proxy}</div>`;
  }).join('');
 }
 function renderArtistResults(){
  const query=artistNorm(el('buildArtistSearch').value);
  const selected=new Set(settings().preferredArtists.map(creditText));
  const matches=query?searchArtists(query,settings().preferredArtists,20):[];
  el('buildArtistResults').innerHTML=matches.map(artist=>`<button type="button" data-build-artist="${escapeHTML(artist.id)}">${escapeHTML(artist.name)} · ${artist.count} tracks</button>`).join('');
  el('buildUseArtist').disabled=!query||selected.has(creditText(el('buildArtistSearch').value));
 }
 function renderTrackResults(){
  const s=settings(),{rows,message}=mustPlaySearchResults(el('buildTrackSearch').value,s.mustPlay,s);
  el('buildTrackStatus').textContent=message;
  el('buildTrackResults').innerHTML=rows.map(({track,reason})=>{
   const id=escapeHTML(track.id);
   return `<div class="build-search-track"><span><strong>${escapeHTML(track.title)}</strong><small>${escapeHTML(track.artist)} · ${track.bpm} BPM · ID ${id}</small></span>
    <button type="button" data-build-add-track="${id}" ${reason?'disabled':''}>${escapeHTML(reason||'Select')}</button></div>`;
  }).join('');
 }
 function render(){
  const pending=draft(),s=pending.settings;
  // Preserve legacy styles that can still be loaded from older saved HTML.
  const style=el('buildStyle');
  style.querySelector('[data-legacy-style]')?.remove();
  if(![...style.options].some(option=>option.value===s.style)){
   const option=new Option(genreChoices[s.style]||s.style,s.style);
   option.dataset.legacyStyle='';
   style.add(option);
  }
  for(const field of host.querySelectorAll('[data-build-field]')){
   const value=s[field.dataset.buildField];
   if(field.type==='checkbox')field.checked=value;
   else field.value=value;
  }
  el('buildResetRotation').checked=pending.resetRotation;
  renderSummary();
  renderRequired();
  if(el('buildArtists').open){renderArtistChoices();renderArtistResults();}
  if(el('buildTracks').open)renderTrackResults();
 }
 function begin(mode){
  const pending=cfg.buildDraft;
  if(mode==='new'||pending?.mode!==mode||pending.base!==buildDirectionStamp()){
   setBuildDraft(makeBuildDraft(mode));
  }
  el('buildError').textContent='';
  render();
 }
 function addArtist(value){
  const name=artistFriendly(value),key=creditText(name),s=settings();
  if(!key||s.preferredArtists.some(artist=>creditText(artist)===key))return;
  if(s.preferredArtists.length>=12){
   el('buildArtistStatus').textContent='Choose up to 12 artist references.';
   return;
  }
  updateDraft(pending=>pending.settings.preferredArtists.push(name.slice(0,4096)));
  el('buildArtistStatus').textContent=name+' added to the draft.';
  el('buildArtistSearch').value='';
  renderArtistChoices();
  renderArtistResults();
  el('buildArtistSearch').focus();
 }
 function addTrack(id){
  const s=settings(),track=library.find(item=>item.id===id);
  const reason=mustPlayEligibility(track,s);
  if(reason){el('buildTrackStatus').textContent=reason;return;}
  const family=recordingKey(track);
  if(library.some(item=>s.mustPlay.some(entry=>entry.id===item.id)&&recordingKey(item)===family)){
   el('buildTrackStatus').textContent='Choose one edition of each recording.';
   return;
  }
  if(s.mustPlay.length>=70){el('buildTrackStatus').textContent='Choose up to 70 Must-Play Tracks.';return;}
  updateDraft(pending=>pending.settings.mustPlay.push({id,placement:'automatic',locked:false,slot:null}));
  renderTrackResults();
  renderRequired();
  el('buildTrackSearch').focus();
 }
 function updateField(field){
  const key=field.dataset.buildField;
  if(!key||!field.checkValidity())return;
  let value=field.value;
  if(field.type==='checkbox')value=field.checked;
  if(field.type==='range'||field.type==='number')value=Number(value);
  if(key==='setName')value=value.trim()||'Untitled set';
  updateDraft(pending=>{pending.settings[key]=value;});
 }
 el('buildProfile').replaceChildren(...[...el('studioProfile').options].map(option=>option.cloneNode(true)));
 host.addEventListener('input',event=>{
  const field=event.target;
  if(field.id==='buildArtistSearch')renderArtistResults();
  if(field.id==='buildTrackSearch')renderTrackResults();
  if(['text','range'].includes(field.type))updateField(field);
  if(['duration','interval','energy'].includes(field.dataset.buildField)&&field.checkValidity()){
   renderPlanningPreview({...settings(),[field.dataset.buildField]:field.valueAsNumber});
  }
  if(['start','peak'].includes(field.dataset.buildField)){
   const start=host.querySelector('[data-build-field="start"]');
   const peak=host.querySelector('[data-build-field="peak"]');
   el('buildTempoGuidance').textContent=start.checkValidity()&&peak.checkValidity()&&start.valueAsNumber<=peak.valueAsNumber
    ?bpmOpeningGuidance({...settings(),start:start.valueAsNumber,peak:peak.valueAsNumber})
    :'Enter a valid BPM range to preview the opening target.';
  }
 });
 host.addEventListener('change',event=>{
  const field=event.target;
  if(field.dataset.buildField&&!['text','range'].includes(field.type))updateField(field);
  if(field.id==='buildResetRotation')updateDraft(pending=>{pending.resetRotation=field.checked;});
  if(field.dataset.buildProxy!==undefined){
   const name=settings().preferredArtists[Number(field.dataset.buildProxy)];
   updateDraft(pending=>{pending.settings.manualStyles[artistNorm(name)]=field.value;});
  }
  if(field.dataset.placementField&&field.checkValidity()){
   updateDraft(pending=>{
    const entry=pending.settings.mustPlay.find(item=>item.id===field.dataset.buildTrack);
    const key=field.dataset.placementField;
    entry[key]=key==='locked'?field.checked:key==='slot'?Number(field.value)-1:field.value;
    if(entry.locked&&entry.slot===null&&!['opening','closing'].includes(entry.placement)){
     const current=playlist.findIndex(track=>track.id===entry.id);
     const count=generationTrackCounts(pending.settings).effective;
     entry.slot=current>=0?current:Math.round(mustPlayHome(entry,pending.settings)*Math.max(0,count-1));
    }
   });
   renderRequired();
  }
 });
 host.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  const data=button.dataset;
  if(data.buildOpen){
   const dialog=el(data.buildOpen);
   dialog.showModal();
   render();
   dialog.querySelector('input[type="search"]')?.focus();
  }
  if(data.buildClose!==undefined){
   const dialog=button.closest('dialog');
   if([...dialog.querySelectorAll('input')].every(field=>field.reportValidity()))dialog.close();
  }
  if(data.buildDuration){
   updateDraft(pending=>{pending.settings.duration=Number(data.buildDuration);});
   el('buildDuration').value=data.buildDuration;
  }
  if(data.buildArtist)addArtist(artistDisplay.get(data.buildArtist));
  if(data.buildRemoveArtist!==undefined){
   updateDraft(pending=>pending.settings.preferredArtists.splice(Number(data.buildRemoveArtist),1));
   renderArtistChoices();renderArtistResults();el('buildArtistSearch').focus();
  }
  if(data.buildAddTrack)addTrack(data.buildAddTrack);
  if(data.buildRemoveTrack){
   updateDraft(pending=>{pending.settings.mustPlay=pending.settings.mustPlay.filter(entry=>entry.id!==data.buildRemoveTrack);});
   renderRequired();
   host.querySelector('[data-build-open="buildTracks"]').focus();
  }
 });
 el('buildArtistSearch').addEventListener('keydown',event=>{
  if(event.key==='Enter'){event.preventDefault();addArtist(event.target.value);}
 });
 el('buildUseArtist').addEventListener('click',()=>addArtist(el('buildArtistSearch').value));
 el('buildClearArtists').addEventListener('click',()=>{
  updateDraft(pending=>{pending.settings.preferredArtists=[];pending.settings.manualStyles={};});
  renderArtistChoices();renderArtistResults();
 });
 el('buildImportPrefs').addEventListener('click',()=>el('buildPreferenceFile').click());
 el('buildExportPrefs').addEventListener('click',()=>downloadPrefs(settings()));
 el('buildPreferenceFile').addEventListener('change',event=>{
  const file=event.target.files[0];
  event.target.value='';
  const showStatus=message=>{el('buildArtistStatus').textContent=message;};
  importPreferenceFile(file,()=>JSON.stringify(cfg.buildDraft??null),prefs=>{
   updateDraft(pending=>Object.assign(pending.settings,prefs));
   render();
   showStatus('Preferences loaded into the draft.');
  },showStatus);
 });
 el('buildResetControls').addEventListener('click',()=>{
  const defaults=buildSettings(DEFAULT_SETTINGS);
  updateDraft(pending=>{
   for(const key of ['duration','profile','energy','start','peak','interval','style','allGenres','allowStreams','allowSamples','discovery']){
    pending.settings[key]=defaults[key];
   }
  });
  render();
 });
 el('buildDiscard').addEventListener('click',()=>{setBuildDraft(null);el('buildError').textContent='';render();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=el('buildGenerate');
  if(button.disabled)return;
  try{
   const pending=draft();
   requirePlanningPeak(pending.settings);
   let changed;
   if(pending.mode==='new'&&(activeProject||hasPreviousBuildSession())){
    button.disabled=true;
    changed=await commitProtectedNewSet(pending,()=>!host.hidden);
   }else changed=commitBuildDraft(pending);
   if(!changed)throw Error(el('libraryImportMessage').textContent);
   el('buildError').textContent='';
   onCommitted();
  }catch(error){el('buildError').textContent=error.message;}
  finally{button.disabled=false;}
 });
 return {render,begin};
}
