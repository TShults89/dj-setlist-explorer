'use strict';
// Reviewer's machine only. Starts a visible, persistent local utility and
// an independent headless runtime for the frozen-artifact observations.
const fs=require('node:fs/promises');
const {createRequire}=require('node:module');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {attachReviewer}=require('./adapter.cjs');
const {indexReleaseEvidence}=require('./corroboration.cjs');

async function optionalJson(file) {
  return file?JSON.parse(await fs.readFile(file,'utf8')):null;
}

async function launch() {
  const [, , configFile]=process.argv;
  if(!configFile)throw Error('Supply the reviewer configuration JSON.');
  const config=JSON.parse(await fs.readFile(configFile,'utf8'));
  for(const name of ['playwrightCheckout','profileDir','artifactFile','utilityFile'])
    if(typeof config[name]!=='string'||!path.isAbsolute(config[name]))throw Error('Missing absolute reviewer path: '+name);
  const releases=await optionalJson(config.releaseEvidenceFile);
  if(!config.synthetic&&!releases)throw Error('The reviewer must prepare independent local recording-version evidence before opening private mode.');
  const versions=releases?indexReleaseEvidence(releases):null;
  const {chromium}=createRequire(path.join(config.playwrightCheckout,'package.json'))('playwright');
  const target=pathToFileURL(config.utilityFile).href;
  const browserOptions=config.chromiumExecutable?{executablePath:config.chromiumExecutable}:{};
  const observer=await chromium.launch(browserOptions);
  try {
    const local=await chromium.launchPersistentContext(config.profileDir,{...browserOptions,headless:false,
      offline:true,serviceWorkers:'block',acceptDownloads:true});
    try {
      await local.route(/^https?:\/\//,route=>route.abort());
      const page=local.pages()[0]||await local.newPage();
      await attachReviewer(observer,page,{utilityUrl:target,synthetic:config.synthetic===true,
        artifact:()=>config.artifactFile,versions,
        approvedWording:await optionalJson(config.wordingEvidenceFile)});
      await page.goto(target);
      console.log('Local review is open. The candidate adapter exchanges files in memory.');
      await new Promise(resolve=>local.once('close',resolve));
    } finally {await local.close();}
  } finally {await observer.close();}
}
launch().catch(error=>{console.error(error.message);process.exitCode=1;});
