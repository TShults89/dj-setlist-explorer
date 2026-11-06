// Presentation only: never call generation, configuration, import or persistence commands.
const applicationView={screen:'home',scrolls:{},selection:null};
function initializeApplicationShell(){
 const el=id=>document.getElementById(id);
 // Portable HTML contains a DOM snapshot. Restore deterministic source slots first.
 for(const slot of document.querySelectorAll('[data-application-slot]')){const node=el(slot.dataset.applicationSlot);if(node)slot.after(node);}
 el('applicationShell')?.remove();el('applicationCompatNotice')?.remove();
 const nodes=['libraryImportSection','studioWorkspace','studioInsights','studioEnergyHost'];
 for(const id of nodes){const node=el(id);if(!document.querySelector(`[data-application-slot="${id}"]`)){const slot=document.createElement('span');slot.hidden=true;slot.dataset.applicationSlot=id;node.before(slot);}}
 const root=document.createElement('div');root.id='applicationShell';root.innerHTML=`<nav class="application-nav" aria-label="Application screens"><strong>Studio</strong>${[['home','Home & My Music'],['build','Build a Set'],['editor','Setlist Editor'],['insights','Insights']].map(([key,name])=>`<button type="button" data-application-screen="${key}">${name}</button>`).join('')}<button id="appCompatibility" type="button" data-application-screen="compat">Compatibility view</button></nav><main class="application-main">${[['home','Home & My Music'],['build','Build a Set'],['editor','Setlist Editor'],['insights','Insights']].map(([key,name])=>`<section id="application-${key}" class="application-screen" hidden aria-labelledby="application-title-${key}"><h1 id="application-title-${key}" tabindex="-1">${name}</h1></section>`).join('')}<div id="applicationCompatNotice" hidden><strong>Temporary compatibility view</strong> · Existing production controls and behavior. <button type="button" data-application-screen="editor">Return to editor</button></div></main>`;
 document.body.insertBefore(root,document.currentScript);
 el('studioMain').before(el('applicationCompatNotice'));el('applicationCompatNotice').addEventListener('click',e=>{if(e.target.closest('[data-application-screen]'))navigate('editor');});
 el('application-home').insertAdjacentHTML('beforeend','<p>Your Rekordbox collection and recovery checkpoints stay on this device. Use the verified library and session tools below.</p><button type="button" data-application-screen="build">Build a set</button>');
 el('application-build').insertAdjacentHTML('beforeend','<p>The dedicated configuration workflow is awaiting migration. These existing production controls edit the current configuration; this stage does not introduce a new-set draft.</p><button type="button" id="appConfiguration">Open existing set configuration</button><p>Duration, all 11 profiles, artist preferences, Must-Play planning, BPM, genres and discovery settings remain available there. Generation uses the real production engine.</p>');
 const hosts={libraryImportSection:'home',studioWorkspace:'editor',studioInsights:'insights',studioEnergyHost:'insights'};
 function place(compat){for(const id of nodes){const node=el(id);if(compat)document.querySelector(`[data-application-slot="${id}"]`).after(node);else el('application-'+hosts[id]).append(node);}}
 function navigate(screen,focus=true){
  const previous=applicationView.screen;const previousEl=el('application-'+previous);if(previousEl)applicationView.scrolls[previous]=previousEl.scrollTop;
  if(previous==='editor'||previous==='compat')applicationView.editorView=captureStudioView();
  const view=applicationView.editorView;
  applicationView.screen=screen;applicationView.selection=studioSelectedId;
  place(screen==='compat');document.body.classList.toggle('application-active',screen!=='compat');document.body.classList.toggle('application-compat',screen==='compat');
  root.querySelectorAll('.application-screen').forEach(n=>n.hidden=n.id!=='application-'+screen);
  root.querySelectorAll('[data-application-screen]').forEach(n=>{if(n.dataset.applicationScreen===screen)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});
  el('applicationCompatNotice').hidden=screen!=='compat';el('applicationCompatNotice').tabIndex=-1;
  document.body.classList.remove('studio-direction-open','studio-editor-open');
  if(view&&screen==='editor')restoreStudioView(view,false);
  const target=el('application-'+screen);if(target)target.scrollTop=applicationView.scrolls[screen]||0;
  if(focus)(el('application-title-'+screen)||el('applicationCompatNotice')).focus({preventScroll:true});
 }
 root.addEventListener('click',e=>{const button=e.target.closest('[data-application-screen]');if(button)navigate(button.dataset.applicationScreen);});
 el('appConfiguration').addEventListener('click',()=>{navigate('compat');document.body.classList.add('studio-direction-open');el('dur').focus({preventScroll:true});});
 document.addEventListener('click',e=>{
  if(applicationView.screen==='compat')return;
  const link=e.target.closest('a[href^="#"]');const href=link?.getAttribute('href');
  const routes={'#studioWorkspace':'editor','#studioList':'editor','#studioInsights':'insights','#libraryImportSection':'home','#legacyDiscovery':'compat','#studioDirection':'compat','#studioArtistOptions':'compat'};
  if(routes[href]){e.preventDefault();e.stopImmediatePropagation();navigate(routes[href]);if(routes[href]==='compat'){document.body.classList.add('studio-direction-open');document.querySelector(href)?.scrollIntoView({block:'nearest'});}}
  if(e.target.closest('#studioConfigure,#studioRequiredEdit'))navigate('compat',false);
  if(e.target.closest('[data-insight-track],[data-insight-swap],[data-studio-review]'))queueMicrotask(()=>{applicationView.editorView={...applicationView.editorView,id:studioSelectedId,index:studioSelectedIndex,editor:true};navigate('editor',false);if(el('swapBackdrop').hidden&&el('addBackdrop').hidden)el('studioRating').focus({preventScroll:true});});
 },true);
 // Opening an explicit saved HTML never changes or resumes session data here.
 navigate(location.hash==='#compat'?'compat':'home',false);
}
if(typeof document.addEventListener==='function')initializeApplicationShell();
