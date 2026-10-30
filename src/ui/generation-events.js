for(const id of ['dur','energy','start','peak','interval'])document.querySelector('#'+id).addEventListener('input',e=>changeSettings(()=>{cfg[id==='dur'?'duration':id]=Number(e.target.value);if(cfg.peak<cfg.start){const other=id==='start'?'peak':'start';cfg[other]=cfg[id];}}));
document.querySelectorAll('#presets button').forEach(el=>el.addEventListener('click',()=>setSlider('dur',Number(el.dataset.dur))));
document.querySelectorAll('#profiles input').forEach(el=>el.addEventListener('change',()=>changeSettings(()=>{cfg.profile=el.value;})));
document.querySelectorAll('#styles button').forEach(el=>el.addEventListener('click',()=>changeSettings(()=>{cfg.style=el.dataset.style;})));
for(const id of ['allGenres','allowStreams','allowSamples'])document.querySelector('#'+id).addEventListener('change',e=>changeSettings(()=>{cfg[id]=e.target.checked;}));
