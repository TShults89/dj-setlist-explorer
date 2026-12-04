'use strict';
const digest=/^[a-f0-9]{64}$/;
const methods=new Set(['rights-cleared release asset','independent version review']);
const text=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;

// The evaluator performs a local join only. These records are prepared by an
// independent evidence provider or reviewer with rights to the exact asset.
function indexReleaseEvidence(manifest){
 if(!manifest||manifest.schema!==1||!Array.isArray(manifest.records))throw Error('Invalid local release evidence inventory.');
 const index=Object.create(null);
 for(const record of manifest.records){
  if(!record||!digest.test(record.sourceSha256))throw Error('Malformed release evidence digest.');
  const {sourceSha256,recordingId,method,provenance,edition,evidence}=record;
  if(record.state==='unverified')continue;
  if(record.state==='conflicting'){
   index[sourceSha256]={sourceSha256,state:'conflicting'};
   continue;
  }
  if(record.state!=='verified'||!methods.has(method)||!text(recordingId,180)||
     !text(edition,180)||!text(provenance,180)||!text(evidence,180)){
   throw Error('Exact release, evidence origin and independent proof are required.');
  }
  const previous=index[sourceSha256];
  const entry={sourceSha256,state:'verified',recordingId,edition,method,evidence:edition+' · '+provenance+' · '+evidence};
  if(previous&&(previous.state==='conflicting'||previous.recordingId!==recordingId||previous.edition!==edition)){
   index[sourceSha256]={sourceSha256,state:'conflicting'};
  }else if(!previous){
   index[sourceSha256]=entry;
  }
 }
 return index;
}
module.exports={indexReleaseEvidence};
