'use strict';

// Reviewer-side, read-only acquisition verification. The independently curated
// registry supplies pinned digests and rights. This program makes no network
// requests and cannot infer an edition from filenames or metadata.
const fs=require('node:fs/promises');
const path=require('node:path');
const {createReadStream}=require('node:fs');
const {createHash}=require('node:crypto');
const {indexReleaseEvidence}=require('./corroboration.cjs');

const exact=/^[a-f0-9]{64}$/;
const nonblank=(value,n=180)=>typeof value==='string'&&value.trim()&&value.length<=n;
const check=(condition,message)=>{if(!condition)throw Error(message);};

async function sourceDigest(root,relative) {
  check(nonblank(relative,1024)&&!path.isAbsolute(relative),'Invalid local evidence path.');
  const file=await fs.realpath(path.resolve(root,relative));
  check(path.relative(root,file).split(path.sep)[0]!=='..','Evidence file is outside its authorized root.');
  const info=await fs.stat(file);
  check(info.isFile()&&info.size>0&&info.size<=100_000_000,'Unexpected evidence file size or type.');
  const hash=createHash('sha256');
  for await(const data of createReadStream(file))hash.update(data);
  return hash.digest('hex');
}

async function prepareInventory(root,registry) {
  check(registry?.schema===1&&Array.isArray(registry.records)&&registry.records.length<=5000,'Provide a bounded independently reviewed release registry.');
  root=await fs.realpath(root);
  const manifest={schema:1,records:[]},excluded={};
  const reject=reason=>{excluded[reason]=(excluded[reason]||0)+1;};
  for(const row of registry.records) {
    if(!row||row.reviewed!==true||!nonblank(row.reviewer)||!nonblank(row.rights)||
       !['publisher-release','documented-purchase'].includes(row.source)||
       !exact.test(row.assetSha256)||!exact.test(row.proofSha256)||
       !nonblank(row.recordingId)||!nonblank(row.edition)||!nonblank(row.origin)||!nonblank(row.evidence)){
      reject('insufficient independently reviewed provenance');
      continue;
    }
    if(row.source==='publisher-release'){
      let url;
      try {url=new URL(row.origin);} catch {}
      if(url?.protocol!=='https:'||url.username||url.password){reject('invalid publisher origin');continue;}
    }
    let matched;
    try {
      const asset=await sourceDigest(root,row.asset);
      const proof=await sourceDigest(root,row.proof);
      matched=asset===row.assetSha256&&proof===row.proofSha256;
    } catch {
      reject('source unavailable or outside authorized root');
      continue;
    }
    if(!matched){reject('source or evidence bytes do not match the reviewed edition');continue;}
    manifest.records.push({sourceSha256:row.assetSha256,recordingId:row.recordingId,state:'verified',
      method:'rights-cleared release asset',edition:row.edition,provenance:row.origin,evidence:row.evidence});
  }
  const index=indexReleaseEvidence(manifest);
  const counts={proposed:registry.records.length,verified:0,conflicting:0,excluded};
  for(const record of Object.values(index))counts[record.state]++;
  return {manifest,counts};
}

async function main() {
  const [input,root,output]=process.argv.slice(2);
  check(input&&root&&output,'Provide the reviewed registry, its authorized source directory and a new private output file.');
  const registry=JSON.parse(await fs.readFile(input,'utf8'));
  const {manifest,counts}=await prepareInventory(root,registry);
  const parent=await fs.stat(path.dirname(path.resolve(output)));
  check((parent.mode&0o077)===0,'Keep the inventory destination in a private directory.');
  await fs.writeFile(output,JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify(counts));
}
if(require.main===module)main().catch(error=>{
  console.error(error instanceof SyntaxError?'Invalid registry JSON.':error.code?'Local registry or inventory file was unavailable.':error.message);
  process.exitCode=1;
});
module.exports={prepareInventory};
