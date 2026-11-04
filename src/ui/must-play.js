let mustPlayCatalog=null,mustPlaySearchIndex=[];
function renderMustPlaySearch(){
 const box=document.getElementById('mustPlayResults');if(!box||typeof document.createElement!=='function')return;
 if(mustPlayCatalog!==library){mustPlayCatalog=library;mustPlaySearchIndex=library.map(track=>({track,text:recordingText(track.title+' '+track.artist+' '+track.id)}));}
 const query=recordingText(document.getElementById('mustPlaySearch').value),chosen=new Set((cfg.mustPlay||[]).map(v=>v.id));
 box.replaceChildren();if(!query){document.getElementById('mustPlayMessage').textContent=library.length?'Search '+library.length.toLocaleString()+' library entries by title, artist or TrackID.':'Import your Rekordbox XML to choose songs.';return;}
 const matches=mustPlaySearchIndex.filter(v=>query.split(' ').every(word=>v.text.includes(word)));
 document.getElementById('mustPlayMessage').textContent=matches.length+' matches · showing '+Math.min(20,matches.length)+'. Refine your search for more. All distinct library records remain searchable.';
 const families=new Map((cfg.mustPlay||[]).map(v=>{const t=library.find(t=>String(t.id)===v.id);return [t?recordingKey(t):'',v.id];}));
 for(const {track:t} of matches.slice(0,20)){
  const row=document.createElement('div');row.className='must-play-result';const detail=document.createElement('div');detail.textContent=t.title;const small=document.createElement('small');small.textContent=(t.artist||'Unknown artist')+' · '+t.bpm+' BPM · ID '+t.id;detail.append(small);
  const button=document.createElement('button');button.type='button';button.className='button';button.dataset.mustPlayAdd=t.id;
  const reason=mustPlayEligibility(t),equivalent=families.has(recordingKey(t));button.disabled=chosen.has(String(t.id))||equivalent||!!reason;button.textContent=chosen.has(String(t.id))?'Required':equivalent?'Equivalent chosen':'Require & build';button.title=reason|| (equivalent?'A recording from this family is already required. Remove it first to select this edition.':'Include this exact track and rebuild around all requirements, locks and pins. Undo edit restores the previous set.');
  row.append(detail,button);box.append(row);
 }
}
function renderMustPlay(){
 const box=document.getElementById('mustPlaySelected');if(!box||typeof document.createElement!=='function')return;
 const focus=document.activeElement,focusId=focus?.dataset?.mustPlayId,field=focus?.dataset?.mustPlayField;
 box.replaceChildren();document.getElementById('mustPlayCount').textContent=String((cfg.mustPlay||[]).length);
 const byId=new Map(library.map(t=>[String(t.id),t]));
 for(const entry of cfg.mustPlay||[]){
  const t=byId.get(entry.id),row=document.createElement('div');row.className='must-play-entry';const name=document.createElement('strong');name.textContent=t?.title||'Missing track '+entry.id;const artist=document.createElement('small');artist.textContent=(t?.artist||'Unknown artist')+' · ID '+entry.id;name.append(artist);row.append(name);
  const controls=document.createElement('div');controls.className='must-play-options';
  const place=document.createElement('select');place.dataset.mustPlayId=entry.id;place.dataset.mustPlayField='placement';place.setAttribute('aria-label','Preferred placement for '+(t?.title||entry.id));
  for(const [value,label] of Object.entries(MUST_PLAY_PLACEMENTS)){const o=document.createElement('option');o.value=value;o.textContent=label;place.append(o);}place.value=entry.placement;
  const lockLabel=document.createElement('label'),lock=document.createElement('input');lock.type='checkbox';lock.checked=entry.locked;lock.dataset.mustPlayId=entry.id;lock.dataset.mustPlayField='locked';lockLabel.append(lock,' Lock Position');
  controls.append(place,lockLabel);
  if(entry.locked&&!['opening','closing'].includes(entry.placement)){const label=document.createElement('label');label.textContent='Exact slot ';const input=document.createElement('input');input.type='number';input.min='1';input.max='120';input.value=String((entry.slot??0)+1);input.dataset.mustPlayId=entry.id;input.dataset.mustPlayField='slot';input.setAttribute('aria-label','Exact slot for '+(t?.title||entry.id));label.append(input);controls.append(label);}
  const remove=document.createElement('button');remove.type='button';remove.className='button';remove.dataset.mustPlayRemove=entry.id;remove.textContent='Remove requirement';controls.append(remove);row.append(controls);
  const hint=document.createElement('small'),explicit=explicitSelectedLock(entry.id);hint.textContent=entry.locked?(['opening','closing'].includes(entry.placement)?'Fixed '+entry.placement+' · stays at the endpoint.':'Fixed at slot '+(entry.slot+1)+'.'):explicit?.mode==='position'?'Required, with a separate existing position lock or pin. Change that protection in the track editor.':'Required identity · placement is flexible and may move to improve musical fit.';row.append(hint);box.append(row);
 }
 renderMustPlaySearch();
 if(focusId&&field){const target=[...box.querySelectorAll('[data-must-play-field]')].find(e=>e.dataset.mustPlayId===focusId&&e.dataset.mustPlayField===field);target?.focus({preventScroll:true});}
}
function initializeMustPlay(){
 const search=document.getElementById('mustPlaySearch');if(!search)return;
 search.addEventListener('input',renderMustPlaySearch);
 document.getElementById('mustPlayResults').addEventListener('click',event=>{const id=event.target.closest('[data-must-play-add]')?.dataset.mustPlayAdd;if(id)changeMustPlay([...(cfg.mustPlay||[]),{id,placement:'automatic',locked:false,slot:null}]);});
 document.getElementById('mustPlaySelected').addEventListener('click',event=>{const id=event.target.closest('[data-must-play-remove]')?.dataset.mustPlayRemove;if(id)changeMustPlay((cfg.mustPlay||[]).filter(v=>v.id!==id));});
 document.getElementById('mustPlaySelected').addEventListener('change',event=>{
  const {mustPlayId:id,mustPlayField:field}=event.target.dataset;if(!id||!field)return;
  const list=cloneSessionValue(cfg.mustPlay||[]),entry=list.find(v=>v.id===id);if(!entry)return;
  if(field==='placement')entry.placement=event.target.value;
  if(field==='locked')entry.locked=event.target.checked;
  if(field==='slot')entry.slot=Number(event.target.value)-1;
  if(entry.locked&&entry.slot===null&&!['opening','closing'].includes(entry.placement)){const i=playlist.findIndex(t=>String(t.id)===id);entry.slot=Math.max(0,i);}
  changeMustPlay(list);
 });
}
if(typeof document.addEventListener==='function')initializeMustPlay();
