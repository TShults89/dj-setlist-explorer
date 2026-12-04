const $ = id => document.getElementById(id);
const uiContent=$('content'), uiStatus=$('status'), uiReview=$('reviewContent');
const encoder=new TextEncoder();
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
let db, session, audioContext, preparing=false, capturing=false;
let queue=Promise.resolve();
let clips=new Map();
const ownerExperience=globalThis.c11OwnerExperience||null;

function status(message, error=false) {
  uiStatus.textContent=message;
  uiStatus.classList.toggle('error',error);
}
function handled(command) {
  return async event=>{
    event?.preventDefault();
    try { await command(event); }
    catch (error) {status(error.message,true);}
  };
}
async function sha(bytes) {
  const digest = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
const shaText = value => sha(encoder.encode(value));
function openDatabase() {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('C11-private-listening-review-v2',1);
    request.onupgradeneeded=()=>{
      request.result.createObjectStore('review');
      request.result.createObjectStore('clips',{keyPath:'caseId'});
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('Close other copies of Listening Review, then reopen this file.'));
  });
}
function loadSession() {
  return new Promise((resolve,reject)=>{
    const request=db.transaction('review').objectStore('review').get('current');
    request.onsuccess=()=>resolve(request.result||null);
    request.onerror=()=>reject(request.error);
  });
}
function loadClips() {
  return new Promise((resolve,reject)=>{
    const request=db.transaction('clips').objectStore('clips').getAll();
    request.onsuccess=()=>resolve(new Map(request.result.map(x=>[x.caseId,x])));
    request.onerror=()=>reject(request.error);
  });
}
function saveSession(next, expected, preparedClips) {
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction(preparedClips?['review','clips']:'review','readwrite');
    const store=transaction.objectStore('review');
    const request=store.get('current');
    let conflict=false;
    request.onsuccess=()=>{
      if ((request.result?.revision||0)!==expected) {
        conflict=true;
        transaction.abort();
        return;
      }
      if (preparedClips) for (const clip of preparedClips.values()) transaction.objectStore('clips').put(clip);
      store.put(next,'current');
    };
    transaction.oncomplete=()=>resolve();
    transaction.onabort=()=>reject(Error(conflict?'Another window saved newer answers. Reopen this window to continue.':
      'The browser could not save this response ('+(transaction.error?.name||'storage error')+').'));
    transaction.onerror=()=>{};
  });
}
function writeState(update, preparedClips) {
  const task=queue.then(async()=>{
    const next=await update(session);
    next.revision=(session?.revision||0)+1;
    await saveSession(next,session?.revision||0,preparedClips);
    session=next;
  });
  queue=task.catch(()=>{});
  return task;
}
function safeParse(raw) {
  check(raw.length<=25_000_000 && !/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(raw),'Choose a standard Rekordbox collection XML with no external declarations.');
  const parsed=new DOMParser().parseFromString(raw,'application/xml');
  check(parsed.documentElement.tagName==='DJ_PLAYLISTS'&&!parsed.querySelector('parsererror'),'This is not a readable Rekordbox collection XML.');
  const rows=[...parsed.querySelectorAll('DJ_PLAYLISTS > COLLECTION > TRACK')];
  check(rows.length>0,'This collection XML has no track entries.');
  return rows.map(item=>Object.fromEntries([...item.attributes].map(a=>[a.name,a.value])));
}
function scanRows(xml, folders) {
  const files=indexedFiles(folders);
  const duplicateIds=tally(xml.map(row=>row.TrackID));
  const matched=[], rejected=[];
  for (const attrs of xml) {
    const row=duplicateIds[attrs.TrackID]>1?{reason:'duplicate source ID'}:matchTrack(attrs,files);
    if (row.reason) rejected.push(row.reason);
    else matched.push(row);
  }
  return {matched,rejected:tally(rejected)};
}
function wave(buffer,offset,length) {
  const rate=buffer.sampleRate, channels=Math.min(buffer.numberOfChannels,2);
  const samples=Array.from({length:channels},(_,index)=>buffer.getChannelData(index));
  const start=Math.floor(offset*rate), frames=Math.min(buffer.length-start,Math.floor(length*rate));
  const data=new ArrayBuffer(44+frames*channels*2), v=new DataView(data);
  const word=(offset,text)=>[...text].forEach((c,i)=>v.setUint8(offset+i,c.charCodeAt(0)));
  word(0,'RIFF');v.setUint32(4,data.byteLength-8,true);word(8,'WAVE');
  word(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);
  v.setUint32(24,rate,true);v.setUint32(28,rate*channels*2,true);v.setUint16(32,channels*2,true);
  v.setUint16(34,16,true);word(36,'data');v.setUint32(40,data.byteLength-44,true);
  for (let i=0;i<frames;i++) for (let c=0;c<channels;c++) {
    const sample=Math.max(-1,Math.min(1,samples[c][i+start]));
    v.setInt16(44+(i*channels+c)*2,Math.round(sample*32767),true);
  }
  return data;
}
async function selectSample(row, role, synthetic, maskTempo, requireVerified=false) {
  const {file,relative,location,...metadata}=row;
  if (file.size>100_000_000) throw Error('decode size limit');
  const raw=await file.arrayBuffer();
  const sourceSha256=await sha(raw);
  const syntheticBypass=synthetic&&!ownerExperience;
  const attestation=(!syntheticBypass&&typeof globalThis.c11ReviewHost==='function')
    ? await globalThis.c11ReviewHost('version',sourceSha256) : null;
  const version=versionState(sourceSha256,attestation,syntheticBypass);
  if (requireVerified&&!verifiedVersion({version})) throw Error(version.reason||'Independent exact-version evidence is missing');
  const decoded=await audioContext.decodeAudioData(raw);
  if (decoded.duration<(syntheticBypass?1:40)) throw Error('clip too short');
  if (row.duration===null||Math.abs(decoded.duration-row.duration)>2) throw Error('duration absent or conflicts with local file');
  const duration=Math.min(decoded.duration,synthetic?1.05:35);
  const alternateOffset=Math.max(0,Math.min(decoded.duration-duration,decoded.duration*.61-duration/2));
  const offset=Math.max(0,decoded.duration*.38-duration/2);
  if (offset+duration>decoded.duration) throw Error('clip bounds conflict');
  const excerpt=wave(decoded,offset,duration);
  const alternate=Math.abs(alternateOffset-offset)>3?wave(decoded,alternateOffset,duration):null;
  const alternateSha256=alternate?await sha(alternate):null;
  const evidence = maskTempo?{...metadata,bpm:null,originalBpm:metadata.bpm,
    inputLimitation:'controlled tempo omission in evaluation copy'}:metadata;
  return {...evidence, location,relative,sourceSha256,version,role,offset,durationDecoded:decoded.duration,
    clipSeconds:duration,alternateOffset,alternateSha256,alternate,excerpt,
    excerptSha256:await sha(excerpt),inputs:expectedInputs(evidence)};
}
async function prepareSet(records,artist,xmlDigest,synthetic,initialRejected,signal) {
  const queues=selectionQueues(records,artist,xmlDigest);
  const samples=[], families=new Set(), audioHashes=new Set(), cache=new Set(), isrcs=new Set(), recordingIds=new Set();
  const rejected={...initialRejected};
  async function fill(role, number, source, maskTempo=false) {
    let count=0;
    for (const row of source) {
      signal?.throwIfAborted();
      if (count===number) break;
      if (families.has(row.family)||cache.has(row.id)||row.isrc&&isrcs.has(normalized(row.isrc))) continue;
      check(cache.size<100,'Preparation reached the repeatable audio probe limit. The reviewer needs a narrower or more accessible collection.');
      cache.add(row.id);
      try {
        status('Preparing local excerpts · '+samples.length+' ready');
        const prepared=await selectSample(row,role,synthetic,maskTempo,true);
        signal?.throwIfAborted();
        if (audioHashes.has(prepared.sourceSha256)) throw Error('exact duplicate audio');
        if (prepared.version.recordingId && recordingIds.has(prepared.version.recordingId)) throw Error('corroborated version duplicate');
        families.add(row.family);
        audioHashes.add(prepared.sourceSha256);
        if (prepared.version.recordingId) recordingIds.add(prepared.version.recordingId);
        if(row.isrc)isrcs.add(normalized(row.isrc));
        const id=role+'-'+String(samples.length+1).padStart(2,'0');
        samples.push({...prepared,caseId:id});
        count++;
      } catch (error) {
        signal?.throwIfAborted();
        const expected=['decode size limit','clip too short','duration absent or conflicts with local file','clip bounds conflict',
          'exact duplicate audio','corroborated version duplicate','No independent exact-version corroboration',
          'Independent version evidence conflicts with the selected audio','Independent corroboration is incomplete',
          'Independent exact-version evidence is missing'];
        const reason=expected.includes(error.message)?error.message:'audio unreadable or unsupported';
        rejected[reason]=(rejected[reason]||0)+1;
      }
    }
    return count;
  }
  const minimum=(role,found,needed)=>{
    const counts=Object.entries(rejected).filter(([,count])=>count)
      .map(([reason,count])=>reason+' × '+count).join(', ');
    check(found>=needed,'Insufficient verified coverage for '+role+': '+found+' of '+needed+
      ' required. '+(counts?'Exclusions during preparation: '+counts+'.':'No more distinct eligible recordings.'));
  };
  minimum('reference',await fill('reference',2,queues.references),2);
  minimum('development',await fill('development',Rubric.development,queues.varied),Rubric.development);
  for (const role of ['heldOut','reserve']) {
    const limited=await fill(role,2,queues.missing);
    minimum(role+' input-limited recordings',limited+await fill(role,2-limited,queues.varied,true),2);
    minimum(role,2+await fill(role,10,queues.varied),Rubric.heldOut);
  }
  await fill('supplement',Rubric.supplements,queues.varied);
  await fill('reserveSupplement',Rubric.supplements,queues.varied);
  signal?.throwIfAborted();
  return {samples,rejected};
}

