function artistFriendly(s){const norm=artistNorm(s);return artistDisplay.get(norm)||s.trim()}
function addArtist(s){const raw=String(s||'').trim();if(!raw)return;const name=artistFriendly(raw),n=artistNorm(name);if(!n||cfg.preferredArtists.some(x=>artistNorm(x)===n))return;
 if(cfg.preferredArtists.length>=12){document.querySelector('#artistSearch').setCustomValidity('Up to 12 references at once');document.querySelector('#artistSearch').reportValidity();return;}
 if(!changeSettings(()=>{cfg.preferredArtists.push(name);}))return;document.querySelector('#artistSearch').value='';document.querySelector('#artistSearch').setCustomValidity('');document.querySelector('#artistSuggestions').innerHTML='';savePrefs();}
function renderSuggestions(){const q=artistNorm(document.querySelector('#artistSearch').value);const el=document.querySelector('#artistSuggestions');if(q.length<2){el.innerHTML='';return;}
 const suggestions=artistNames.filter(a=>a.id.includes(q)&&!cfg.preferredArtists.some(x=>artistNorm(x)===a.id)).sort((a,b)=>Number(b.id.startsWith(q))-Number(a.id.startsWith(q))||b.count-a.count).slice(0,8);
 el.innerHTML=suggestions.map(a=>`<li><button type="button" data-artist-id="${escapeHTML(a.id)}">${escapeHTML(a.name)}<small>${a.count} track${a.count===1?'':'s'}</small></button></li>`).join('');
 el.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>addArtist(artistDisplay.get(b.dataset.artistId))));
}
function renderArtists(){document.querySelector('#influenceV').textContent=cfg.influence+'%';
 document.querySelector('#artistChips').innerHTML=cfg.preferredArtists.map((a,i)=>`<span class="artist-chip">${escapeHTML(a)}<button type="button" title="Remove ${escapeHTML(a)}" aria-label="Remove ${escapeHTML(a)}" data-index="${i}">×</button></span>`).join('');
 document.querySelector('#artistChips').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{if(changeSettings(()=>{cfg.preferredArtists.splice(Number(b.dataset.index),1);})){savePrefs();const next=document.querySelector('#artistChips').querySelectorAll('button')[Number(b.dataset.index)]||document.querySelector('#artistSearch');next.focus({preventScroll:true});}}));
 const profile=document.querySelector('#artistProfile');if(!soundProfiles.length){profile.textContent='No artist selected yet. Add one or more producers to guide the set.';return;}
 const counted=soundProfiles.reduce((sum,p)=>sum+p.directCount,0);const combined={};for(const p of soundProfiles)for(const [k,v] of Object.entries(p.genres))combined[k]=(combined[k]||0)+v;
 const top=Object.entries(combined).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k])=>genreChoices[k]||k).join(' · ');
 const profiles=soundProfiles.map(p=>{if(p.directCount)return `<div style="margin-top:6px"><strong>${escapeHTML(p.name)}</strong> · ${p.directCount} reference track${p.directCount===1?'':'s'}${p.center?' · typical '+p.center+' BPM':''}</div>`;
 return `<div class="artist-fallback"><strong>${escapeHTML(p.name)}</strong> · No artist tracks found. Use a genre proxy: <select data-manual-artist="${escapeHTML(p.norm)}"><option value="">No style profile</option>${Object.entries(genreChoices).map(([k,v])=>`<option value="${k}" ${p.manual===k?'selected':''}>${v}</option>`).join('')}</select></div>`;}).join('');
 profile.innerHTML=`<strong>${soundProfiles.length} sound reference${soundProfiles.length===1?'':'s'}</strong> · ${counted} track references · <span class="fit-stat">${escapeHTML(top||'No genre data')}</span>${profiles}`;
 profile.querySelectorAll('select').forEach(s=>s.addEventListener('change',()=>{if(changeSettings(()=>{cfg.manualStyles[s.dataset.manualArtist]=s.value;})){savePrefs();const next=[...profile.querySelectorAll('select')].find(el=>el.dataset.manualArtist===s.dataset.manualArtist);if(next)next.focus({preventScroll:true});}}));
}
