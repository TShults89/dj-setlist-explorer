let selectionDiagnostics=[];
function updateSelection(){selectionDiagnostics=[];const edited=manualTracks();if(edited!==null){buildProfiles();lastPool=filterPool();playlist=edited;
 const pinById=new Map(pinSnapshot().map(p=>[p.id,p]));currentPinSlots=new Map(playlist.map((t,i)=>[i,pinById.has(String(t.id))?{track:t,pin:pinById.get(String(t.id))}:null]).filter(v=>v[1]));
 }else if(autoSnapshot&&autoSnapshotFingerprint===selectionFingerprint()){
  const byId=new Map(library.map(t=>[String(t.id),t]));
  const saved=autoSnapshot.map(id=>byId.get(id)).filter(Boolean);
  if(saved.length===autoSnapshot.length){
   buildProfiles();lastPool=filterPool();playlist=saved;
   const pins=pinSnapshot(),byPin=new Map(pins.map(v=>[v.id,v]));
   currentPinSlots=new Map(playlist.flatMap((t,i)=>byPin.has(String(t.id))?[[i,{track:t,pin:byPin.get(String(t.id)),mode:'position'}]]:[]));
  }else{throw new ConstraintError('Saved selections are missing from the active catalog. Restore cancelled.');}
 }else{clearAutoSnapshot();const result=planGeneratedSet({confirmBounded:typeof document.defaultView?.confirm==='function'});playlist=result.tracks;lastPool=result.pool;currentPinSlots=result.pins;selectionDiagnostics=result.diagnostics;}
 assertProtectedSet(playlist);
 if([...recordingCounts(playlist).values()].some(n=>n>1))selectionDiagnostics.push('Saved set contains equivalent recordings. Exact selections preserved; remove or swap extra versions before generating a new set.');
 const target=generationTrackCounts().effective;
 if(!Array.isArray(cfg.manualOrder)&&playlist.length<target&&!selectionDiagnostics.length)selectionDiagnostics.push('Short set: '+playlist.length+' of '+target+' requested tracks; all protected songs retained.');
}
function updateAndRender(){updateSelection();render();if(typeof requestAutoSave==='function')requestAutoSave();}