function button(id,label,fn) {
  const node=document.createElement('button');
  node.id=id;node.textContent=label;
  node.addEventListener('click',handled(fn));
  return node;
}
function clearAudio() {
  for (const element of uiContent.querySelectorAll('audio')) {
    element.pause();
    if (element.src.startsWith('blob:')) URL.revokeObjectURL(element.src);
    element.removeAttribute('src');
  }
}
function setup() {
  let xml=[], xmlDigest='', folder=[], matched=null, suggested=null, synthetic=ownerExperience?.synthetic===true;
  uiContent.innerHTML=`
    <h2>Check your recording sample</h2>
    <label for="xml">Rekordbox collection XML</label><input id="xml" type="file" accept=".xml">
    <label for="folder">Local music folder</label><input id="folder" type="file" webkitdirectory multiple>
    ${ownerExperience?(synthetic?'<p class="quiet">Generated rehearsal. Use only the supplied test files.</p>':'<p class="quiet">Choose only the authorized export and audio folder. Your files stay on this device.</p>'):'<label><input type="checkbox" id="pilot">Synthetic reviewer pilot</label>'}
    <p class="quiet" id="suggestion">Choose the collection export and the folder that contains its local files.</p>
    <label id="artistLabel" hidden for="artist">Reference producer</label><select id="artist" hidden></select>
    <button class="primary" id="begin" disabled>Confirm context and check sample</button>
    <button type="button" id="cancelPreparation" hidden>Cancel check</button>`;
  function inspect() {
    if (!xml.length||!folder.length) return;
    matched=scanRows(xml,folder);
    suggested=suggestArtist(matched.matched);
    const options=tally(matched.matched.filter(x=>x.artist&&isHouse(x)&&expectedInputs(x).fit).map(x=>x.artist));
    const select=$('artist');
    select.replaceChildren();
    for (const name of Object.keys(options).filter(x=>options[x]>=2).sort(compare)) select.add(new Option(name,name));
    if (suggested) select.value=suggested;
    select.hidden=$('artistLabel').hidden=!suggested;
    $('suggestion').textContent=suggested?matched.matched.length+' local files matched. Listening context: House / Tech House set planning.':
      'A reference producer with two distinct locally accessible House recordings is needed.';
    $('begin').disabled=!suggested;
  }
  $('xml').addEventListener('change',handled(async()=>{
    xml=[];matched=null;$('begin').disabled=true;
    const file=$('xml').files[0];
    if (!file) return;
    check(file.size<=25_000_000,'Collection XML exceeds the supported size.');
    const raw=await file.text();
    xml=safeParse(raw);
    xmlDigest=await shaText(raw);
    inspect();
  }));
  $('folder').addEventListener('change',handled(()=>{
    folder=Array.from($('folder').files);
    $('begin').disabled=true;
    inspect();
  }));
  $('pilot')?.addEventListener('change',()=>synthetic=$('pilot').checked);
  $('begin').addEventListener('click',handled(async()=>{
    if (preparing) return;
    const artist=$('artist').value;
    const source=matched;
    check(source&&artist,'Choose the collection, audio folder and reference context.');
    preparing=true;
    const controller=new AbortController();
    const cancel=$('cancelPreparation');
    for (const field of uiContent.querySelectorAll('input,select,button')) field.disabled=true;
    cancel.hidden=false;cancel.disabled=false;
    cancel.onclick=()=>{controller.abort();cancel.disabled=true;status('Cancelling sample check…');};

    try {
      if (synthetic) check(source.matched.every(x=>x.title.startsWith('Synthetic C11 ')),'Use fictional fixtures in the synthetic pilot.');
      audioContext=new AudioContext({sampleRate:24000});
      const {samples:prepared,rejected}=await prepareSet(source.matched,artist,xmlDigest,synthetic,source.rejected,controller.signal);
      const media=new Map(prepared.map(({caseId,excerpt,alternate})=>[caseId,{caseId,excerpt,alternate}]));
      const samples=prepared.map(({excerpt,alternate,...item})=>item);
      const development=samples.filter(x=>x.role==='development').map(x=>x.caseId);
      controller.signal.throwIfAborted();
      cancel.disabled=true;
      await writeState(()=>({schema:2,synthetic,xmlDigest,artist,context:'House / Tech House set planning',samples,rejected,
        order:development,development:{order:development,labels:{},heard:{},locked:false},
        phase:'development',labels:{},review:{},heard:{},freeze:null,
        adjudications:{},captureAttempts:[],bundle:null,round:1,archived:[]}),media);
      clips=media;
      render();
      status('Excerpts prepared. Each response saves locally.');
    } catch (error) {
      if (!controller.signal.aborted) throw error;
      status('Sample check cancelled. No listening assignment was saved.');
    } finally {
      await audioContext?.close().catch(()=>{});
      audioContext=null;
      preparing=false;
      if (!session) {
        for (const field of uiContent.querySelectorAll('input,select,button')) field.disabled=false;
        cancel.hidden=true;cancel.onclick=null;
      }
    }
  }));
}

