let portableBackupStamp=null,portableBackupCurrentOnly=false;
function recordPortableBackup(stamp,currentOnly){portableBackupStamp=stamp;portableBackupCurrentOnly=currentOnly;updatePortableStatus();}
function initializePortableStatus(openedSaved){if(openedSaved)portableBackupStamp=autosaveStamp();updatePortableStatus();}
function updatePortableStatus(){
 const el=document.getElementById('portableBackupStatus');if(!el)return;
 let current=false;try{current=portableBackupStamp!==null&&portableBackupStamp===autosaveStamp();}catch{}
 el.dataset.state=current?'current':'changed';
 el.textContent=current?(portableBackupCurrentOnly?'Current-set backup generated · undo history omitted':'Portable backup matches this session'):(portableBackupStamp===null?'No portable backup generated in this window':'Newer changes since the last portable backup');
}
function initializeFinalIntegration(){
 const el=id=>document.getElementById(id);
 document.addEventListener('click',event=>{
  if(event.target.closest('[data-save-session]'))downloadUpdatedHtml();
  const review=event.target.closest('[data-studio-review]');if(review)reviewStudioTrack(review.dataset.studioReview);
 });
 el('saveCurrentSetHtml').addEventListener('click',()=>downloadUpdatedHtml({currentOnly:true}));
 el('studioRequiredEdit').addEventListener('click',()=>{document.body.classList.remove('studio-editor-open');document.body.classList.add('studio-direction-open');el('mustPlayOptions').open=true;el('mustPlaySearch').focus({preventScroll:true});el('mustPlayOptions').scrollIntoView({block:'nearest'});});
 for(const label of document.querySelectorAll('label[for="newXmlFile"],label[for="oldHtmlFile"],label[for="importArtistPrefs"]')){
  el(label.htmlFor).tabIndex=-1;label.tabIndex=0;label.setAttribute('role','button');label.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();el(label.htmlFor).click();}});
 }
 // Dialog focus is contained; Escape retains each picker's original close path.
 document.addEventListener('keydown',event=>{
  if(event.key!=='Tab')return;
  const dialog=[el('swapBackdrop'),el('addBackdrop')].find(e=>!e.hidden);if(!dialog)return;
  const focusable=[...dialog.querySelectorAll('button,input,select,textarea,summary,a[href],[tabindex]')].filter(e=>!e.disabled&&e.tabIndex>=0&&e.getClientRects().length);
  if(!focusable.length)return;
  const first=focusable[0],last=focusable.at(-1),active=document.activeElement;
  if(!dialog.contains(active)||(event.shiftKey&&active===first)||(!event.shiftKey&&active===last)){event.preventDefault();(event.shiftKey?last:first).focus({preventScroll:true});}
 });
 el('insightWarningFilter').addEventListener('change',applyInsightFilter);
}
function applyInsightFilter(){
 const filter=document.getElementById('insightWarningFilter').value;
 const cards=[...document.querySelectorAll('#studioWarnings [data-warning-kind]')];
 for(const card of cards)card.hidden=filter!=='all'&&card.dataset.warningKind!==filter;
 const information=document.getElementById('studioInformation');
 if(information)information.hidden=(filter!=='all'&&filter!=='selection')||!information.childElementCount;
 const empty=document.getElementById('insightNoWarnings');
 if(empty)empty.hidden=cards.some(card=>!card.hidden);
}
if(typeof document.addEventListener==='function')initializeFinalIntegration();
