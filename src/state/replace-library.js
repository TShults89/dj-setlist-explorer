function applyLibrary(newLibrary,info,makeUndo=true){
 if(!document.getElementById('swapBackdrop').hidden)closeSwapPicker();if(!document.getElementById('addBackdrop').hidden)closeAddPicker();
  if(makeUndo)undoState={library,info:libraryInfo};
 moveAssist=null;lastReflow=null;clearAutoSnapshot();
 library=newLibrary;
  const present=new Set(library.map(t=>String(t.id)));
  cfg.refreshHistory=(Array.isArray(cfg.refreshHistory)?cfg.refreshHistory:[]).map(arr=>arr.filter(id=>present.has(String(id)))).filter(a=>a.length);
  cfg.refreshAvoid=(cfg.refreshAvoid||[]).filter(id=>present.has(String(id)));
 libraryInfo={...info};
 rebuildArtistIndexes();
 browserLimit=50;
 document.getElementById('findTrack').value='';
 document.getElementById('artistSearch').value='';
 document.getElementById('artistSuggestions').innerHTML='';
 document.getElementById('undoXmlImport').disabled=!undoState;
 updateLibraryImportStatus();
 render();
}