const sampleFor = id => session.samples.find(item=>item.caseId===id);
const active = () => session.order.map(sampleFor);
const labelStore=s=>s.phase==='development'?s.development:s;
const nextUnanswered = () => session.order.find(id=>{
  const label=labelStore(session).labels[id];
  return !validLabel(label)||label.completed!==true;
});
const nextReadback = () => session.order.find(id=>!validReview(session.review[id])||session.review[id].completed!==true);
const activeCoverage = () => coverage(active(),session.labels);
function reviewCases() {
  const supplementRole=session.round===1?'supplement':'reserveSupplement';
  return session.samples.filter(x=>session.order.includes(x.caseId)||x.role===supplementRole);
}
async function manifest() {
  check(session.phase==='locked','Evaluation inputs are released only after blind responses are locked.');
  const describe=({caseId,id,title,artist,genre,label,bpm,key,mix,remixer,duration,inputs,sourceSha256,inputLimitation,version,role})=>
    ({caseId,trackId:id,title,artist,genre,label,bpm,key,mix,remixer,duration,inputs,sourceSha256,inputLimitation,version,role});
  // Reserve and all subjective fields are deliberately absent. This private
  // handoff is for the local evaluator. It is not the shareable report.
  const data={schema:2,rubric:Rubric.name,synthetic:session.synthetic,context:session.context,referenceBrief:session.artist,
    collectionSha256:session.xmlDigest,round:session.round,references:session.samples.filter(x=>x.role==='reference')
      .map(describe),
    rows:reviewCases().map(describe)};
  const sealed=JSON.stringify(data);
  return {...JSON.parse(sealed),digest:await shaText(sealed)};
}

