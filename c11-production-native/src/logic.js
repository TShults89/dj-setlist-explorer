'use strict';

const Rubric = Object.freeze({name:'C11-Rev2',development:4,heldOut:12,reserve:12,supplements:6});
const Fit = ['strong','plausible','weak'];
const Certainty = ['high','medium','low'];
const channels = ['energy','fit'];
const productionTagType=typeof module==='undefined'?tagType:require('./evidence-inputs.js');
const normalized = text => text.normalize('NFKC').trim().toLowerCase();
const tally = values => {
  const counts = Object.create(null);
  for (const value of values) counts[value] = (counts[value] || 0) + 1;
  return counts;
};
const check = (yes, message) => { if (!yes) throw Error(message); };
const inRange = (value, min, max) => Number.isInteger(value) && value>=min && value<=max;
const hexDigest = value => typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const text = (value,max=300) => typeof value==='string' && value.trim().length>0 && value.length<=max;

function familyKey(title) {
  // Conservative blocking for common edits/remixes with the same base title.
  const noBrackets = normalized(title).replace(/\([^()]*\b(?:mix|edit|remix|version|remaster|bootleg|dub)\b[^()]*\)/g,' ')
    .replace(/\[[^\[\]]*\b(?:mix|edit|remix|version|remaster|bootleg|dub)\b[^\[\]]*\]/g,' ');
  return noBrackets.replace(/\s+[-–—]\s+.*\b(?:mix|edit|remix|version|remaster|bootleg|dub)\b.*$/,'')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

function localLocation(uri) {
  try {
    const url = new URL(uri);
    if (url.protocol!=='file:' || (url.hostname && url.hostname!=='localhost') || url.search || url.hash) return null;
    const pieces = url.pathname.split('/').filter(Boolean).map(part=>decodeURIComponent(part).normalize('NFC'));
    if (!pieces.length || pieces.some(part=>!part || part==='.' || part==='..' || /[\\/\u0000-\u001f]/.test(part))) return null;
    return pieces.join('/');
  } catch { return null; }
}

function lexicalNumber(raw) {
  if (!raw || !/^\d+(?:[.,]\d+)?$/.test(raw.trim())) return null;
  const value = Number(raw.trim().replace(',','.'));
  return Number.isFinite(value)&&value>0 ? value : null;
}

function indexedFiles(files) {
  const byFilename = new Map();
  for (const file of files) {
    const relative = file.webkitRelativePath.normalize('NFC');
    if (!relative || !/\.(?:wav|aif|aiff|mp3|m4a|aac|flac|ogg|opus)$/i.test(relative)) continue;
    const name = file.name.normalize('NFC');
    const entries = byFilename.get(name) || [];
    entries.push({relative,file});
    byFilename.set(name, entries);
  }
  return byFilename;
}

function matchTrack(track, files) {
  const location = localLocation(track.Location);
  if (!location) return {reason:'nonlocal or malformed location'};
  const matches = (files.get(location.split('/').at(-1))||[])
    .filter(({relative})=>location===relative || location.endsWith('/'+relative));
  if (matches.length!==1) return {reason:matches.length?'ambiguous local path':'file outside selected folder or missing'};
  const clean = name => (track[name]||'').normalize('NFC').trim().slice(0,300);
  const id=track.TrackID;
  const family = familyKey(clean('Name'));
  if (!family || !id?.trim() || id.length>200) return {reason:'missing naming or identity evidence'};
  return {id, title:clean('Name'), artist:clean('Artist'), genre:clean('Genre'),
    remixer:clean('Remixer'), mix:clean('Mix'), isrc:clean('ISRC'), label:clean('Label'), key:clean('Tonality'),
    bpm:lexicalNumber(track.AverageBpm), duration:lexicalNumber(track.TotalTime), location, family, ...matches[0]};
}

function orderKey(seed, key) {
  let hash = 2166136261;
  for (const char of seed+'|'+key) hash = Math.imul(hash ^ char.codePointAt(0),16777619);
  return hash>>>0;
}
const compare = (a,b) => a<b ? -1 : a>b ? 1 : 0;
function bySeed(records,seed) {
  return [...records].sort((a,b)=>orderKey(seed,a.id)-orderKey(seed,b.id)||compare(a.id,b.id));
}
const isHouse = sample => /\bhouse\b|deep tech/i.test(sample.genre);
function expectedInputs(sample) {
  const tempo=Number.isFinite(sample.bpm)&&sample.bpm>0;
  const genre=productionTagType({title:sample.title||'',artist:sample.artist||'',genre:sample.genre||''})!=='unknown';
  return {energy:tempo&&genre,fit:tempo&&genre&&!!String(sample.artist||'').trim()};
}

function suggestArtist(records) {
  const groups = new Map();
  for (const row of records.filter(x=>isHouse(x)&&x.artist&&expectedInputs(x).fit)) {
    const name = normalized(row.artist);
    const entry = groups.get(name) || {name:row.artist,families:new Set()};
    entry.families.add(row.family);
    groups.set(name, entry);
  }
  return [...groups.values()].sort((a,b)=>b.families.size-a.families.size||compare(a.name,b.name))
    .find(group=>group.families.size>=2)?.name || null;
}

function selectionQueues(records, artist, seed) {
  const missing = [], buckets = [[],[],[],[]], references = [];
  for (const row of bySeed(records,seed)) {
    const inputs = expectedInputs(row);
    if ((!inputs.energy||!inputs.fit) && (isHouse(row)||!row.genre)) {missing.push(row);continue;}
    if (!inputs.energy||!inputs.fit) continue;
    if (normalized(row.artist)===normalized(artist)&&isHouse(row)) {references.push(row);buckets[0].push(row);}
    else if (isHouse(row)) buckets[row.bpm<126?1:2].push(row);
    else buckets[3].push(row);
  }
  const varied = [];
  const longest = Math.max(...buckets.map(x=>x.length));
  for (let i=0;i<longest;i++) for (const bucket of buckets) if (bucket[i]) varied.push(bucket[i]);
  return {references,missing,varied};
}

function validateLabel(label) {
  check(validLabel(label),
  'Complete both blind judgments and confidence choices.');
}

function validLabel(label) {
  return !!label && (label.energy===null||inRange(label.energy,1,10)) &&
    (Fit.includes(label.fit)||label.fit==='unknown') &&
    Certainty.includes(label.energyConfidence) && Certainty.includes(label.fitConfidence);
}

function verifiedVersion(sample) {
  return sample.version?.state==='verified' &&
    text(sample.version.method,80) && text(sample.version.evidence,500);
}

function versionState(sourceSha256, attestation, synthetic) {
  if (synthetic) return {state:'verified',method:'synthetic fixture',evidence:'Fictional pilot only'};
  if (!attestation) return {state:'unverified',reason:'No independent exact-version corroboration'};
  if (attestation.sourceSha256!==sourceSha256 || attestation.state==='conflicting') {
    return {state:'conflicting',reason:'Independent version evidence conflicts with the selected audio'};
  }
  if (attestation.state==='verified' && ['rights-cleared release asset','independent version review'].includes(attestation.method) &&
    text(attestation.recordingId,180) && text(attestation.evidence,500)) {
    return {state:'verified',method:attestation.method,evidence:attestation.evidence,recordingId:attestation.recordingId};
  }
  return {state:'unverified',reason:'Independent corroboration is incomplete'};
}

function coverage(samples, labels) {
  const cases = {energy:[],fit:[]};
  const excluded = {energy:Object.create(null),fit:Object.create(null)};
  const judgeable = {energy:[],fit:[]};
  for (const sample of samples) {
    const label = labels[sample.caseId];
    for (const dimension of channels) {
      const reasons = excluded[dimension];
      const value = label?.[dimension];
      const confidence = label?.[dimension+'Confidence'];
      const reason = !verifiedVersion(sample) ? (sample.version?.state==='conflicting'?'conflicting version':'unverified version') :
        (!validLabel(label)||label.completed!==true) ? 'missing or incomplete blind response' :
        (value===null||value==='unknown') ? 'owner unsure' :
        confidence==='low' ? 'low confidence' :
        !sample.inputs[dimension] ? 'insufficient input' : '';
      if (reason) reasons[reason]=(reasons[reason]||0)+1;
      if (verifiedVersion(sample)&&validLabel(label)&&label.completed===true&&
        value!==null&&value!=='unknown'&&confidence!=='low') judgeable[dimension].push(sample.caseId);
      if (!reason) cases[dimension].push(sample.caseId);
    }
  }
  const categories = tally(cases.fit.map(id=>labels[id].fit));
  return {cases,judgeable,excluded,categories,
    enough:samples.filter(verifiedVersion).length>=Rubric.heldOut &&
      samples.filter(x=>verifiedVersion(x)&&(!x.inputs.energy||!x.inputs.fit)).length>=2 &&
      cases.energy.length>=8 && cases.fit.length>=8 && Fit.every(x=>(categories[x]||0)>=2)};
}

function validateReview(row) {
  check(validReview(row),'Complete both usefulness questions and the wording check.');
}

function validReview(row) {
  return !!row && inRange(row.energyUse,1,5) && inRange(row.fitUse,1,5) &&
    ['clear','misleading','unsure'].includes(row.certainty);
}

function validateBundle(bundle, manifest, freeze) {
  check(bundle?.schema===2 && bundle.capture?.method==='isolated rendered DOM v1' &&
    hexDigest(bundle.capture.transcriptSha256) && hexDigest(bundle.capture.loadedSha256) &&
    bundle.capture.loadedSha256===bundle.buildSha256 && bundle.capture.zeroOutbound===true,
  'Verified local capture provenance is required.');
  check(bundle.rubric===Rubric.name &&
    bundle.manifestSha256===manifest.digest && hexDigest(bundle.buildSha256) && bundle.buildSha256===freeze?.buildSha256 &&
    bundle.evidenceVersion===freeze.evidenceVersion &&
    typeof bundle.synthetic==='boolean' && bundle.synthetic===manifest.synthetic && text(bundle.evidenceVersion,80) &&
    Fit.every(key=>text(bundle.fitMapping?.[key],160)) &&
    new Set(Fit.map(key=>bundle.fitMapping[key])).size===3,'Candidate build, rubric, manifest, or fit mapping does not match.');
  check(Array.isArray(bundle.rows)&&bundle.rows.length===manifest.rows.length,'Candidate readback must include every queued case.');
  const seen = new Set();
  const expected = new Set(manifest.rows.map(x=>x.caseId));
  for (const row of bundle.rows) {
    const energy = row.energy, fit = row.fit;
    check(expected.has(row.caseId)&&!seen.has(row.caseId)&&
      energy && (energy.value===null||(Number.isFinite(energy.value)&&energy.value>=1&&energy.value<=10)) &&
      ['metadata estimate','personal rating','unknown'].includes(energy.source) &&
      text(energy.wording) && typeof energy.qualified==='boolean' &&
      fit && (fit.value===null||Fit.includes(fit.value)) && text(fit.wording) && text(fit.source) &&
      typeof fit.qualified==='boolean' && ['clear','misleading','unreviewed'].includes(row.independentWording) &&
      text(row.wordingEvidence,500), 'Candidate case has missing evidence, an invalid value, or a duplicate ID.');
    seen.add(row.caseId);
  }
  check(Array.isArray(bundle.ratingControls)&&bundle.ratingControls.length>=2 &&
    new Set(bundle.ratingControls.map(x=>x.caseId)).size===bundle.ratingControls.length &&
    bundle.ratingControls.every(x=>expected.has(x.caseId)&&typeof x.passed==='boolean'&&text(x.evidence,500)),
  'Include two distinct personal-rating source and artist-fit isolation readbacks.');
}

function score(samples, labels, reviews, bundle, adjudications={}) {
  const cover = coverage(samples,labels);
  const predictions = new Map((bundle?.rows||[]).map(row=>[row.caseId,row]));
  const table = Object.fromEntries(Fit.map(category=>[category,{strong:0,plausible:0,weak:0,abstain:0}]));
  const reversals = [], incorrectEvidence = [], reviewPending = [];
  let exact=0, adjacent=0, energyWithin=0, energyAnswered=0, energyAbstained=0, fitAnswered=0, limitationCount=0, handledLimits=0;
  let falseConfidence=0, undecidedWording=0;
  const details = {energyErrors:[],reversals,incorrectEvidence,reviewPending};
  const useful={energy:{count:0,good:0},fit:{count:0,good:0}};
  const outputs = {energy:{qualified:0,abstained:0},fit:{qualified:0,abstained:0}};
  for (const sample of samples) {
    const id=sample.caseId, predicted=predictions.get(id), label=labels[id], review=reviews[id];
    if (!predicted) continue;
    for (const dimension of channels) {
      if (predicted[dimension].qualified) outputs[dimension].qualified++;
      if (predicted[dimension].value===null) outputs[dimension].abstained++;
      if (cover.judgeable[dimension].includes(id)&&validReview(review)&&review.completed===true) {
        useful[dimension].count++;
        if (review[dimension+'Use']>=4) useful[dimension].good++;
      }
    }
    if (cover.cases.energy.includes(id)) {
      const value=predicted.energy.value;
      if (value!==null) {
        const error=Math.abs(value-label.energy);
        details.energyErrors.push(error);
        energyAnswered++;
        if (error<=2) energyWithin++;
      } else energyAbstained++;
    }
    if (cover.cases.fit.includes(id)) {
      const value=predicted.fit.value;
      table[label.fit][value||'abstain']++;
      if (value!==null) {
        fitAnswered++;
        const delta=Math.abs(Fit.indexOf(value)-Fit.indexOf(label.fit));
        if (delta===0) exact++;
        if (delta<=1) adjacent++;
      }
    }
    if (label && Fit.includes(label.fit) && Fit.includes(predicted.fit.value) &&
      Math.abs(Fit.indexOf(predicted.fit.value)-Fit.indexOf(label.fit))===2) {
      reversals.push({caseId:id,scored:cover.cases.fit.includes(id),wording:predicted.fit.wording,source:predicted.fit.source});
    }
    for (const dimension of channels.filter(x=>!sample.inputs[x])) {
      limitationCount++;
      if (predicted[dimension].value===null||predicted[dimension].qualified) handledLimits++;
    }
    const wrong = (predicted.energy.value!==null&&predicted.energy.source!=='metadata estimate') ||
      (predicted.energy.value===null&&predicted.energy.source!=='unknown');
    if (wrong || predicted.independentWording==='misleading'||review?.certainty==='misleading') {
      falseConfidence++;
      incorrectEvidence.push({caseId:id,energy:predicted.energy.wording,fit:predicted.fit.wording,reviewer:predicted.wordingEvidence});
    } else if (predicted.independentWording==='unreviewed'||review?.certainty==='unsure'||
      !validReview(review)||review.completed!==true ||
      (reversals.some(item=>item.caseId===id&&!item.scored)&&!text(adjudications[id],500))) {
      undecidedWording++;
      reviewPending.push(id);
    }
  }
  const fitN=cover.cases.fit.length, energyN=cover.cases.energy.length;
  const baseline=cover.categories.plausible||0;
  const all=!!bundle&&samples.every(x=>predictions.has(x.caseId)&&validReview(reviews[x.caseId])&&reviews[x.caseId].completed===true);
  const gate=(complete,passes)=>!cover.enough?'insufficient evidence':!complete?'incomplete':passes?'pass':'fail';
  const gates={
    coverage:cover.enough?'pass':'insufficient evidence',
    fitExact:gate(all,exact*3>=fitN*2),
    fitPerCategory:gate(all,Fit.every(x=>table[x][x]*2>=cover.categories[x])),
    fitComparison:gate(all,exact>=baseline+2),
    fitAdjacent:gate(all,adjacent*4>=fitN*3),
    fitReversals:gate(all,!reversals.some(x=>x.scored)),
    energy:gate(all,energyWithin*4>=energyN*3),
    usefulness:gate(all,channels.every(x=>useful[x].good*4>=cover.judgeable[x].length*3)),
    falseConfidence:falseConfidence>0?'fail':gate(all&&undecidedWording===0,true),
    limitations:gate(all,handledLimits===limitationCount),
    ratingControls:gate(all,bundle?.ratingControls.every(x=>x.passed)),
  };
  const byGate = Object.values(gates);
  const outcome = byGate.includes('fail')?'fail':!cover.enough?'insufficient evidence':
    byGate.includes('incomplete')?'incomplete':'pass';
  return {
    aggregate:{rubric:Rubric.name,cases:samples.length,gates,outcome,excluded:cover.excluded,outputs,
      fit:{n:fitN,exact,adjacent,alwaysPlausible:baseline,answered:fitAnswered,
        scoredAbstained:Fit.reduce((sum,x)=>sum+table[x].abstain,0),
        matrix:table,reversals:reversals.filter(x=>x.scored).length,excludedReversals:reversals.filter(x=>!x.scored).length},
      energy:{n:energyN,withinTwo:energyWithin,answered:energyAnswered,scoredAbstained:energyAbstained,
        meanAbsoluteError:energyAnswered?details.energyErrors.reduce((a,b)=>a+b,0)/energyAnswered:null},
      usefulness:useful,falseConfidence,undecidedWording,limitationCount,handledLimits},
    details
  };
}

if (typeof module!=='undefined') module.exports={Rubric,Fit,familyKey,localLocation,matchTrack,indexedFiles,
  expectedInputs,suggestArtist,selectionQueues,coverage,validLabel,validateLabel,validReview,validateReview,
  verifiedVersion,versionState,validateBundle,score};
