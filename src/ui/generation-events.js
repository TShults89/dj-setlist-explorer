for(const id of ['dur','energy','start','peak','interval'])document.querySelector('#'+id).addEventListener('input',e=>{cfg[id==='dur'?'duration':id]=Number(e.target.value);if(cfg.peak<cfg.start){const other=id==='start'?'peak':'start';cfg[other]=cfg[id];document.querySelector('#'+other).value=cfg[other]}render()});
document.querySelectorAll('#presets button').forEach(el=>el.addEventListener('click',()=>setSlider('dur',Number(el.dataset.dur))));
document.querySelectorAll('#profiles input').forEach(el=>el.addEventListener('change',()=>{cfg.profile=el.value;render()}));
document.querySelectorAll('#styles button').forEach(el=>el.addEventListener('click',()=>{cfg.style=el.dataset.style;render()}));
for(let id of ['allGenres','allowStreams','allowSamples'])document.querySelector('#'+id).addEventListener('change',e=>{cfg[id]=e.target.checked;render()});