function audioNode(pcm, id, label) {
  const node=document.createElement('audio');
  node.id=id;node.controls=true;node.preload='metadata';
  node.setAttribute('aria-label',label);node.src=URL.createObjectURL(new Blob([pcm],{type:'audio/wav'}));
  return node;
}
function choices(name, title, options, value) {
  const fields=options.map(([key,label])=>`<label class="choice"><input type="radio" name="${name}" value="${key}" ${String(value)===key?'checked':''}>${label}</label>`).join('');
  return `<fieldset><legend>${title}</legend>${fields}</fieldset>`;
}
const numbers=(max)=>Array.from({length:max},(_,i)=>[String(i+1),String(i+1)]);
const fits=[['strong','Strong'],['plausible','Plausible'],['weak','Weak'],['unknown','Unsure']];
const confidence=[['high','High'],['medium','Medium'],['low','Low']];
const readForm=form=>Object.fromEntries(new FormData(form));
function listen() {
  const id=nextUnanswered();
  if (!id) {if(session.phase==='development')renderDevelopmentComplete();else renderListeningComplete();return;}
  const row=sampleFor(id), draft=labelStore(session).labels[id]||{};
  uiContent.innerHTML=`
    <h2>${session.phase==='development'?'Development listening':'Listen and answer'}</h2>
    <p>Example ${session.order.indexOf(id)+1} of ${session.order.length} · Reference: ${esc(session.artist)}</p>
    <details><summary>Play reference clips</summary><div id="references"></div></details>
    <div id="play"></div>
    <form id="labelForm">
    ${choices('energy','Perceived energy',[...numbers(10),['unknown','Unsure']],draft.energy===null?'unknown':draft.energy)}
    ${choices('energyConfidence','Energy confidence',confidence,draft.energyConfidence)}
    ${choices('fit','Fit with the reference',fits,draft.fit)}
    ${choices('fitConfidence','Fit confidence',confidence,draft.fitConfidence)}
    <button class="primary" id="saveLabel">Continue</button></form>
    <p class="quiet">Candidate results stay hidden during this pass.</p>`;
  for (const [index,reference] of session.samples.filter(x=>x.role==='reference').entries()) {
    $('references').append(audioNode(clips.get(reference.caseId).excerpt,'reference-'+index,'Reference excerpt '+(index+1)));
  }
  const clip=clips.get(row.caseId);
  const audio=audioNode(clip.excerpt,'excerpt','Selected recording excerpt');
  $('play').append(audio);
  if (clip.alternate) {
    const group=document.createElement('details');
    group.innerHTML='<summary>Hear another section</summary>';
    group.append(audioNode(clip.alternate,'alternate','Second excerpt from this recording'));
    $('play').append(group);
  }
  const form=$('labelForm');
  const updateBlind=(s,key,data)=>s.phase==='development'
    ? {...s,development:{...s.development,[key]:{...s.development[key],[id]:data}}}
    : {...s,[key]:{...s[key],[id]:data}};
  audio.addEventListener('ended',handled(async()=>{
    await writeState(s=>updateBlind(s,'heard',true));
    status('Excerpt played. Responses are saved as you answer.');
  }));
  function label() {
    const row=readForm(form);
    return {energy:row.energy==='unknown'?null:row.energy?Number(row.energy):undefined,
      energyConfidence:row.energy==='unknown'?'low':row.energyConfidence,fit:row.fit,
      fitConfidence:row.fit==='unknown'?'low':row.fitConfidence};
  }
  form.addEventListener('change',handled(async()=>{
    const answers=label();
    status('Saving response locally…');
    await writeState(s=>updateBlind(s,'labels',answers));
    status('Response saved locally.');
  }));
  form.addEventListener('submit',handled(async()=>{
    const answers=label();
    validateLabel(answers);
    $('saveLabel').disabled=true;
    try {
      await writeState(s=>{
        check(['development','listening'].includes(s.phase)&&labelStore(s).heard[id],'Play the excerpt through before continuing.');
        return updateBlind(s,'labels',{...answers,completed:true});
      });
      status('Response saved locally.');
      render();
    } finally {if($('saveLabel'))$('saveLabel').disabled=false;}
  }));
}

