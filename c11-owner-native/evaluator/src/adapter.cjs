'use strict';
// Reviewer-side only. Candidate pages receive one case and its two references.
const {createHash}=require('node:crypto');
const fs=require('node:fs/promises');
const {Rubric,verifiedVersion}=require('./logic.js');

const address='https://c11-candidate.invalid/frozen.html';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const jsonSha=value=>sha(JSON.stringify(value));
const check=(yes,message)=>{if(!yes)throw Error(message);};
const Fit=['strong','plausible','weak'];
const contract='C11 candidate review v1';
const candidatesCsp="default-src 'none'; connect-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

async function ownDocument(browser,blob,observe) {
  const context=await browser.newContext({offline:true,serviceWorkers:'block',acceptDownloads:false});
  const attempts=[];
  const errors=[];
  let served=false;
  try {
    await context.route('**/*',route=>{
      const request=route.request();
      if(!served&&request.url()===address&&request.isNavigationRequest()&&request.method()==='GET'){
        served=true;
        return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:blob,headers:{'content-security-policy':candidatesCsp}});
      }
      attempts.push(request.url());
      return route.abort();
    });
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>document.addEventListener('securitypolicyviolation',event=>{
      if(['connect-src','img-src','frame-src','default-src','media-src','worker-src','form-action'].includes(event.effectiveDirective))
        window.c11BlockedResource=true;
    }));
    const response=await page.goto(address);
    check(response?.ok()&&sha(await response.body())===sha(blob),'Served artifact bytes differ from the locally frozen file.');
    const output=await observe(page);
    check(!attempts.length&&!errors.length&&!await page.evaluate(()=>window.c11BlockedResource===true),
      'Candidate attempted an external resource or raised an application exception.');
    return output;
  } finally {
    await context.close();
  }
}

async function readVersion(page) {
  const header=page.locator('#c11-review-version');
  check(await header.count()===1,'Rendered evidence-version contract is absent.');
  const output=await header.innerText();
  check(output.trim()&&output.length<=80 && await header.getAttribute('data-contract')===contract,
    'Rendered evidence-version contract is invalid.');
  return output.trim();
}

async function readEvidence(page,which) {
  const node=page.locator('#c11-'+which+'-evidence');
  check(await node.count()===1&&await node.isVisible(),'Expected one visible '+which+' evidence card.');
  const value=await node.getAttribute('data-value');
  const source=await node.locator('[data-source]').innerText();
  const wording=await node.locator('[data-wording]').innerText();
  const q=await node.getAttribute('data-qualified');
  check((q==='true'||q==='false')&&wording.trim()&&source.trim(),'Evidence attributes are incomplete.');
  const parsed=value==='unknown'?null:which==='energy'?Number(value):value;
  check(parsed===null||(which==='energy'?(value&&Number.isFinite(parsed)&&parsed>=1&&parsed<=10):Fit.includes(parsed)),
    'Rendered evidence is outside the declared scale.');
  const evidence={value:parsed,source:source.trim(),wording:wording.trim(),qualified:q==='true'};
  return {...evidence,visibleText:(await node.innerText()).trim()};
}

function recordInput(row) {
  check(row&&typeof row.caseId==='string'&&typeof row.trackId==='string'&&
    typeof row.sourceSha256==='string'&&typeof row.title==='string','Incomplete local case identity.');
  const {caseId,trackId,title,artist,genre,label,bpm,key,mix,remixer,duration,inputs,inputLimitation,sourceSha256}=row;
  // Explicit allowlist: labels, reserve, outcomes and the private catalog cannot transit this boundary.
  return {caseId,trackId,title,artist,genre,label,bpm,key,mix,remixer,duration,inputs,inputLimitation,sourceSha256};
}

async function feed(page,input) {
  const payloadBytes=Buffer.from(JSON.stringify(input));
  await page.locator('#c11-local-case').setInputFiles({name:'case.json',mimeType:'application/json',buffer:payloadBytes});
  return sha(payloadBytes);
}

async function buildProfile(browser,blob,freeze,references,brief) {
  return ownDocument(browser,blob,async page=>{
    check(await readVersion(page)===freeze.evidenceVersion,'Reference profile evidence version moved after freeze.');
    const inputSha256=await feed(page,{schema:1,phase:'reference',brief,references:references.map(recordInput)});
    const element=page.locator('#c11-observed-profile');
    await element.waitFor({state:'visible',timeout:5000});
    const receipt=JSON.parse(await element.innerText());
    check(receipt.inputSha256===inputSha256&&JSON.stringify(receipt.references)===JSON.stringify(references.map(r=>r.caseId))&&
      typeof receipt.profile==='object'&&receipt.profile!==null&&JSON.stringify(receipt.profile).length<=100000,
    'Candidate did not attest to the isolated reference-only profile construction.');
    return receipt;
  });
}

