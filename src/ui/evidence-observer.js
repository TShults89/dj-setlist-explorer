// This address exists only inside the offline review browser. Normal Clean HTML
// and portable sessions use the regular application startup and controls.
function initializeMusicalEvidenceObserver(){
 if(typeof location==='undefined'||location.protocol!=='https:'||location.host!=='c11-candidate.invalid'||
  location.pathname!=='/frozen.html'||location.search||location.hash)return false;
 const pane=document.createElement('section');
 pane.className='card';
 pane.innerHTML=`<h1>Local musical evidence review</h1>
 <p>Metadata evidence and personal ratings. No audio analysis.</p>
 <p><output id="c11-review-version" data-contract="C11 candidate review v1"></output></p>
 <label>Local case <input type="file" id="c11-local-case" accept=".json"></label>
 <p id="c11-observer-status" role="status"></p>
 <p><output id="c11-observed-input" hidden></output><output id="c11-observed-profile" hidden></output></p>
 <p><output id="c11-fit-mapping"></output></p>
 <section id="c11-energy-evidence" hidden><strong data-wording></strong> <small data-source></small></section>
 <section id="c11-fit-evidence" hidden><strong data-wording></strong> <small data-source></small></section>
 <label>Personal rating <input type="number" id="c11-personal-rating" min="1" max="10"></label>
 <button type="button" id="c11-save-rating" disabled>Save rating</button>`;
 document.body.prepend(pane);
 const el=id=>pane.querySelector('#'+id);
 el('c11-review-version').textContent=MUSICAL_EVIDENCE_VERSION;
 el('c11-fit-mapping').textContent=JSON.stringify(ARTIST_EVIDENCE_LABELS);
 const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  value=>value.toString(16).padStart(2,'0')).join('');
 const requireCase=(condition,message)=>{if(!condition)throw Error(message);};
 const trackFromCase=row=>{
  requireCase(row&&typeof row.caseId==='string'&&typeof row.trackId==='string'&&typeof row.title==='string','Invalid case identity.');
  const doc=document.implementation.createDocument(null,'DJ_PLAYLISTS');
  const collection=doc.createElement('COLLECTION'),track=doc.createElement('TRACK');
  for(const [field,value] of Object.entries({TrackID:row.trackId,Name:row.title,Artist:row.artist,Genre:row.genre,
   AverageBpm:row.bpm,TotalTime:row.duration,Tonality:row.key,Label:row.label,Mix:row.mix||undefined,Remixer:row.remixer||undefined})){
   if(value!=null)track.setAttribute(field,String(value));
  }
  collection.append(track);doc.documentElement.append(collection);
  return extractRekordboxXML(new XMLSerializer().serializeToString(doc))[0];
 };
 const publish=(id,value)=>{
  const output=el(id);
  output.textContent=JSON.stringify(value);
  output.hidden=false;
 };
 const evidenceCard=(id,evidence)=>{
  const card=el(id);
  card.dataset.value=evidence.value===null?'unknown':evidence.value;
  card.dataset.qualified=String(evidence.qualified);
  card.querySelector('[data-source]').textContent=evidence.source;
  card.querySelector('[data-wording]').textContent=evidence.wording;
  card.hidden=false;
 };
 let selected=null,profiles=[];
 const showEvidence=()=>{
  evidenceCard('c11-energy-evidence',energyEvidence(selected));
  evidenceCard('c11-fit-evidence',artistFitEvidence(selected,profiles));
 };
 el('c11-local-case').addEventListener('change',async event=>{
  const file=event.target.files[0];
  if(!file||el('c11-local-case').disabled)return;
  el('c11-local-case').disabled=true;
  try{
   requireCase(file.size<=250000,'Review input is too large.');
   const bytes=await file.arrayBuffer(),inputSha256=await sha(bytes);
   const packet=JSON.parse(new TextDecoder().decode(bytes));
   requireCase(packet.schema===1,'Unsupported review input.');
   if(packet.phase==='reference'){
    requireCase(!Object.hasOwn(packet,'case')&&Array.isArray(packet.references)&&packet.references.length===2&&
     typeof packet.brief==='string'&&packet.brief.trim(),'Reference input must contain only the selected brief and two reference recordings.');
    const references=packet.references.map(trackFromCase);
    validateCatalog(references);
    const brief=creditText(packet.brief);
    requireCase(references.every(track=>trackArtistParts(track).map(creditText).includes(brief)),
     'Reference tracks do not credit the confirmed brief.');
    const profile=makeSoundProfile(packet.brief,references);
    requireCase(profile.directCount===references.length,'Reference durations or tempos are insufficient for this profile.');
    publish('c11-observed-profile',{inputSha256,references:packet.references.map(row=>row.caseId),
     profile:{evidenceVersion:MUSICAL_EVIDENCE_VERSION,profiles:[profile]}});
    return;
   }
   requireCase(packet.phase==='evaluation'&&!Object.hasOwn(packet,'references')&&
    packet.profile?.evidenceVersion===MUSICAL_EVIDENCE_VERSION&&packet.profile.profiles?.length===1,
    'Evaluation requires a frozen reference-only profile and one case.');
   selected=trackFromCase(packet.case);
   profiles=packet.profile.profiles;
   // Each observation has its own browser context and one exact source TrackID.
   library=[selected];
   libraryInfo={...libraryInfo,collectionId:'c11-isolated-review'};
   cfg.manualOrder=[selected.id];
   rebuildArtistIndexes();
   updateSelection();
   showEvidence();
   publish('c11-observed-input',{caseId:packet.case.caseId,trackId:selected.id,inputSha256,
    profileSha256:await sha(new TextEncoder().encode(JSON.stringify(packet.profile)))});
   el('c11-save-rating').disabled=false;
  }catch(error){el('c11-observer-status').textContent=error.message;}
 });
 el('c11-save-rating').addEventListener('click',()=>{
  const rating=el('c11-personal-rating');
  if(!selected||!rating.value||!rating.checkValidity())return;
  if(setTrackEnergy(selected.id,rating.value))showEvidence();
 });
 return true;
}