function renderDevelopmentComplete() {
  uiContent.innerHTML='<h2>Development pass complete</h2><p>The reviewer can prepare the frozen candidate. The held-out recordings stay separate.</p>';
  uiContent.append(button('lockDevelopment','Lock development responses',async()=>{
    await writeState(s=>({...s,phase:'developmentLocked',development:{...s.development,locked:true}}));
    render();
    if(ownerExperience)await beginBlind('heldOut');
  }));
}
function roleOrder(role) {
  return session.samples.filter(x=>x.role===role).sort((a,b)=>orderKey(session.xmlDigest,a.caseId)-orderKey(session.xmlDigest,b.caseId)).map(x=>x.caseId);
}
async function beginBlind(role) {
  check(typeof globalThis.c11ReviewHost==='function','The reviewer launcher is needed to freeze a candidate.');
  check(session.samples.every(verifiedVersion),'This older sample includes ineligible recordings. Preserve its audit and prepare a fresh verified sample.');
  const freeze=await globalThis.c11ReviewHost('freeze',{synthetic:session.synthetic});
  check(hexDigest(freeze?.buildSha256)&&text(freeze.evidenceVersion,80),'Candidate preflight is incomplete.');
  check(!session.archived.some(round=>round.freeze?.buildSha256===freeze.buildSha256),'Use a different frozen build for reserve evaluation.');
  await writeState(s=>({...s,freeze,order:roleOrder(role),phase:'listening'}));
  render();status('Candidate frozen. Listening answers stay separate from its inputs.');
}
async function saveCaptureCheckpoint(attemptId,event) {
  await writeState(s=>{
    const current=s.captureInProgress;
    check(current?.attemptId===attemptId&&s.phase==='locked','This capture attempt is no longer active.');
    if (event.type==='profile') return {...s,captureInProgress:{...current,profile:event.profile}};
    check(event.type==='case'&&current.manifest.rows.some(row=>row.caseId===event.observation.caseId),
      'Capture observation is outside the active manifest.');
    const observations={...current.observations,[event.observation.caseId]:event.observation};
    return {...s,captureInProgress:{...current,observations}};
  });
  return true;
}
globalThis.c11CaptureCheckpoint=saveCaptureCheckpoint;