async function captureCase(browser,blob,freeze,row,profile,ratings,checkpoint) {
  return ownDocument(browser,blob,async page=>{
    const version=await readVersion(page);
    check(version===freeze.evidenceVersion,'Rendered evidence version moved after freeze.');
    const inputSha256=await feed(page,{schema:1,phase:'evaluation',case:recordInput(row),profile});
    const ack=page.locator('#c11-observed-input');
    await ack.waitFor({state:'visible',timeout:5000});
    const inputReceipt=JSON.parse(await ack.innerText());
    check(inputReceipt.caseId===row.caseId&&inputReceipt.trackId===row.trackId&&
      inputReceipt.inputSha256===inputSha256&&inputReceipt.profileSha256===jsonSha(profile),
      'Application did not acknowledge the exact isolated case and reference-only profile.');
    const observation={caseId:row.caseId,version,inputReceipt,buildSha256:freeze.buildSha256};
    const save=()=>checkpoint({type:'case',observation:{...observation}});
    observation.energy=await readEvidence(page,'energy');
    await save();
    observation.fit=await readEvidence(page,'fit');
    await save();
    const mapping=JSON.parse(await page.locator('#c11-fit-mapping').innerText());
    check(Fit.every(x=>typeof mapping[x]==='string'&&mapping[x].trim())&&
      new Set(Fit.map(x=>mapping[x])).size===3,'Rendered artist-fit mapping is incomplete.');
    observation.mapping=mapping;
    await save();
    if(ratings){
      const {energy,fit}=observation,entered=energy.value===9?3:9;
      await page.locator('#c11-personal-rating').fill(String(entered));
      await page.locator('#c11-save-rating').click();
      const after=await readEvidence(page,'energy');
      observation.ratingControl={entered,after};
      await save();
      const fitAfter=await readEvidence(page,'fit');
      observation.ratingControl={entered,after,fitAfter,passed:energy.source==='metadata estimate'&&
        after.value===entered&&after.source==='personal rating'&&JSON.stringify(fitAfter)===JSON.stringify(fit)};
      await save();
    }
    return observation;
  });
}

function wording(observation,approvedWording,synthetic) {
  const words=[observation.energy.visibleText,observation.fit.visibleText].join('\n');
  const digest=sha(words);
  const approved=approvedWording?.[digest];
  if(approved && ['clear','misleading'].includes(approved.state)&&typeof approved.evidence==='string'&&approved.evidence.trim())
    return {independentWording:approved.state,wordingEvidence:approved.evidence.slice(0,500)};
  if(synthetic && /^Synthetic /.test(observation.energy.wording) && /^Synthetic /.test(observation.fit.wording))
    return {independentWording:'clear',wordingEvidence:'Known fictional contract wording on the synthetic pilot only'};
  return {independentWording:'unreviewed',wordingEvidence:'Requires independently reviewed rendered wording digest '+digest};
}

function attachReviewer(browser,page,config) {
  return page.exposeBinding('c11ReviewHost',async(source,command,input)=>{
    check(source.page===page&&source.frame===page.mainFrame()&&page.url()===config.utilityUrl,
      'Reviewer operations are restricted to this local utility document.');
    if(command==='version')return config.versions?.[input]||null;
    const artifact=await config.artifact();
    const blob=await fs.readFile(artifact);
    check(blob.length>0&&blob.length<=30_000_000,'Candidate artifact is unavailable or exceeds the review limit.');
    if(command==='freeze'){
      check(input.synthetic===!!config.synthetic,'Synthetic and owner review modes cannot be mixed.');
      const evidenceVersion=await ownDocument(browser,blob,readVersion);
      return {buildSha256:sha(blob),evidenceVersion};
    }
    check(command==='capture','Unknown reviewer operation.');
    check(typeof input.attemptId==='string'&&/^[a-f0-9-]{36}$/.test(input.attemptId),'A private capture journal is required.');
    return capture(browser,blob,input,config,async event=>{
      check(await page.evaluate(({id,event})=>globalThis.c11CaptureCheckpoint(id,event),
        {id:input.attemptId,event})===true,'The private observation checkpoint was not saved.');
    });
  });
}

async function capture(browser,blob,{manifest,freeze},config,checkpoint=async()=>{}) {
  check(freeze.buildSha256===sha(blob),'Candidate bytes changed after freeze.');
  const {digest,...data}=manifest;
  check(digest===jsonSha(data)&&data.schema===2&&data.rubric===Rubric.name&&
    manifest.synthetic===!!config.synthetic,'The local case manifest does not match its sealed content and mode.');
  const phaseRoles=manifest.round===1?['heldOut','supplement']:['reserve','reserveSupplement'];
  check(manifest.references.length===2&&manifest.references.every(row=>row.role==='reference'&&verifiedVersion(row))&&
    manifest.rows.length>0&&manifest.rows.every(row=>phaseRoles.includes(row.role)&&verifiedVersion(row))&&
    new Set([...manifest.references,...manifest.rows].map(row=>row.caseId)).size===manifest.rows.length+2&&
    new Set([...manifest.references,...manifest.rows].map(row=>row.sourceSha256)).size===manifest.rows.length+2,
  'Only independent reference recordings and the active round may enter the evaluator.');
  const controls=manifest.rows.filter(row=>row.inputs.energy&&verifiedVersion(row)).slice(0,2);
  const profile=await buildProfile(browser,blob,freeze,manifest.references,manifest.referenceBrief);
  await checkpoint({type:'profile',profile});
  const observations=[];
  for(const row of manifest.rows) observations.push(await captureCase(browser,blob,freeze,row,profile.profile,controls.includes(row),checkpoint));
  const fitMapping=observations[0].mapping;
  check(observations.every(x=>JSON.stringify(x.mapping)===JSON.stringify(fitMapping)),
    'Artist-fit mapping changed between isolated case observations.');
  const rows=observations.map(x=>({caseId:x.caseId,energy:x.energy,fit:x.fit,...wording(x,config.approvedWording,config.synthetic)}));
  const ratingControls=observations.filter(x=>x.ratingControl).map(x=>({caseId:x.caseId,passed:x.ratingControl.passed,
    evidence:'Observed energy source and value change after an actual rating action and compared the complete fit card.'}));
  const transcriptSha256=jsonSha({rows,ratingControls,observations,profile});
  return {...freeze,schema:2,rubric:Rubric.name,synthetic:manifest.synthetic,manifestSha256:digest,fitMapping,
    rows,ratingControls,observations,profile,capture:{method:'isolated rendered DOM v1',transcriptSha256,loadedSha256:sha(blob),zeroOutbound:true}};
}

module.exports={attachReviewer,capture,ownDocument,readVersion,sha};
