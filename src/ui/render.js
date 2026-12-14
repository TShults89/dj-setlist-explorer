function escapeHTML(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function stamp(m){let s=Math.round(m*60);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function planningRowSpacing(count=playlist.length){return count?cfg.duration/count:null;}
function planningTimingDefinitions(){
 const spacing=planningRowSpacing();
 return 'Target duration '+cfg.duration+' min · Configured selection interval '+cfg.interval+' min · Implied row spacing '+(spacing===null?'not available':spacing.toFixed(2)+' min')+'. Row starts divide the target duration evenly. Charts show normalized first-to-last track positions and model progress. Actual performance timing is unknown without cues, playback tempo and overlap.';
}
function render(){const n=playlist.length;const $=s=>document.querySelector(s);
 renderArtists();updateDiscoveryInfo();document.getElementById('profileExplanation').textContent=profileDescriptions[cfg.profile]||profileDescriptions.two;document.getElementById('energyExplainer').textContent=profileDescriptions[cfg.profile]||profileDescriptions.two;$('#durV').textContent=cfg.duration+' min';$('#energyV').textContent=cfg.energy+'/10';$('#startV').textContent=cfg.start;$('#peakV').textContent=cfg.peak;$('#intervalV').textContent=cfg.interval.toFixed(1)+' min';$('#setHeading').textContent=cfg.setName||cfg.duration+'-minute set';$('#poolSize').textContent=lastPool.length.toLocaleString();$('#totalSize').textContent=library.length.toLocaleString();for(const id of ['subtitleCount','scopeCount','exploreCount'])document.getElementById(id).textContent=library.length.toLocaleString();$('#num').textContent=n;$('#mix').textContent=n?planningRowSpacing().toFixed(2)+'m':'—';$('#harmonic').textContent=playlist.slice(1).filter((t,i)=>match(playlist[i].key,t.key)).length+'/'+Math.max(0,n-1);$('#bpm').textContent=n?Math.min(...playlist.map(t=>t.bpm))+'–'+Math.max(...playlist.map(t=>t.bpm)):'—';
 $('#profileLabel').textContent={two:'Two peaks + breather',build:'Progressive build',late:'Late-night peak',festival:'Festival impact',warmup:'Warm-up',steady:'Steady groove',waves:'Three waves',peak:'Peak time',journey:'Musical journey',after:'After-hours',closing:'Closing / cooldown'}[cfg.profile]||'Energy journey';$('#energyExplainer').textContent=profileDescriptions[cfg.profile]||profileDescriptions.two;
 document.querySelectorAll('#presets button').forEach(x=>x.classList.toggle('active',+x.dataset.dur===cfg.duration));document.querySelectorAll('#styles button').forEach(x=>x.classList.toggle('active',x.dataset.style===cfg.style));document.getElementById('genreDirectionInfo').textContent=activeGenreHint();
 document.getElementById('studioTempoGuidance').textContent=bpmOpeningGuidance();
 const coords=Array.from({length:101},(_,i)=>{let x=i/100;return [39+686*x,158-(desiredEnergy(x)/10)*137]}).map(v=>v.join(',')).join(' ');
 const estimated=playlist.map((t,i)=>`${39+686*i/Math.max(n-1,1)},${158-(energyGuess(t)/10)*137}`).join(' ');
 $('#chart').innerHTML=`<defs><linearGradient id="fillE" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b8a6ff" stop-opacity=".25"/><stop offset="1" stop-color="#b8a6ff" stop-opacity=".015"/></linearGradient></defs><g stroke="#353743" stroke-width=".9" stroke-dasharray="4 6"><path d="M39 35H725M39 90H725M39 145H725"/></g><polygon points="39,168 ${coords} 725,168" fill="url(#fillE)"/><polyline points="${coords}" stroke="#c9b5ff" stroke-width="3" fill="none" stroke-linejoin="round"/><polyline points="${estimated}" stroke="#69c8c5" stroke-width="1.5" fill="none" stroke-opacity=".65"/><g fill="#6dd2cf">${playlist.map((t,i)=>`<circle cx="${39+686*i/Math.max(n-1,1)}" cy="${158-(energyGuess(t)/10)*137}" r="2.7"/>`).join('')}</g><g>${[0,.25,.5,.75,1].map(f=>`<text text-anchor="middle" x="${39+686*f}" y="188">${stamp(cfg.duration*f)}</text>`).join('')}</g>`;
 renderMusicalInsights();

$('#tbody').innerHTML=playlist.map((t,i)=>`<tr data-row-slot="${i}"><td>#${i+1}<small title="Implied planning start">${stamp(planningRowSpacing(n)*i)}</small></td><td><strong>${escapeHTML(t.title)}</strong><div class="artist">${escapeHTML(t.artist)}</div><div class="phase">${sectionLabel(i,n)} · ${escapeHTML(t.genre||'Unlabeled')}</div></td><td>${t.bpm} BPM · ${escapeHTML(camel(t.key)||t.key||'Unknown key')}</td><td>${escapeHTML(keyDescription(playlist[i-1],t))}<div class="artist">${escapeHTML(artistSimilarity(t).label||'No artist guidance')}</div></td><td><button type="button" class="button" data-studio-review="${escapeHTML(t.id)}">Edit in Studio</button></td></tr>`).join('');
  renderSwapState();renderManualState();renderMoveAssist();lockStats();
  document.getElementById('restoreFullSet').disabled=!lastFullRefresh;
 if(typeof renderStudio==='function')renderStudio();
 renderBrowser();
}
let browserLimit=50;
function setSlider(id,value){return changeSettings(()=>{cfg[id==='dur'?'duration':id]=value;});}