function failedCapture(s,error) {
  check(s.captureInProgress,'No private capture attempt can be archived.');
  return {...s,captureInProgress:null,captureError:error,
    captureAttempts:[...s.captureAttempts,{...s.captureInProgress,status:'failed',error}]};
}

async function captureFrozen() {
  check(typeof globalThis.c11ReviewHost==='function','The local reviewer adapter must be connected to this session.');
  if (capturing) return;
  capturing=true;
  try {
    const inputs=await manifest(), attemptId=crypto.randomUUID();
    const freeze=session.freeze;
    await writeState(s=>({...s,captureInProgress:{attemptId,manifestSha256:inputs.digest,buildSha256:freeze.buildSha256,
      evidenceVersion:freeze.evidenceVersion,manifest:inputs,profile:null,observations:{}}}));
    status('Capturing frozen evidence locally…');
    try {
      const bundle=await globalThis.c11ReviewHost('capture',{manifest:inputs,freeze,attemptId});
      validateBundle(bundle,inputs,freeze);
      check(await shaText(JSON.stringify({rows:bundle.rows,ratingControls:bundle.ratingControls,observations:bundle.observations,profile:bundle.profile}))
        ===bundle.capture.transcriptSha256,'The local capture transcript changed.');
      await writeState(s=>{
        check(s.captureInProgress?.attemptId===attemptId&&
          sameCaptureSnapshots(s.captureInProgress,bundle),'Capture did not save a matching private observation record.');
        return {...s,phase:s.adequate?'review':'insufficient',manifest:inputs,bundle,captureError:null,captureInProgress:null,
          captureAttempts:[...s.captureAttempts,{attemptId,status:'complete',manifestSha256:inputs.digest,buildSha256:freeze.buildSha256,
            transcriptSha256:bundle.capture.transcriptSha256}]};
      });
    } catch(error) {
      const failure=String(error.message).slice(0,700);
      await writeState(s=>{
        check(s.captureInProgress?.attemptId===attemptId,'This capture is no longer active.');
        return failedCapture(s,failure);
      });
      render();
      throw error;
    }
    render();
    status(session.adequate?'Independent browser readback saved. Review cards released.':
      'Browser readback saved. Insufficient listening coverage remains in the report.');
    if(ownerExperience&&session.phase==='insufficient')await prepareOwnerReceipt();
  } finally {capturing=false;}
}
function sameCaptureSnapshots(attempt,bundle) {
  return JSON.stringify(attempt.profile)===JSON.stringify(bundle.profile)&&
    Object.keys(attempt.observations).length===bundle.observations.length&&
    bundle.observations.every(card=>JSON.stringify(attempt.observations[card.caseId])===JSON.stringify(card));
}

function renderListeningComplete() {
  const cover=activeCoverage();
  const supplementRole=session.round===1?'supplement':'reserveSupplement';
  const next=session.samples.find(x=>x.role===supplementRole&&!session.order.includes(x.caseId));
  if (!cover.enough&&next) {
    uiContent.innerHTML='<h2>One more example</h2><p>A scheduled additional example can improve coverage before results are shown.</p>';
    uiContent.append(button('continueSample','Play next example',async()=>{
      await writeState(s=>({...s,order:[...s.order,next.caseId]}));
      render();
    }));
    return;
  }
  uiContent.innerHTML=cover.enough?
    '<h2>Blind pass complete</h2><p>Lock these answers before the candidate review.</p>':
    '<h2>Insufficient listening evidence</h2><p>The prescheduled examples did not provide enough judgeable cases. This round stays in the record.</p>';
  uiContent.append(button('lock','Lock listening responses',async()=>{
    await writeState(s=>({...s,phase:'locked',adequate:cover.enough}));
    render();
    status('Blind responses locked.');
    if(typeof globalThis.c11ReviewHost==='function')await captureFrozen();
  }));
}

