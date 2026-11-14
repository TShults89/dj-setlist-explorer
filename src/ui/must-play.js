function mustPlaySearchResults(query,choices,settings=cfg){
 if(!query.trim())return {rows:[],message:library.length?'Search '+library.length.toLocaleString()+' library tracks by title, artist or TrackID.':'Import your Rekordbox XML to choose songs.'};
 const matches=searchLibraryTracks(query);
 if(!matches.length)return {rows:[],message:'No matching tracks. Try another title, artist or TrackID.'};
 const chosen=new Set(choices.map(entry=>entry.id));
 const families=new Set(chosen.size?library.filter(track=>chosen.has(track.id)).map(recordingKey):[]);
 let available=0;
 const rows=[];
 for(const track of matches){
  const reason=chosen.has(track.id)?'Selected':families.size&&families.has(recordingKey(track))?'Equivalent recording selected':
   mustPlayEligibility(track,settings)||(chosen.size>=70?'Must-Play limit reached. Remove a selection first.':'');
  if(!reason)available++;
  if(rows.length<20)rows.push({track,reason});
 }
 const count=matches.length.toLocaleString(),label=count+(matches.length===1?' match':' matches');
 const availability=available?available.toLocaleString()+' available to select':'none available to select for Must-Play';
 const more=matches.length>rows.length?' · showing first '+rows.length+'. Refine your search to see other matches.':'';
 return {rows,message:label+' · '+availability+more};
}
function renderMustPlaySearch(){
 const box=document.getElementById('mustPlayResults');if(!box||typeof document.createElement!=='function')return;
 const {rows,message}=mustPlaySearchResults(document.getElementById('mustPlaySearch').value,mustPlayChoices());
 document.getElementById('mustPlayMessage').textContent=message;
 box.replaceChildren();
 for(const {track:t,reason} of rows){
  const row=document.createElement('div');row.className='must-play-result';const detail=document.createElement('div');detail.textContent=t.title;const small=document.createElement('small');small.textContent=(t.artist||'Unknown artist')+' · '+t.bpm+' BPM · ID '+t.id;detail.append(small);
  const button=document.createElement('button');button.type='button';button.className='button';button.dataset.mustPlayAdd=t.id;
  button.disabled=!!reason;button.textContent=reason==='Selected'?'Queued':reason||'Queue song';button.title=reason||'Queue this exact song. Apply & rebuild commits all planned songs and positions together.';
  row.append(detail,button);box.append(row);
 }
}
function renderMustPlay(){
 const box=document.getElementById('mustPlaySelected');if(!box||typeof document.createElement!=='function')return;
 const focus=document.activeElement,focusId=focus?.dataset?.mustPlayId,field=focus?.dataset?.mustPlayField;
 box.replaceChildren();document.getElementById('mustPlayCount').textContent=String(mustPlayChoices().length);
 const pending=cfg.mustPlayDraft!==null&&cfg.mustPlayDraft!==undefined;
 document.getElementById('mustPlayApply').disabled=!pending;document.getElementById('mustPlayDiscard').disabled=!pending;
 document.getElementById('mustPlayDraftStatus').textContent=pending?'Pending configuration · '+mustPlayChoices().length+' planned / '+(cfg.mustPlay||[]).length+' active. Apply once to rebuild. AutoSave and HTML backups retain this pending batch.':(cfg.mustPlay||[]).length+' active requirements · no pending changes.';
 const byId=new Map(library.map(t=>[String(t.id),t]));
 for(const entry of mustPlayChoices()){
  const t=byId.get(entry.id),row=document.createElement('div');row.className='must-play-entry';const name=document.createElement('strong');name.textContent=t?.title||'Missing track '+entry.id;const artist=document.createElement('small');artist.textContent=(t?.artist||'Unknown artist')+' · ID '+entry.id;name.append(artist);row.append(name);
  const controls=document.createElement('div');controls.className='must-play-options';
  const place=document.createElement('select');place.dataset.mustPlayId=entry.id;place.dataset.mustPlayField='placement';place.setAttribute('aria-label','Preferred placement for '+(t?.title||entry.id));
  for(const [value,label] of Object.entries(MUST_PLAY_PLACEMENTS)){const o=document.createElement('option');o.value=value;o.textContent=label;place.append(o);}place.value=entry.placement;
  const lockLabel=document.createElement('label'),lock=document.createElement('input');lock.type='checkbox';lock.setAttribute('aria-label','Lock Position for '+(t?.title||entry.id));lock.checked=entry.locked;lock.dataset.mustPlayId=entry.id;lock.dataset.mustPlayField='locked';lockLabel.append(lock,' Lock Position');
  controls.append(place,lockLabel);
  if(entry.locked&&!['opening','closing'].includes(entry.placement)){const label=document.createElement('label');label.textContent='Exact slot ';const input=document.createElement('input');input.type='number';input.min='1';input.max='120';input.value=String((entry.slot??0)+1);input.dataset.mustPlayId=entry.id;input.dataset.mustPlayField='slot';input.setAttribute('aria-label','Exact slot for '+(t?.title||entry.id));label.append(input);controls.append(label);}
  const remove=document.createElement('button');remove.type='button';remove.className='button';remove.dataset.mustPlayRemove=entry.id;remove.textContent='Remove requirement';controls.append(remove);row.append(controls);
  const hint=document.createElement('small'),explicit=explicitSelectedLock(entry.id);hint.textContent=(pending?'Pending plan · ':'Active · ')+(entry.locked?(['opening','closing'].includes(entry.placement)?'Fixed '+entry.placement+' · stays at the endpoint.':'Fixed at slot '+(entry.slot+1)+'.'):explicit?.mode==='position'?'Required, with a separate existing position lock or pin. Change that protection in the track editor.':'Required identity · placement is flexible and may move to improve musical fit.');row.append(hint);box.append(row);
 }
 renderMustPlaySearch();
 if(focusId&&field){const target=[...box.querySelectorAll('[data-must-play-field]')].find(e=>e.dataset.mustPlayId===focusId&&e.dataset.mustPlayField===field);target?.focus({preventScroll:true});}
}
function initializeMustPlay(){
 const search=document.getElementById('mustPlaySearch');if(!search)return;
 search.addEventListener('input',renderMustPlaySearch);
 document.getElementById('mustPlayApply').addEventListener('click',()=>{if(!applyMustPlayDraft())document.getElementById('mustPlayDraftStatus').textContent+=' Rebuild refused: '+document.getElementById('libraryImportMessage').textContent;});
 document.getElementById('mustPlayDiscard').addEventListener('click',discardMustPlayDraft);
 document.getElementById('mustPlayResults').addEventListener('click',event=>{const id=event.target.closest('[data-must-play-add]')?.dataset.mustPlayAdd;if(id)stageMustPlay([...mustPlayChoices(),{id,placement:'automatic',locked:false,slot:null}]);});
 document.getElementById('mustPlaySelected').addEventListener('click',event=>{const id=event.target.closest('[data-must-play-remove]')?.dataset.mustPlayRemove;if(id)stageMustPlay(mustPlayChoices().filter(v=>v.id!==id));});
 document.getElementById('mustPlaySelected').addEventListener('change',event=>{
  const {mustPlayId:id,mustPlayField:field}=event.target.dataset;if(!id||!field)return;
  const list=cloneSessionValue(mustPlayChoices()),entry=list.find(v=>v.id===id);if(!entry)return;
  if(field==='placement')entry.placement=event.target.value;
  if(field==='locked')entry.locked=event.target.checked;
  if(field==='slot')entry.slot=Number(event.target.value)-1;
  if(entry.locked&&entry.slot===null&&!['opening','closing'].includes(entry.placement)){const i=playlist.findIndex(t=>String(t.id)===id);entry.slot=i>=0?i:Math.round(mustPlayHome(entry)*Math.max(0,minMax(Math.round(cfg.duration/cfg.interval),7,70)-1));}
  stageMustPlay(list);
 });
}
if(typeof document.addEventListener==='function')initializeMustPlay();
