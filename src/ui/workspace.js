// Presentation state only. The production cfg/playlist and existing commands
// remain the sole sources of musical, identity and persisted session data.
let studioReady=false,studioSelectedId=null,studioSelectedIndex=0;
const studioRowContent=new WeakMap();
function captureStudioView(){
 if(!studioReady)return null;
 const active=document.activeElement;
 return {id:studioSelectedId,index:studioSelectedIndex,scroll:document.getElementById('studioList').scrollTop,page:window.scrollY,
 editor:document.body.classList.contains('studio-editor-open'),direction:document.body.classList.contains('studio-direction-open'),collapsed:document.body.classList.contains('studio-energy-closed'),
 inspectorScroll:document.getElementById('studioInspector').scrollTop,arrangementOpen:document.getElementById('studioArrangement').open,setToolsOpen:document.getElementById('studioSetTools').open,
 discovery:typeof captureDiscoveryView==='function'?captureDiscoveryView():null,focus:active?.id||null,trackFocus:active?.dataset.studioSelect||null,lockFocus:active?.dataset.studioLock||null};
}
function restoreStudioView(view,focus=true,paint=true){
 if(!studioReady||!view)return;
 studioSelectedId=view.id;studioSelectedIndex=view.index;if(typeof restoreDiscoveryView==='function')restoreDiscoveryView(view.discovery,paint);
 for(const [name,value] of [['studio-editor-open',view.editor],['studio-direction-open',view.direction],['studio-energy-closed',view.collapsed]])document.body.classList.toggle(name,!!value);
 for(const [id,key] of [['studioArrangement','arrangementOpen'],['studioSetTools','setToolsOpen']])if(view[key]!=null)document.getElementById(id).open=view[key];
 document.getElementById('studioInspector').scrollTop=view.inspectorScroll||0;
 fitStudioList();document.getElementById('studioList').scrollTop=view.scroll;window.scrollTo({top:view.page,behavior:'instant'});
 if(focus){let el=view.focus?document.getElementById(view.focus):null;
 if(!el&&view.trackFocus)el=[...document.querySelectorAll('[data-studio-select]')].find(e=>e.dataset.studioSelect===view.trackFocus);
 if(!el&&view.lockFocus)el=[...document.querySelectorAll('[data-studio-lock]')].find(e=>e.dataset.studioLock===view.lockFocus);
 if(el?.getClientRects().length)el.focus({preventScroll:true});}
}
function fitStudioList(){if(!studioReady)return;const list=document.getElementById('studioList');if(innerWidth>800){const rest=list.parentElement.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom;list.style.height=Math.max(170,innerHeight-(list.getBoundingClientRect().top+window.scrollY)-rest-24)+'px';}else list.style.height='';}
function studioAfterMove(id){
 document.getElementById('studioArrangement').open=true;
 studioSelectedId=String(id);
 renderStudio();renderBrowser();
 if(document.body.classList.contains('application-active')&&typeof editorExperience!=='undefined')editorExperience?.revealSelected();
}
function renderStudio(){
 if(!studioReady)return;
 const view=captureStudioView(),byId=new Map(playlist.map((t,i)=>[String(t.id),{t,i}]));
 if(!library.some(t=>String(t.id)===studioSelectedId))studioSelectedId=playlist[Math.min(studioSelectedIndex,Math.max(0,playlist.length-1))]?.id??null;
 studioSelectedId=studioSelectedId==null?null:String(studioSelectedId);
 const inSet=byId.get(studioSelectedId);const catalogTrack=library.find(t=>String(t.id)===studioSelectedId);const selected=inSet||(catalogTrack?{t:catalogTrack,i:-1}:null);if(inSet)studioSelectedIndex=inSet.i;
 const el=id=>document.getElementById(id),text=(id,value)=>el(id).textContent=value;
 el('studioProfile').value=cfg.profile;
 el('studioSavedDirection').hidden=['auto','blend','explore'].includes(cfg.style);text('studioSavedDirection','Restored legacy direction: '+cfg.style+'. Its saved behavior is preserved until you choose a different direction.');
 text('studioSetTitle',activeProject?.name||cfg.setName||'Your running order');
 text('studioMode',Array.isArray(cfg.manualOrder)?'Manual order · refresh rebuilds unlocked selections; Restore Previous Set undoes refresh.':'Automatic order · changes use your existing musical settings.');text('studioCount','/ '+playlist.length+' tracks');
 el('studioEmpty').hidden=playlist.length>0;renderUndoAction();el('undoSwap').disabled=!swapUndo.length;
 const body=el('studioTracks'),existing=new Map([...body.rows].map(row=>[row.dataset.studioId,row]));const rows=playlist.map((t,i)=>{
 const id=String(t.id),lock=selectedLock(id),explicit=explicitSelectedLock(id),required=(cfg.mustPlay||[]).some(v=>v.id===id),pin=pinSnapshot().some(p=>p.id===id),label=pin?'Pinned replacement':lock?.mode==='position'?'Position locked':lock?'Kept song':'Replaceable';
 const badges=[
  required?'Must-Play'+(lock?.mustPlay&&lock.mode==='position'?' · fixed':''):'',
  pin?'Pinned':explicit?.mode==='position'?'Locked position':explicit?.mode==='keep'?'Keep Song':''
 ].filter(Boolean).map(label=>'<span class="editor-protection-badge">'+label+'</span>').join('');
 const content=`<td><span class="studio-drag" aria-label="Drag track ${i+1}">⠿${i+1}</span><small title="Implied planning start">${stamp(planningRowSpacing()*i)}</small></td><td><button type="button" class="studio-select" data-studio-select="${escapeHTML(id)}" aria-label="Edit ${escapeHTML(t.title)}"><strong>${escapeHTML(t.title)}</strong><span>${escapeHTML(t.artist||'Artist not provided')}</span>${required?'<span class="must-play-badge">Must-Play'+(lock?.mode==='position'?' · fixed':' · can move')+'</span>':''}<span class="editor-mobile-protection">${badges}</span><span class="studio-mobile-facts">${tempoLabel(t)} · ${escapeHTML(camel(t.key)||t.key||'?')}</span></button></td><td>${trackTempo(t)??'—'}</td><td><span class="tag">${escapeHTML(camel(t.key)||t.key||'—')}</span></td><td><div class="editor-row-protection">${badges}</div><select data-studio-lock="${escapeHTML(id)}" aria-label="Protection for ${escapeHTML(t.title)}" title="${label}"><option value="none" ${!explicit?'selected':''}>${required?'No extra lock':'Replaceable'}</option><option value="keep" ${explicit?.mode==='keep'?'selected':''}>Keep Song</option><option value="position" ${explicit?.mode==='position'?'selected':''}>${pin?'Pinned · slot':'Lock Position'}</option></select></td>`;
 const row=existing.get(id)||document.createElement('tr');row.dataset.studioId=id;row.dataset.rowSlot=String(i);row.draggable=true;
 if(studioRowContent.get(row)!==content){row.innerHTML=content;studioRowContent.set(row,content);}
 row.classList.toggle('studio-selected',id===studioSelectedId);row.setAttribute('aria-selected',String(id===studioSelectedId));row.querySelector('[data-studio-select]').setAttribute('aria-pressed',String(id===studioSelectedId));return row;
 });
 const desired=new Set(rows);rows.forEach((row,i)=>{if(body.children[i]!==row)body.insertBefore(row,body.children[i]||null);});
 for(const row of [...body.children])if(!desired.has(row))row.remove();
 el('studioTrackContent').hidden=!selected;el('studioOpenEditor').disabled=!selected;
 if(selected){const {t,i}=selected,lock=selectedLock(t.id),explicit=explicitSelectedLock(t.id),required=(cfg.mustPlay||[]).some(v=>v.id===String(t.id)),pin=pinSnapshot().some(p=>p.id===String(t.id));
 const energy=observedEnergy(t);
 text('studioTrackIndex',i<0?'SELECTED / LIBRARY TRACK':'SELECTED / TRACK '+(i+1));text('studioTrackTitle',t.title);text('studioTrackArtist',t.artist||'Artist not provided');text('studioTrackFacts',tempoLabel(t)+' · '+(camel(t.key)||'Unknown key')+' · '+(energy===null?'Energy unknown · missing tempo':energy.toFixed(1)+' energy'));
 const rating=el('studioRating');rating.replaceChildren(...['auto',1,2,3,4,5,6,7,8,9,10].map(value=>{const o=document.createElement('option');o.value=value;o.textContent=value==='auto'?'Metadata estimate':value+' / 10';return o;}));rating.value=energyIsRated(t)?cfg.energyRatings[String(t.id)]:'auto';el('studioLock').value=explicit?.mode||'none';el('studioLock').disabled=i<0;el('studioLock').options[0].textContent=required?'No additional lock':'Replaceable';el('studioRequiredEdit').hidden=!required;
 text('studioProtectionHelp',i<0?'This track is no longer in the running order. Your library rating is retained. Select a set track to move, lock or replace it; Keep Song protects membership during reselection.':required?'Must-Play retains this exact track. Change its placement or remove its requirement in Configure → Must-Play Tracks. The protection selector controls additional locks independently.':pin?'This replacement is pinned at track #'+(i+1)+'. Choose Keep Song to let it move, or Replaceable to allow refresh to replace it.':lock?.mode==='position'?'This exact track stays at #'+(i+1)+'. Unlock before shifting its slot.':lock?'This identity stays in your set; refresh may move it to fit.':'Refresh can replace this song. Keep Song retains identity; Lock Position retains the exact slot.');
 const fixed=document.body.classList.contains('application-active')&&lock?.mode==='position';
 el('studioUp').disabled=i<=0||fixed;el('studioDown').disabled=i<0||i===playlist.length-1||fixed;el('studioRemove').disabled=i<0||!!lock||playlist.length<=2;el('studioSwap').disabled=i<0||!!lock;el('studioSwap').title=required?'Remove the Must-Play requirement in Configure before swapping this track':lock?'Choose Replaceable before swapping this protected track':'Choose a replacement; your selection becomes pinned at this slot';
 }else text('studioTrackTitle','Select a track');
 // Preserve view offsets and focus without undoing a newly chosen identity.
 restoreStudioView({...view,discovery:null,id:studioSelectedId,index:studioSelectedIndex});
 renderStudioArrangement();
 if(typeof renderMustPlay==='function')renderMustPlay();
 if(typeof editorExperience!=='undefined')editorExperience?.render();
 if(typeof homeExperience!=='undefined')homeExperience?.render();
}
function initializeStudio(){
 if(!document.getElementById('studioTracks'))return;studioReady=true;
 // Downloaded HTML contains a DOM snapshot. View overlays never reopen from it.
 document.body.classList.remove('studio-editor-open','studio-direction-open');
 document.getElementById('studioArrangement').open=false;document.getElementById('studioSetTools').open=false;
 const el=id=>document.getElementById(id),on=(id,name,fn)=>el(id).addEventListener(name,fn);
 const profiles={two:'Two peaks + breather',build:'Progressive build',late:'Late peak / sunrise',festival:'Festival / impact',warmup:'Warm-up / opening',steady:'Steady groove',waves:'Rolling waves',peak:'Peak-time releases',journey:'Musical journey',after:'After-hours',closing:'Closing / cooldown'};
 el('studioProfile').replaceChildren(...Object.entries(profiles).map(([value,label])=>{const o=document.createElement('option');o.value=value;o.textContent=label;return o;}));
 const command=fn=>{try{fn();}catch(error){importNotice('Change cancelled: '+error.message,'error');}};
 const index=()=>playlist.findIndex(t=>String(t.id)===studioSelectedId);
 const select=id=>{studioSelectedId=String(id);document.body.classList.add('studio-editor-open');renderStudio();renderBrowser();};
 on('studioTracks','click',e=>{const target=e.target.closest('[data-studio-select]');if(target)select(target.dataset.studioSelect);});
 on('studioTracks','change',e=>{if(e.target.dataset.studioLock){studioSelectedId=e.target.dataset.studioLock;command(()=>setSongLock(studioSelectedId,e.target.value));}});
 on('studioLock','change',e=>command(()=>setSongLock(studioSelectedId,e.target.value)));
 on('studioRating','change',e=>command(()=>{
  const id=studioSelectedId;
  if(!setTrackEnergy(id,e.target.value))e.target.value=String(cfg.energyRatings?.[id]??'auto');
 }));
 on('studioSwap','click',()=>{if(index()>=0)openSwapPicker(index());});
 on('studioRemove','click',()=>command(()=>{
  const at=index();
  if(removeTrack(at)&&document.body.classList.contains('application-active')){
   studioSelectedId=String(playlist[Math.min(at,playlist.length-1)].id);
   renderStudio();
   if(typeof editorExperience!=='undefined')editorExperience?.revealSelected();
  }
 }));
 on('studioUp','click',()=>command(()=>moveTrack(index(),index()-1)));on('studioDown','click',()=>command(()=>moveTrack(index(),index()+1)));


 on('studioProfile','change',e=>changeSettings(()=>{cfg.profile=e.target.value;}));
 on('studioFullChart','click',()=>{document.body.classList.add('studio-chart-detail');document.body.classList.remove('studio-energy-closed');el('studioToggleEnergy').setAttribute('aria-expanded','true');el('studioToggleEnergy').textContent='Collapse curve';document.getElementById('studioEnergy').scrollIntoView({block:'start'});fitStudioList();});
 on('studioToggleEnergy','click',()=>{const closed=document.body.classList.toggle('studio-energy-closed');el('studioToggleEnergy').setAttribute('aria-expanded',String(!closed));el('studioToggleEnergy').textContent=closed?'Show curve':'Collapse curve';fitStudioList();});
 const closeEditor=()=>{document.body.classList.remove('studio-editor-open');if(typeof editorExperience!=='undefined')editorExperience?.render();[...document.querySelectorAll('[data-studio-select]')].find(e=>e.dataset.studioSelect===studioSelectedId)?.focus({preventScroll:true});};
 on('studioCloseEditor','click',closeEditor);on('studioOpenEditor','click',()=>{document.body.classList.add('studio-editor-open');el('studioRating').focus({preventScroll:true});});
 on('studioConfigure','click',()=>{document.body.classList.add('studio-direction-open');el('dur').focus({preventScroll:true});});on('studioCloseDirection','click',()=>{document.body.classList.remove('studio-direction-open');el('studioConfigure').focus({preventScroll:true});});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]')&&document.getElementById('swapBackdrop').hidden&&document.getElementById('addBackdrop').hidden){if(document.body.classList.contains('studio-direction-open'))el('studioCloseDirection').click();else if(document.body.classList.contains('studio-editor-open'))closeEditor();}});
 document.querySelectorAll('.studio-nav a').forEach(a=>a.addEventListener('click',()=>{document.body.classList.remove('studio-editor-open','studio-direction-open');document.querySelectorAll('.studio-nav a').forEach(other=>other.removeAttribute('aria-current'));a.setAttribute('aria-current','page');if(a.getAttribute('href')==='#studioDirection'){document.body.classList.add('studio-direction-open');el('dur').focus({preventScroll:true});}}));
 document.querySelectorAll('#studioWorkspace a[href^="#"]').forEach(a=>a.addEventListener('click',()=>{document.body.classList.remove('studio-editor-open','studio-direction-open');}));
 let dragged=null;
 on('studioTracks','dragstart',e=>{const row=e.target.closest('[data-studio-id]');if(row){dragged=row.dataset.studioId;dragOrigin=playlist.findIndex(t=>String(t.id)===dragged);e.dataTransfer.setData('text/plain',dragged);}});
 on('studioTracks','dragover',e=>{if(dragged&&e.target.closest('[data-studio-id]'))e.preventDefault();});
 on('studioTracks','drop',e=>{const row=e.target.closest('[data-studio-id]'),id=dragged;dragged=null;dragOrigin=null;if(row&&id){e.preventDefault();command(()=>moveTrack(playlist.findIndex(t=>String(t.id)===id),playlist.findIndex(t=>String(t.id)===row.dataset.studioId)));}});on('studioTracks','dragend',()=>{dragged=null;dragOrigin=null;});
 window.addEventListener('resize',fitStudioList);
 // Reuse real action notices; do not invent success or mutate the session.
 const statusObserver=new MutationObserver(records=>{const source=[...records].reverse().map(r=>r.target.nodeType===3?r.target.parentElement:r.target).find(e=>e.id==='notify'||e.id==='libraryImportMessage');if(!source)return;el('notify').hidden=source.id!=='notify';el('studioActionStatus').textContent=source.id==='notify'?'':source.textContent.startsWith('ACTIVE LIBRARY VERIFIED:')?'Library verified · '+library.length.toLocaleString()+' tracks. Full source and import details are in Library.':source.textContent;fitStudioList();});
 statusObserver.observe(el('notify'),{childList:true,subtree:true,characterData:true});statusObserver.observe(el('libraryImportMessage'),{childList:true,subtree:true,characterData:true});
}
if(typeof document.addEventListener==='function')initializeStudio();