function review() {
  const id=nextReadback();
  if (!id) {
    uiContent.innerHTML='<h2>Review complete</h2><p>Save the aggregate evaluation for local review.</p>';
    uiContent.append(button('finish','Finish review',async()=>{
      await writeState(s=>({...s,phase:'done'}));render();status('Review saved locally.');
      if(ownerExperience)await prepareOwnerReceipt();
    }));
    return;
  }
  const row=session.bundle.rows.find(x=>x.caseId===id), draft=session.review[id]||{};
  uiContent.innerHTML=`<h2>Review the evidence</h2><p>Example ${session.order.indexOf(id)+1} of ${session.order.length}</p>
    <p><strong>Energy</strong><br>${esc(row.energy.wording)}<br><span class="quiet">${esc(row.energy.source)}</span></p>
    <p><strong>Artist fit</strong><br>${esc(row.fit.wording)}<br><span class="quiet">${esc(row.fit.source)}</span></p>
    <div id="replay"></div><form id="readback">
      ${choices('energyUse','Energy usefulness (1–5)',numbers(5),draft.energyUse)}
      ${choices('fitUse','Artist fit usefulness (1–5)',numbers(5),draft.fitUse)}
      ${choices('certainty','Did the wording overstate the evidence?',[['clear','No'],['misleading','Yes'],['unsure','Unsure']],draft.certainty)}
      <button class="primary" id="saveReview">Continue</button></form>`;
  $('replay').append(audioNode(clips.get(id).excerpt,'replayClip','Replay this recording excerpt'));
  const form=$('readback');
  const answers=()=>{const d=readForm(form);return {energyUse:Number(d.energyUse)||null,fitUse:Number(d.fitUse)||null,certainty:d.certainty};};
  form.addEventListener('change',handled(async()=>{
    const data=answers();status('Saving response locally…');
    await writeState(s=>({...s,review:{...s.review,[id]:data}}));
    status('Response saved locally.');
  }));
  form.addEventListener('submit',handled(async()=>{
    const data=answers();
    validateReview(data);
    $('saveReview').disabled=true;
    try {
      await writeState(s=>({...s,review:{...s.review,[id]:{...data,completed:true}}}));
      status('Response saved locally.');render();
    } finally {if($('saveReview'))$('saveReview').disabled=false;}
  }));
}

function download(data,name) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function report() {
  const current=score(active(),session.labels,session.review,session.bundle,session.adjudications);
  return {mode:session.synthetic?'synthetic pilot':'private owner review',round:session.round,
    candidateBuildSha256:session.bundle?.buildSha256||null,...current.aggregate};
}
function reportScreen() {
  const summary=report();
  uiContent.innerHTML=`<h2>Evaluation · ${esc(summary.outcome)}</h2><p>${summary.cases} examples.
    ${summary.mode==='synthetic pilot'?'Synthetic rehearsal only.':'Local evaluation results.'}</p>
    <p>Fit exact: ${summary.fit.exact}/${summary.fit.n} · Always plausible: ${summary.fit.alwaysPlausible}/${summary.fit.n}</p>
    <p>Energy within two: ${summary.energy.withinTwo}/${summary.energy.n} · Scored reversals: ${summary.fit.reversals}</p>
    <details><summary>Acceptance checks</summary><pre id="outcomes"></pre></details>`;
  $('outcomes').textContent=Object.entries(summary.gates).map(([key,val])=>key+' · '+val).join('\n');
  if (!ownerExperience) uiContent.append(button('aggregate','Save aggregate report',()=>download(summary,'C11-aggregate.json')));
  else uiContent.append(button('prepareReceipt','Prepare local review report',prepareOwnerReceipt));
}
async function prepareOwnerReceipt() {
  check(['done','insufficient'].includes(session.phase),'The local evaluator has not completed.');
  check(typeof globalThis.c11StoreOwnerEvidence==='function','Local report preparation is unavailable.');
  await globalThis.c11StoreOwnerEvidence({scope:session.synthetic?'generated rehearsal':'private owner review',
    aggregate:report(),audit:privateMap()});
  status('Review report prepared locally.');
}

