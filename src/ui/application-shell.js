// Presentation only: never call generation, configuration, import or persistence commands.
const applicationView={screen:'home',scrolls:{},selection:null};
function initializeApplicationShell(){
 const el=id=>document.getElementById(id);
 // Portable HTML contains a DOM snapshot. Restore deterministic source slots first.
 for(const slot of document.querySelectorAll('[data-application-slot]')){const node=el(slot.dataset.applicationSlot);if(node)slot.after(node);}
 for(const id of ['applicationShell','applicationCompatNotice','editorToolbar','editorSetSummary','editorTrackBar'])el(id)?.remove();
 const nodes=['libraryImportSection','studioWorkspace','studioInsights','studioEnergyHost'];
 for(const id of nodes){const node=el(id);if(!document.querySelector(`[data-application-slot="${id}"]`)){const slot=document.createElement('span');slot.hidden=true;slot.dataset.applicationSlot=id;node.before(slot);}}
 const root=document.createElement('div');root.id='applicationShell';root.innerHTML=`<nav class="application-nav" aria-label="Application screens"><strong>Studio</strong>${[['home','Home & My Music'],['build','Build a Set'],['editor','Setlist Editor'],['insights','Insights']].map(([key,name])=>`<button type="button" data-application-screen="${key}">${name}</button>`).join('')}</nav><main class="application-main">${[['home','Home & My Music'],['build','Build a Set'],['editor','Setlist Editor'],['insights','Insights']].map(([key,name])=>`<section id="application-${key}" class="application-screen" hidden aria-labelledby="${key==='editor'?'studioSetTitle':'application-title-'+key}">${key==='editor'?'':`<h1 id="application-title-${key}" tabindex="-1">${name}</h1>`}</section>`).join('')}<div id="applicationCompatNotice" hidden><strong>Temporary compatibility view</strong> · Existing production controls and behavior. <button type="button" data-application-screen="editor">Return to editor</button></div></main>`;
 document.body.insertBefore(root,document.currentScript);
 el('studioMain').before(el('applicationCompatNotice'));el('applicationCompatNotice').addEventListener('click',e=>{if(e.target.closest('[data-application-screen]'))navigate('editor');});
 el('studioConfigure').textContent='Edit Set Direction';
 const build=initializeBuildScreen(el('application-build'),()=>{
  navigate('editor');
 });
 function editDirection(){build.begin('edit');navigate('build');}
 editorExperience=initializeContextualEditor(root,id=>{
  studioSelectedId=String(id);
  studioSelectedIndex=playlist.findIndex(track=>track.id===studioSelectedId);
  applicationView.editorView={...applicationView.editorView,id:studioSelectedId,index:studioSelectedIndex,editor:true};
  if(applicationView.screen!=='editor')navigate('editor',false);
  document.body.classList.add('studio-editor-open');
  renderStudio();
 });
 homeExperience=initializeHomeScreen(root,()=>navigate('editor'),editorExperience.openLibrary);
 el('openBrowserRecovery').addEventListener('click',event=>{
  if(applicationView.screen==='compat')navigate('home');
  homeExperience.open('homeRecoveryDialog',event.currentTarget);
 });
 projectExperience=initializeSavedProjects(root,()=>{
  applicationView.editorView=null;
  studioSelectedId=null;studioSelectedIndex=0;
  el('studioList').scrollTop=0;
  navigate('editor');
 });
 el('appStartNewSet').addEventListener('click',()=>projectExperience.startNew(()=>{build.begin('new');navigate('build');}));
 const hosts={libraryImportSection:'application-home',studioWorkspace:'application-editor',studioInsights:'application-insights',studioEnergyHost:'insightEnergySlot'};
 function place(compat){
  for(const id of nodes){
   const node=el(id),host=el(hosts[id]);
   if(compat)document.querySelector(`[data-application-slot="${id}"]`).after(node);
   else if(node.parentElement!==host)host.append(node);
  }
  homeExperience.place(compat);
 }
 const ledger=el('insightLedgerDetails');
 ledger.open=false;
 let insightsDetailsOpen=false;
 function navigate(screen,focus=true){
  const previous=applicationView.screen;const previousEl=el('application-'+previous);if(previousEl)applicationView.scrolls[previous]=previousEl.scrollTop;
  if(previous==='editor'||previous==='compat')applicationView.editorView=captureStudioView();
  if(previous==='insights')insightsDetailsOpen=ledger.open;
  const view=applicationView.editorView;
  applicationView.screen=screen;applicationView.selection=studioSelectedId;
  place(screen==='compat');editorExperience.place(screen==='compat');document.body.classList.toggle('application-active',screen!=='compat');document.body.classList.toggle('application-compat',screen==='compat');
  root.querySelectorAll('.application-screen').forEach(n=>n.hidden=n.id!=='application-'+screen);
  root.querySelectorAll('[data-application-screen]').forEach(n=>{if(n.dataset.applicationScreen===screen)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});
  el('applicationCompatNotice').hidden=screen!=='compat';el('applicationCompatNotice').tabIndex=-1;
  document.body.classList.remove('studio-direction-open','studio-editor-open');
  ledger.open=screen==='compat'||insightsDetailsOpen;
  if(view&&screen==='editor')restoreStudioView(view,false);
  if(screen==='editor'||screen==='compat')renderStudio();
  if(screen==='build')build.render();
  editorExperience.render();homeExperience.render();projectExperience.render();
  if(screen==='home')projectExperience.refresh();
  const target=el('application-'+screen);if(target)target.scrollTop=applicationView.scrolls[screen]||0;
  if(focus)(el(screen==='editor'?'studioSetTitle':'application-title-'+screen)||el('applicationCompatNotice')).focus({preventScroll:true});
 }
 root.addEventListener('click',e=>{const button=e.target.closest('[data-application-screen]');if(button)navigate(button.dataset.applicationScreen);});
 document.addEventListener('click',e=>{
  if(applicationView.screen==='compat')return;
  const link=e.target.closest('a[href^="#"]');const href=link?.getAttribute('href');
  const routes={'#studioWorkspace':'editor','#studioList':'editor','#studioInsights':'insights','#libraryImportSection':'home','#sessionRecoverySection':'home','#legacyDiscovery':'library','#studioDirection':'build','#studioArtistOptions':'build'};
  if(routes[href]){
   e.preventDefault();e.stopImmediatePropagation();
   if(routes[href]==='library'){editorExperience.openLibrary(link);return;}
   if(routes[href]==='build')build.begin('edit');
   navigate(routes[href]);
   if(href==='#sessionRecoverySection')homeExperience.open('homeRecoveryDialog',el('homeOpenRecovery'));
   if(href==='#studioList')el('studioList').focus({preventScroll:true});
   if(href==='#studioArtistOptions')document.querySelector('[data-build-open="buildArtists"]').click();
  }
  if(e.target.closest('#studioConfigure,#studioRequiredEdit')){
   e.preventDefault();e.stopImmediatePropagation();
   editorExperience.closeTrackTool();editDirection();
  }
 },true);
 // Run after the target has selected the track and rebuilt its editor controls.
 document.addEventListener('click',e=>{
  const source=e.target.closest('[data-insight-track],[data-insight-swap],[data-studio-review]');
  if(!source||source.disabled||applicationView.screen==='compat')return;
  const id=source.dataset.insightTrack??source.dataset.insightSwap??source.dataset.studioReview;
  if(studioSelectedId!==id)return;
  applicationView.editorView={...applicationView.editorView,id,index:studioSelectedIndex,editor:true};
  navigate('editor',false);
  editorExperience.revealSelected();
  if(el('swapBackdrop').hidden&&el('addBackdrop').hidden)el('editorTrackMore').focus({preventScroll:true});
 });
 // Opening an explicit saved HTML never changes or resumes session data here.
 navigate(location.hash==='#compat'?'compat':'home',false);
}
if(typeof document.addEventListener==='function')initializeApplicationShell();
