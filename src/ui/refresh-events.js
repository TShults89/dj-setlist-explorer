for(const id of ['refreshAll','refreshOrder'])document.getElementById(id).addEventListener('click',refreshEntireSet);
document.getElementById('restoreFullSet').addEventListener('click',restoreLastFullSet);
function updateDiscoveryInfo(){
 const count=Array.isArray(cfg.refreshHistory)?cfg.refreshHistory.length:0;
 const ids=new Set((cfg.refreshHistory||[]).flat().map(String));
 const depth=cfg.discovery==='deep'?7:cfg.discovery==='balanced'?2:4;
 document.getElementById('discoveryInfo').textContent=`${count} recent set${count===1?'':'s'} tracked · ${ids.size} unique track IDs in rotation history · prioritizing recordings outside the last ${depth} sets, then the oldest repeats. Protected songs are always allowed.`;
}
document.getElementById('discoveryMode').addEventListener('change',e=>{cfg.discovery=e.target.value;clearAutoSnapshot();updateDiscoveryInfo();});
document.getElementById('clearRefreshHistory').addEventListener('click',()=>{cfg.refreshHistory=[];cfg.refreshAvoid=[];clearAutoSnapshot();updateDiscoveryInfo();showRefreshStatus('Track rotation history cleared. Your current running order and song locks are unchanged.','success');});
document.querySelector('#reroll').addEventListener('click',()=>{changeSettings(()=>{cfg.variation++;});if(Array.isArray(cfg.manualOrder))document.getElementById('notify').textContent='Manual running order is preserved. Use Refresh for new songs to rebuild around any protected tracks, or Return to Automatic Order.';});
document.querySelector('#reset').addEventListener('click',()=>changeSettings(()=>{cfg={...cfg,duration:90,profile:'two',energy:9,start:122,peak:130,interval:3.6,style:'blend',variation:0,allGenres:true,allowStreams:false,allowSamples:false};for(let [id,k] of [['dur','duration'],['energy','energy'],['start','start'],['peak','peak'],['interval','interval']])document.querySelector('#'+id).value=cfg[k];for(let id of ['allGenres','allowStreams','allowSamples'])document.querySelector('#'+id).checked=cfg[id];document.querySelector('#profiles input[value="two"]').checked=true;}));
document.querySelector('#findTrack').addEventListener('input',()=>{browserLimit=50;renderBrowser()});
document.querySelector('#browseMore').addEventListener('click',()=>{browserLimit+=50;renderBrowser()});
