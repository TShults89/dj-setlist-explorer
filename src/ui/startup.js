loadPrefs();
try{if(!EMBEDDED_CONTROLS){const stored=JSON.parse(localStorage.getItem('dj_energy_ratings_v1')||'{}');if(stored&&typeof stored==='object')cfg.energyRatings=stored;}}catch{}
if(EMBEDDED_CONTROLS&&typeof EMBEDDED_CONTROLS==='object'){
 for(const key of ['duration','profile','energy','start','peak','interval','style','variation','allGenres','allowStreams','allowSamples','pins','locks','manualOrder','refreshAvoid','discovery','refreshHistory','energyRatings']){
  if(Object.prototype.hasOwnProperty.call(EMBEDDED_CONTROLS,key))cfg[key]=EMBEDDED_CONTROLS[key];
 }
 for(const [id,key] of [['dur','duration'],['energy','energy'],['start','start'],['peak','peak'],['interval','interval']])document.getElementById(id).value=cfg[key];
 for(const id of ['allGenres','allowStreams','allowSamples'])document.getElementById(id).checked=cfg[id];
 const option=document.querySelector(`#profiles input[value="${cfg.profile}"]`);if(option)option.checked=true;
  if(!['balanced','fresh','deep'].includes(cfg.discovery))cfg.discovery='fresh';
  if(!Array.isArray(cfg.refreshHistory))cfg.refreshHistory=[];
  document.getElementById('discoveryMode').value=cfg.discovery;
}
normalizeGenreStyle();renderProfilePreviews();
document.querySelector('#influence').value=cfg.influence;document.querySelector('#featureArtists').checked=cfg.featureArtists;
loadSwaps();loadSongLocks();loadManualOrder();
if(EMBEDDED_CONTROLS&&Array.isArray(EMBEDDED_CONTROLS.savedPlaylist)&&!Array.isArray(cfg.manualOrder))adoptAutoSnapshot(EMBEDDED_CONTROLS.savedPlaylist);
render();
