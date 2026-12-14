// Browse-only state. No discovery control writes cfg or changes musical scores.
let discoveryReady=false;
let discoveryView={genre:'',availability:'all',min:'',max:'',sort:'relevance',reverse:false,page:0,mode:'list'};
const discoveryCollator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
function captureDiscoveryView(){if(!discoveryReady)return null;return {...discoveryView,query:document.getElementById('findTrack').value,scroll:document.getElementById('discoverViewport').scrollTop};}
function restoreDiscoveryView(view,paint=true){if(!discoveryReady||!view)return;discoveryView={...view};document.getElementById('findTrack').value=view.query;if(paint)renderBrowser();document.getElementById('discoverViewport').scrollTop=view.scroll;}
function focusedDiscoveryMode(){
 return typeof editorExperience==='undefined'?'':editorExperience?.discoveryMode||'';
}
function discoveryMatches(){
 const el=id=>document.getElementById(id),query=el('findTrack').value.trim(),v=discoveryView;
 const min=v.min===''?null:Number(v.min),max=v.max===''?null:Number(v.max);
 if((min!==null&&(!Number.isFinite(min)||min<0||min>400))||(max!==null&&(!Number.isFinite(max)||max<0||max>400))||(min!==null&&max!==null&&min>max))return {tracks:[],error:'Enter BPM bounds from 0 to 400, with minimum no greater than maximum.'};
 const pool=new Set(lastPool.map(t=>String(t.id)));
 const excluded=exclusionMatcher(),eligible=t=>canAutoSelectTrack(t,pool)&&!excluded?.(t);
 const eligibility=focusedDiscoveryMode()==='swap'?track=>swapEligibility(track,swapSlot):addEligibility;
 const candidates=query?searchLibraryTracks(query,{metadata:true}):library;
 const tracks=candidates.filter(t=>(!v.genre||t.genre===v.genre)&&(min===null||t.bpm>=min)&&(max===null||t.bpm<=max)&&
 (v.availability==='all'||v.availability==='eligible'&&eligible(t)||v.availability==='excluded'&&!eligible(t)||v.availability==='addable'&&!eligibility(t)));
 if(v.sort==='library'&&query){
  const order=new Map(library.map((track,index)=>[track,index]));
  tracks.sort((a,b)=>order.get(a)-order.get(b));
 }else if(v.sort!=='library'&&v.sort!=='relevance'){
  tracks.sort((a,b)=>{let result=v.sort==='bpm'?a.bpm-b.bpm:discoveryCollator.compare(v.sort==='key'?(camel(a.key)||a.key||''):a[v.sort]||'',v.sort==='key'?(camel(b.key)||b.key||''):b[v.sort]||'');return result||discoveryCollator.compare(String(a.id),String(b.id));});
 }
 if(v.reverse&&!(query&&v.sort==='relevance'))tracks.reverse();
 return {tracks,error:''};
}
function fitDiscoveryViewport(){if(!discoveryReady)return;const el=document.getElementById('discoverViewport'),panel=document.getElementById('legacyDiscovery');el.style.height=Math.max(210,Math.min(560,innerHeight-78-(el.getBoundingClientRect().top-panel.getBoundingClientRect().top)-90))+'px';}
function renderBrowser(){
 if(!discoveryReady)return;
 const el=id=>document.getElementById(id),v=discoveryView,viewport=el('discoverViewport'),scroll=viewport.scrollTop,active=document.activeElement;
 const focusId=active?.id,focusTrack=active?.dataset.addTrack||active?.dataset.discoverTrack,focusKind=active?.dataset.discoverAction;
 el('discoverSourceName').textContent=libraryInfo.name;
 const genres=[...new Set(library.map(t=>t.genre).filter(Boolean))].sort(discoveryCollator.compare);
 const genreSelect=el('discoverGenre'),genreValues=['',...genres];if(v.genre&&!genreValues.includes(v.genre))genreValues.push(v.genre);
 genreSelect.replaceChildren(...genreValues.map(g=>{const o=document.createElement('option');o.value=g;o.textContent=g||'All genres';return o;}));genreSelect.value=v.genre;
 for(const [id,key] of [['discoverAvailability','availability'],['discoverMinBpm','min'],['discoverMaxBpm','max'],['discoverSort','sort']])el(id).value=v[key];
 el('discoverReverse').textContent=v.reverse?'↓ Descending':'↑ Ascending';
 el('discoverReverse').disabled=v.sort==='relevance'&&!!el('findTrack').value.trim();
 const {tracks,error}=discoveryMatches(),size=v.mode==='cards'?18:50,pages=Math.max(1,Math.ceil(tracks.length/size));v.page=Math.max(0,Math.min(v.page,pages-1));const start=v.page*size,visible=tracks.slice(start,start+size),pool=new Set(lastPool.map(t=>String(t.id)));
 el('discoverError').textContent=error;el('browserStats').textContent=tracks.length?`${start+1}–${Math.min(start+size,tracks.length)} of ${tracks.length.toLocaleString()} matches · ${library.length.toLocaleString()} library entries`:'No matching tracks. Clear or adjust the browse filters.';
 el('discoverPage').value=v.page+1;el('discoverPage').max=pages;el('discoverPages').textContent='of '+pages;el('discoverPrevious').disabled=v.page===0;el('browseMore').disabled=v.page>=pages-1;
 el('discoverTable').hidden=v.mode!=='list';el('discoverCardGrid').hidden=v.mode!=='cards';el('discoverList').setAttribute('aria-pressed',String(v.mode==='list'));el('discoverCards').setAttribute('aria-pressed',String(v.mode==='cards'));
 const action=t=>{const reason=addEligibility(t),id=escapeHTML(String(t.id));return `<button type="button" class="button ${reason?'':'primary'}" data-add-track="${id}" ${reason?'disabled':''} title="${escapeHTML(reason||'Choose a position using neighboring-track guidance')}" aria-label="${escapeHTML(reason||'Add to Set')}: ${escapeHTML(t.title)}">${reason==='Already in set'?'In set':'Add to Set'}</button>${reason?'<details class="discover-transition"><summary>'+escapeHTML(reason==='Already in set'?reason:'Why unavailable?')+'</summary><small>'+escapeHTML(reason)+'</small></details>':''}`;};
 const mode=focusedDiscoveryMode();
 const selectedIndex=playlist.findIndex(track=>String(track.id)===studioSelectedId);
 const targetIndex=mode==='swap'?swapSlot:selectedIndex;
 const swapAction=t=>{
  const reason=targetIndex<0||targetIndex==null?'Select a set track to replace':swapEligibility(t,targetIndex);
  const detail=reason||swapReason(t,targetIndex,swapMetric(t,targetIndex));
  return `<button type="button" class="button discover-swap" data-discover-action="swap" data-discover-track="${escapeHTML(String(t.id))}" ${reason?'disabled':''} title="${escapeHTML(reason||'Replace the song and pin this exact slot')}" aria-label="Replace selected song with ${escapeHTML(t.title)}">Replace &amp; pin</button><details class="discover-transition"><summary>Transition fit / availability</summary><small>${escapeHTML(detail)}</small></details>`;
 };
 const actions=track=>mode==='add'?action(track):mode==='swap'?swapAction(track):action(track)+swapAction(track);
 const excluded=exclusionMatcher();
 const status=t=>`${excluded?.(t)?'Excluded from suggestions':canAutoSelectTrack(t,pool)?'Eligible for automatic selection':'Outside automatic selection'} · ${t.stream?'Apple Music reference':t.sample?'Short/sample':'Library reference'}${genreClassification(t).state==='ambiguous'?' · Genre uncertain':''}`;
 el('catalogue').innerHTML=v.mode==='list'?visible.map(t=>`<tr data-discovery-id="${escapeHTML(String(t.id))}"><td><strong>${escapeHTML(t.title)}</strong><span class="artist">${escapeHTML(t.artist||'Artist not provided')}</span><small>${escapeHTML(String(t.id))}</small></td><td>${t.bpm||'—'} BPM<br>${escapeHTML(camel(t.key)||t.key||'Unknown key')}</td><td>${escapeHTML(t.genre||'Unlabeled')}<small>${escapeHTML(status(t))}</small></td><td><div class="discover-actions">${actions(t)}</div></td></tr>`).join(''):'';
 el('discoverCardGrid').innerHTML=v.mode==='cards'?visible.map(t=>`<article class="discover-card" data-discovery-id="${escapeHTML(String(t.id))}"><div class="discover-art" aria-hidden="true">∿</div><h3>${escapeHTML(t.title)}</h3><p>${escapeHTML(t.artist||'Artist not provided')}</p><small>${escapeHTML(String(t.id))} · ${t.bpm||'—'} BPM · ${escapeHTML(camel(t.key)||t.key||'Unknown key')}</small><small>${escapeHTML(t.genre||'Unlabeled')} · ${escapeHTML(status(t))}</small><div class="discover-actions">${actions(t)}</div></article>`).join(''):'';
 const selected=playlist.find(t=>String(t.id)===studioSelectedId);
 el('discoverAvailability').querySelector('option[value="addable"]').textContent=mode==='swap'?'Eligible replacement':'Can add to this set';
 el('discoverAvailability').querySelector('option[value="eligible"]').textContent='Eligible for automatic selection';
 el('discoverAvailability').querySelector('option[value="excluded"]').textContent='Outside automatic selection';
 el('discoveryContext').textContent=mode==='swap'
  ?'Search the collection to replace this exact slot. Equivalent recordings already in the set are unavailable.'
  :mode==='add'?'Choose a track to see suggested and exact insertion positions.'
  :selected?'Selected set track: '+selected.title+'. Replace & pin uses this track’s exact slot; protected songs must be unlocked first.':'Select a track in your running order to enable replacement. Adding always uses the real placement picker.';
 fitDiscoveryViewport();viewport.scrollTop=scroll;
 if(focusId&&el(focusId)?.getClientRects().length)el(focusId).focus({preventScroll:true});else if(focusTrack){const candidate=[...viewport.querySelectorAll('[data-add-track],[data-discover-track]')].find(b=>(b.dataset.addTrack||b.dataset.discoverTrack)===focusTrack&&(b.dataset.discoverAction||'')===(focusKind||''));if(candidate&&!candidate.disabled)candidate.focus({preventScroll:true});}
}
function canAutoSelectTrack(track,pool){return pool.has(String(track.id))&&(cfg.featureArtists||!preferredDirectIds.has(track.id));}
function returnDiscoveryToSet(id){
 if(document.body.classList.contains('application-active')&&typeof editorExperience!=='undefined'&&editorExperience){
  editorExperience.afterDiscovery(id);return;
 }
 studioSelectedId=String(id);document.body.classList.remove('studio-direction-open');document.body.classList.add('studio-editor-open');studioAfterMove(id);document.querySelectorAll('.studio-nav a').forEach(a=>{if(a.getAttribute('href')==='#studioWorkspace')a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});document.getElementById('studioWorkspace').scrollIntoView({block:'start'});}
