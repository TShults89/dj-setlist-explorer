function cloneSessionValue(value){return JSON.parse(JSON.stringify(value));}
function captureSession(){
 return {studioView:typeof captureStudioView==='function'?captureStudioView():null,library,libraryInfo,cfg:cloneSessionValue(cfg),playlist:[...playlist],lastPool:[...lastPool],
 autoSnapshot:Array.isArray(autoSnapshot)?[...autoSnapshot]:null,autoSnapshotFingerprint,lastFullRefresh:cloneSessionValue(lastFullRefresh),manualUndo:cloneSessionValue(manualUndo),lockUndo:cloneSessionValue(lockUndo),swapUndo:cloneSessionValue(swapUndo),moveAssist:cloneSessionValue(moveAssist),lastReflow:cloneSessionValue(lastReflow),
 selectionDiagnostics:[...selectionDiagnostics],browserLimit,currentPinSlots:new Map(currentPinSlots),undoState,libraryChangedThisSession,userImportStarted,
 swapSlot,swapTab,addCandidate,dragOrigin,pointerReorder,
 ui:typeof document.querySelectorAll==='function'?Array.from(document.querySelectorAll('[id]')).map(el=>({el,
 html:!['tbody','catalogue','chart','artistChips','artistSuggestions','swapResults'].includes(el.id)&&el.querySelector('[id]')?null:el.innerHTML,value:el.value,checked:el.checked,disabled:el.disabled,hidden:el.hidden,
 className:el.getAttribute('class'),style:el.getAttribute('style')})):[]};
}
function restoreSession(s){
 library=s.library;libraryInfo=s.libraryInfo;cfg=cloneSessionValue(s.cfg);playlist=s.playlist;lastPool=s.lastPool;
 autoSnapshot=s.autoSnapshot;autoSnapshotFingerprint=s.autoSnapshotFingerprint;lastFullRefresh=s.lastFullRefresh;
 manualUndo=s.manualUndo;lockUndo=s.lockUndo;swapUndo=s.swapUndo;moveAssist=s.moveAssist;lastReflow=s.lastReflow;
 selectionDiagnostics=s.selectionDiagnostics||[];browserLimit=s.browserLimit;currentPinSlots=s.currentPinSlots;undoState=s.undoState;
 libraryChangedThisSession=s.libraryChangedThisSession;userImportStarted=s.userImportStarted;
 swapSlot=s.swapSlot;swapTab=s.swapTab;addCandidate=s.addCandidate;dragOrigin=s.dragOrigin;pointerReorder=s.pointerReorder;
 rebuildArtistIndexes();buildProfiles();
 for(const v of s.ui){const e=v.el;if(v.html!==null&&e.innerHTML!==v.html)e.innerHTML=v.html;
 for(const k of ['value','checked','disabled','hidden'])if(v[k]!==undefined)e[k]=v[k];
 for(const k of ['class','style']){const val=k==='class'?v.className:v.style;if(val===null)e.removeAttribute(k);else e.setAttribute(k,val);}}
 if(typeof restoreStudioView==='function')restoreStudioView(s.studioView);
 if(typeof requestAutoSave==='function'){requestAutoSave();repaintAutoSaveStatus();}
}
function sessionTransaction(action){
 if(!document.getElementById('swapBackdrop').hidden||!document.getElementById('addBackdrop').hidden)throw Error('Close the swap or add picker before importing.');
 if(refreshBusy||pointerReorder||dragOrigin!==null)throw Error('Finish the current refresh or drag before importing.');
 const before=captureSession();
 try{return action(before);}catch(error){restoreSession(before);throw error;}
}
function undoLibraryImport(){
 if(!undoState)return;
 const previous=undoState;
 sessionTransaction(()=>{if(previous.portable)applyPortableSession(previous.portable,true);else restoreSession(previous);undoState=null;document.getElementById('undoXmlImport').disabled=true;});
}
