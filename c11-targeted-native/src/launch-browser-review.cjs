'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {attachReviewer,ownDocument,readVersion,sha}=require('./adapter.cjs');
const {indexReleaseEvidence}=require('./corroboration.cjs');

const resources=path.join(__dirname,'..');
async function localChrome(){
 const apps=[
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  path.join(os.homedir(),'Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
 ];
 for(const executablePath of apps){
  try{await fs.access(executablePath);return executablePath;}catch{}
 }
 throw Error('A compatible installed Google Chrome could not be located. The reviewer needs to check this Mac.');
}
async function launch(){
 const receipt=JSON.parse(await fs.readFile(path.join(resources,'review-build.json'),'utf8'));
 const artifact=path.join(resources,'C11_Candidate.html');
 const utility=path.join(resources,'C11_Local_Listening_Review.html');
 const [candidate,code]=await Promise.all([fs.readFile(artifact),fs.readFile(utility)]);
 if(sha(candidate)!==receipt.candidateSha256||sha(code)!==receipt.utilitySha256)throw Error('The frozen review package did not match its manifest.');
 const selfTest=process.argv.includes('--self-test');
 const support=path.join(os.homedir(),'Library','Application Support','DJ Setlist Explorer','C11 Listening Review','browser-route-synthetic');
 const location=selfTest?await fs.mkdtemp(path.join(os.tmpdir(),'c11-packaged-smoke-')):support;
 await fs.mkdir(location,{recursive:true,mode:0o700});
 const localUtility=path.join(location,'C11_Local_Listening_Review.html');
 await fs.writeFile(localUtility,code,{mode:0o600});
 const url=pathToFileURL(localUtility).href;
 const options={executablePath:await localChrome()};
 const observer=await chromium.launch(options);
 let routed=0;
 try{
  const observedVersion=await ownDocument(observer,candidate,readVersion);
  if(observedVersion!==receipt.evidenceVersion)throw Error('The observed candidate evidence version changed.');
  const local=await chromium.launchPersistentContext(path.join(location,'browser'),{...options,headless:selfTest,
   offline:true,serviceWorkers:'block',acceptDownloads:true});
  try{
   await local.route(/^https?:\/\//,route=>{routed++;return route.abort();});
   const page=local.pages()[0]||await local.newPage();
   await attachReviewer(observer,page,{utilityUrl:url,synthetic:true,artifact:()=>artifact,
    versions:indexReleaseEvidence({schema:1,records:[]})});
   await page.goto(url);
   await page.getByText(/^(Ready for local preparation\.|Local session recovered\.)$/).waitFor();
   if(await page.locator('#pilot').count()){
    await page.locator('#pilot').check();
    const pilot=path.join(resources,'pilot');
    await page.locator('#xml').setInputFiles(path.join(pilot,'Synthetic Collection.xml'));
    await page.locator('#folder').setInputFiles(path.join(pilot,'SyntheticAudio'));
    await page.locator('#begin').waitFor();
    await page.evaluate(()=>{
     for(const id of ['xml','folder','pilot'])document.getElementById(id).disabled=true;
     document.getElementById('suggestion').textContent='Generated review recordings are loaded. No private collection access is needed.';
    });
   }
   if(selfTest){
    await page.locator('#begin').click();
    await page.locator('#labelForm').waitFor();
    await page.locator('#excerpt').evaluate(audio=>{audio.muted=true;return audio.play();});
    await page.waitForFunction(()=>labelStore(session).heard[nextUnanswered()]===true);
    await page.locator('input[name=energy][value="6"]').check();
    await page.getByText('Response saved locally.',{exact:true}).waitFor();
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('input[name=energy][value="6"]')?.checked===true);
    if(routed)throw Error('Unexpected external application navigation.');
    const frozen=await page.evaluate(()=>globalThis.c11ReviewHost('freeze',{synthetic:true}));
    if(frozen.buildSha256!==receipt.candidateSha256||frozen.evidenceVersion!==receipt.evidenceVersion)throw Error('The local browser binding failed its packaged freeze check.');
    const report=JSON.stringify({platform:process.platform,architecture:process.arch,utilitySha256:sha(code),
     browser:observer.version(),preparedGeneratedDevelopment:true,realDecodedPlayback:true,responseRecovered:true,outboundApplicationRequests:routed,frozen});
    const output=process.argv[process.argv.indexOf('--self-test')+1];
    if(output)await fs.writeFile(output,report+'\n',{flag:'wx',mode:0o600});
    console.log(report);
    return;
   }
   await new Promise(resolve=>local.once('close',resolve));
  }finally{await local.close();}
 }finally{
  await observer.close();
  if(selfTest)await fs.rm(location,{recursive:true,force:true});
 }
}
launch().catch(error=>{console.error(error.message);process.exitCode=1;});
