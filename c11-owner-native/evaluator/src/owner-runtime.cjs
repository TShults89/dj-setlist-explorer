'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {randomUUID}=require('node:crypto');
const {attachReviewer,ownDocument,readVersion,sha}=require('./adapter.cjs');
const {indexReleaseEvidence}=require('./corroboration.cjs');
const {prepareInventory}=require('./preflight.cjs');

const candidateSha='4364f65382d77da5f6861e55d1dd8b92fedf5b1617cb7838fd40947b79cb698c';
const evidenceVersion='C11 metadata evidence v1';
const check=(ok,message)=>{if(!ok)throw Error(message);};

async function privateDirectory(dir) {
  await fs.mkdir(dir,{recursive:true,mode:0o700});
  const stat=await fs.lstat(dir);
  check(stat.isDirectory()&&!(stat.mode&0o077)&&(process.getuid===undefined||stat.uid===process.getuid()),
    'The review directory must belong to this user and allow only their access.');
}

async function prepareRuntime(root,data,config) {
  await privateDirectory(data);
  const artifact=path.join(root,'C11_Candidate.html'), utility=path.join(root,'C11_Local_Listening_Review.html');
  const [candidate,document,built]=await Promise.all([fs.readFile(artifact),fs.readFile(utility),
    fs.readFile(path.join(root,'review-build.json'),'utf8').then(JSON.parse)]);
  check(built.candidateSha256===candidateSha&&sha(candidate)===candidateSha&&built.utilitySha256===sha(document)&&
    built.evidenceVersion===evidenceVersion,'The installed candidate or utility differs from the review receipt.');
  check(config.mode==='synthetic-rehearsal'&&built.mode===config.mode,
    'This reviewed package only admits generated rehearsals. Private review requires separate approval and provisioning.');
  const registryFile=config.registryPath||path.join(root,'pilot','authorized-releases.json');
  const registry=JSON.parse(await fs.readFile(registryFile,'utf8'));
  const {manifest,counts}=await prepareInventory(path.join(root,'pilot'),registry);
  const versions=indexReleaseEvidence(manifest);
  const local=path.join(data,'C11_Local_Listening_Review.html');
  const staged=local+'.'+randomUUID();
  await fs.writeFile(staged,document,{flag:'wx',mode:0o600});
  await fs.rename(staged,local);
  return {artifact,candidate,local,versions,counts};
}

async function openEvaluation({root,data,chromium,executablePath,headless=false,config={mode:'synthetic-rehearsal'}}) {
  const {artifact,candidate,local,versions,counts}=await prepareRuntime(root,data,config);
  const target=pathToFileURL(local).href, launch={executablePath};
  const observer=await chromium.launch(launch);
  let ui,attempted=0;
  try{
    check(await ownDocument(observer,candidate,readVersion)===evidenceVersion,'The exact candidate observer is unavailable.');
    const profile=path.join(data,'chrome-profile');
    const reports=path.join(data,'private-reports');
    await privateDirectory(profile);
    await privateDirectory(reports);
    ui=await chromium.launchPersistentContext(profile,{...launch,headless,offline:true,serviceWorkers:'block',acceptDownloads:false});
    await ui.route(/^https?:\/\//,route=>{attempted++;return route.abort();});
    const page=ui.pages()[0]||await ui.newPage();
    await page.addInitScript({content:'if(location.href==='+JSON.stringify(target)+')Object.defineProperty(globalThis,"c11OwnerExperience",{value:Object.freeze({synthetic:true})})'});
    await attachReviewer(observer,page,{utilityUrl:target,synthetic:true,versions,artifact:async()=>{
      check(sha(await fs.readFile(artifact))===candidateSha,'The installed candidate changed after launch.');
      return artifact;
    }});
    await page.exposeBinding('c11StoreOwnerEvidence',async(source,output)=>{
      check(source.page===page&&source.frame===page.mainFrame()&&page.url()===target&&
        output?.scope==='generated rehearsal'&&output.audit?.synthetic===true&&
        output.audit.bundle?.buildSha256===candidateSha&&output.aggregate?.round===output.audit.round,
        'Local report origin, mode or candidate receipt does not match.');
      const body=JSON.stringify(output,null,2)+'\n';
      check(Buffer.byteLength(body)<=30_000_000,'Local review report is too large.');
      await fs.writeFile(path.join(reports,'generated-'+randomUUID()+'.json'),body,{flag:'wx',mode:0o600});
      return true;
    });
    await page.goto(target);
    await page.getByText(/^(Ready for local preparation\.|Local session recovered\.)$/).waitFor();
    const closed=new Promise(resolve=>ui.once('close',resolve));
    closed.then(()=>observer.close()).catch(()=>{});
    return {page,counts,profile,reports,closed,outbound:()=>attempted,close:()=>ui.close()};
  }catch(error){
    await ui?.close().catch(()=>{});
    await observer.close();
    throw error;
  }
}
module.exports={openEvaluation,privateDirectory,candidateSha,evidenceVersion};