function initializeDiscovery(){
 if(!document.getElementById('discoverViewport'))return;discoveryReady=true;const el=id=>document.getElementById(id);
 if(!el('discoverSort').querySelector('option[value="relevance"]'))el('discoverSort').prepend(new Option('Best match','relevance'));
 const update=()=>{discoveryView.page=0;renderBrowser();el('discoverViewport').scrollTop=0;};
 document.querySelector('#legacyDiscovery a[href="#studioWorkspace"]').addEventListener('click',()=>{document.body.classList.remove('studio-editor-open','studio-direction-open');document.querySelectorAll('.studio-nav a').forEach(a=>{if(a.getAttribute('href')==='#studioWorkspace')a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});});
 el('findTrack').addEventListener('input',update);window.addEventListener('resize',fitDiscoveryViewport);document.querySelector('.discover-source').addEventListener('toggle',fitDiscoveryViewport);
 for(const [id,key] of [['discoverGenre','genre'],['discoverAvailability','availability'],['discoverMinBpm','min'],['discoverMaxBpm','max'],['discoverSort','sort']])el(id).addEventListener('change',e=>{discoveryView[key]=e.target.value;update();});
 el('discoverReverse').addEventListener('click',()=>{discoveryView.reverse=!discoveryView.reverse;update();});
 el('discoverClear').addEventListener('click',()=>{discoveryView={genre:'',availability:'all',min:'',max:'',sort:'relevance',reverse:false,page:0,mode:discoveryView.mode};el('findTrack').value='';update();});
 for(const [id,mode] of [['discoverList','list'],['discoverCards','cards']])el(id).addEventListener('click',()=>{discoveryView.mode=mode;update();});
 el('discoverPrevious').addEventListener('click',()=>{discoveryView.page--;renderBrowser();el('discoverViewport').scrollTop=0;});el('browseMore').addEventListener('click',()=>{discoveryView.page++;renderBrowser();el('discoverViewport').scrollTop=0;});
 el('discoverPage').addEventListener('change',e=>{if(e.target.checkValidity())discoveryView.page=Number(e.target.value)-1;renderBrowser();el('discoverViewport').scrollTop=0;});
 // List and cards share eligibility and the existing intelligent placement picker.
 const choose=event=>{
  const button=event.target.closest('[data-add-track],[data-discover-track]');
  if(!button||button.disabled)return;
  if(button.dataset.discoverAction==='swap'){
   const replacementSearch=focusedDiscoveryMode()==='swap';
   const index=replacementSearch?swapSlot:playlist.findIndex(track=>String(track.id)===studioSelectedId);
   const candidate=library.find(track=>String(track.id)===button.dataset.discoverTrack);
   if(index===null||index<0||!candidate)return;
   const reason=swapEligibility(candidate,index);
   if(reason){el('notify').textContent='Cannot replace: '+reason;renderBrowser();return;}
   const replaced=playlist[index];
   if(changePin(index,candidate.id)&&String(playlist[index]?.id)===String(candidate.id)&&String(replaced.id)!==String(candidate.id)){
    if(!replacementSearch||String(replaced.id)===studioSelectedId)returnDiscoveryToSet(candidate.id);
   }
   return;
  }
  const fromLibrary=typeof editorExperience!=='undefined'&&editorExperience?.beforePlacement();
  openAddPicker(button.dataset.addTrack,!!fromLibrary);
 };
 // Remove only the old catalogue add listener at its source; delegate once here.
 el('discoverViewport').addEventListener('click',choose);
}
if(typeof document.addEventListener==='function')initializeDiscovery();
