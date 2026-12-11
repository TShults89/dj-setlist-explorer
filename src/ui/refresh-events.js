for(const id of ['refreshOrder'])document.getElementById(id).addEventListener('click',refreshEntireSet);
document.getElementById('restoreFullSet').addEventListener('click',restoreLastFullSet);
function updateDiscoveryInfo(){
 const count=Array.isArray(cfg.refreshHistory)?cfg.refreshHistory.length:0;
 const ids=new Set((cfg.refreshHistory||[]).flat().map(String));
 const depth=cfg.discovery==='deep'?7:cfg.discovery==='balanced'?2:4;
 document.getElementById('discoveryInfo').textContent=`${count} recent set${count===1?'':'s'} tracked · ${ids.size} unique track IDs in rotation history · favors recordings outside the last ${depth} sets. Better-fitting recent songs can be reused. Protected songs are always allowed.`;
}
document.getElementById('discoveryMode').addEventListener('change',e=>{cfg.discovery=e.target.value;sessionChangeRevision++;clearAutoSnapshot();updateDiscoveryInfo();requestAutoSave();});
document.getElementById('clearRefreshHistory').addEventListener('click',()=>{cfg.refreshHistory=[];cfg.refreshAvoid=[];sessionChangeRevision++;clearAutoSnapshot();updateDiscoveryInfo();showRefreshStatus('Track rotation history cleared. Your current running order and song locks are unchanged.','success');requestAutoSave();});
document.querySelector('#reroll').addEventListener('click',()=>{
 if(Array.isArray(cfg.manualOrder)){
  document.getElementById('notify').textContent='Manual running order is preserved. Use Refresh for new songs to rebuild around any protected tracks, or Return to Automatic Order.';
  return;
 }
 if(!playlist.length||importBusy||refreshBusy||projectBusy)return;
 const changed=changeSettings(()=>{
  pushManualUndo();
  rememberSelectionForRotation(playlist);
  cfg.variation++;
 },'re-roll');
 if(changed){
  finishRecommendationCycle('next');
  const notes=selectionDiagnostics.filter(message=>message.startsWith('Discovery: ')||message.startsWith('Could not include')||message.startsWith('Recommendation exclusions'));
  if(notes.length)document.getElementById('notify').textContent=notes.join(' ');
 }
});
document.querySelector('#reset').addEventListener('click',()=>changeSettings(()=>{cfg={...cfg,duration:90,profile:'two',energy:9,start:122,peak:130,interval:3.6,style:DEFAULT_SETTINGS.style,variation:0,allGenres:true,allowStreams:false,allowSamples:false};for(let [id,k] of [['dur','duration'],['energy','energy'],['start','start'],['peak','peak'],['interval','interval']])document.querySelector('#'+id).value=cfg[k];for(let id of ['allGenres','allowStreams','allowSamples'])document.querySelector('#'+id).checked=cfg[id];document.getElementById('studioProfile').value='two';}));