function privateMap() {
  return {schema:2,round:session.round,synthetic:session.synthetic,collectionSha256:session.xmlDigest,
    context:session.context,artist:session.artist,rejected:session.rejected,
    samples:session.samples,
    order:session.order,labels:session.labels,heard:session.heard,development:session.development,review:session.review,
    archived:session.archived,adjudications:session.adjudications,freeze:session.freeze,manifest:session.manifest,
    bundle:session.bundle,captureError:session.captureError,captureAttempts:session.captureAttempts,currentAggregate:report(),
    reviewed:score(active(),session.labels,session.review,session.bundle,session.adjudications).details};
}
function reviewer() {
  uiReview.replaceChildren();
  $('reviewTools').hidden=!session;
  if (ownerExperience) $('reviewTools').hidden=true;
  if (!session) return;
  if (session.phase==='developmentLocked') {
    uiReview.append(button('developmentReceipt','Save development-only judgments',()=>{
      const samples=session.samples.filter(x=>x.role==='development');
      download({schema:2,scope:'development only',samples,development:session.development},'C11-development-only.json');
    }));
    uiReview.append(button('beginHeldOut','Freeze candidate and start blind evaluation',()=>beginBlind('heldOut')));
  }
  if (session.phase==='locked') {
    uiReview.append(button('captureCandidate','Capture candidate locally',captureFrozen));
    if (session.captureError) {
      const detail=document.createElement('p');
      detail.textContent=session.captureError;
      uiReview.append(detail);
    }
  }
  if (['locked','done','insufficient'].includes(session.phase)) {
    uiReview.append(button('privateReceipt','Save private audit details',()=>download(privateMap(),'C11-private-audit.json')));
  }
  if (session.phase==='done') {
    const {reversals}=score(active(),session.labels,session.review,session.bundle,session.adjudications).details;
    for (const reversal of reversals) {
      const form=document.createElement('form');
      const id=reversal.caseId;
      form.innerHTML=`<p>${esc(id)} · Strong/weak reversal · ${esc(reversal.wording)}</p>
      <label for="note-${esc(id)}">Reviewer note on the disagreement or source limit</label>
      <input id="note-${esc(id)}" name="note" required maxlength="500" value="${esc(session.adjudications[id]||'')}">
      <button>Save review note</button>`;
      form.addEventListener('submit',handled(async()=>{
        const note=readForm(form).note;
        check(text(note,500),'Enter a review note.');
        await writeState(s=>({...s,adjudications:{...s.adjudications,[id]:note}}));
        render();status('Reviewer note saved. Scored reversals still fail the rubric.');
      }));
      uiReview.append(form);
    }
  }
  if (['done','insufficient'].includes(session.phase)&&session.round===1&&session.bundle) {
    uiReview.append(button('reserve','Open fresh reserve round',async()=>{
      if (!confirm('Open the untouched reserve for a new frozen build? The first round remains in local history.')) return;
      await writeState(s=>({...s,archived:[...s.archived,{round:s.round,order:s.order,labels:s.labels,
        heard:s.heard,review:s.review,adjudications:s.adjudications,freeze:s.freeze,manifest:s.manifest,bundle:s.bundle,
        captureError:s.captureError,captureAttempts:s.captureAttempts,aggregate:report(),
        details:score(active(),s.labels,s.review,s.bundle,s.adjudications).details}],
        labels:{},review:{},heard:{},adjudications:{},captureAttempts:[],captureError:null,
        phase:'reserveReady',bundle:null,manifest:null,freeze:null,round:2,order:[]}));
      render();status('First round archived locally. Freeze the next candidate to begin the reserve.');
    }));
  }
  if(session.phase==='reserveReady') {
    uiReview.append(button('privateReceipt','Save private audit details',()=>download(privateMap(),'C11-private-audit.json')));
    uiReview.append(button('beginReserve','Freeze next build and start reserve',()=>beginBlind('reserve')));
  }
}
function render() {
  clearAudio();
  if (!session) setup();
  else if (['development','listening'].includes(session.phase)&&!session.samples.every(verifiedVersion))
    uiContent.innerHTML='<h2>Listening is blocked</h2><p>This older sample contains versions without independent proof. Its saved answers remain local.</p>';
  else if (session.phase==='development'||session.phase==='listening') listen();
  else if (session.phase==='developmentLocked') {
    uiContent.innerHTML='<h2>Development responses locked</h2><p>Held-out recordings remain separate.</p>';
    if(ownerExperience)uiContent.append(button('resumeBlind','Continue to blind listening',()=>beginBlind('heldOut')));
  }
  else if (session.phase==='reserveReady') uiContent.innerHTML='<h2>Fresh reserve is sealed</h2><p>The previous round is available in local history.</p>';
  else if (session.phase==='locked') {
    uiContent.innerHTML='<h2>Listening responses locked</h2><p>Your answers are saved. The next step reads the frozen candidate locally.</p>';
    if(ownerExperience)uiContent.append(button('resumeCapture','Resume local evidence review',captureFrozen));
  }
  else if (session.phase==='review') review();
  else reportScreen();
  reviewer();
}
(async()=>{
  try {
    check(crypto?.subtle&&window.AudioContext&&window.indexedDB,'This browser cannot run the local review safely.');
    db=await openDatabase();
    const probe=db.transaction('review','readwrite');
    const verified=new Promise((resolve,reject)=>{
      probe.oncomplete=resolve;
      probe.onabort=()=>reject(Error('Local saving is unavailable. Open this file in a regular browser window.'));
    });
    const store=probe.objectStore('review');
    store.put(true,'storage-check');store.delete('storage-check');
    await verified;
    session=await loadSession();
    check(!session||session.schema===2,'This local review uses a different storage version.');
    if (session) {
      if (session.captureInProgress) await writeState(s=>failedCapture(s,'Capture was interrupted. Saved observations were retained.'));
      clips=await loadClips();
      check(session.samples.every(x=>clips.has(x.caseId)),'Prepared audio is unavailable in this browser profile.');
    }
    render();
    status(session?'Local session recovered.':'Ready for local preparation.');
  } catch (error) {status(error.message,true);}
})();
