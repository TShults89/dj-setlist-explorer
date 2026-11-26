import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog} from '../helpers/synthetic.mjs';

test('retention distinguishes proven invalid revision data from unavailable verification',async()=>{
 const a=makeAlpha(makeCatalog(60));a.headlessRender();a.run('playlist=generate();payload=payloadFromSession()');
 const out=await a.run(`(async()=>{
  const p=await packProjectRevision(payload),summary={integrity:p.integrity,catalogs:[...p.catalogs.keys()]};
  const results=[];
  try{await unpackProjectRevision({text:'bad'},p.catalogs,summary);}catch(e){results.push(e instanceof ProjectRevisionDataError);}
  const text='{';try{await unpackProjectRevision({text},p.catalogs,{...summary,integrity:await shaProjectData(text)});}catch(e){results.push(e instanceof ProjectRevisionDataError);}
  const hash=shaProjectData;shaProjectData=async()=>{throw Error('Synthetic unavailable hashing');};
  try{await unpackProjectRevision(p,p.catalogs,summary);}catch(e){results.push(!(e instanceof ProjectRevisionDataError)&&e.message==='Synthetic unavailable hashing');}finally{shaProjectData=hash;}
  return results;
 })()`);
 assert.deepEqual(Array.from(out),[true,true,true]);
});

test('editable project envelopes verify integrity and exact session data',async()=>{
 const app=makeAlpha(makeCatalog(3206));
 app.headlessRender();
 app.run('playlist=generate();moveTrack(0,3);payload=payloadFromSession()');
 const result=await app.run("encodeProjectFile('Synthetic set',payload).then(decodeProjectFile)");
 assert.equal(result.name,'Synthetic set');
 assert.equal(JSON.stringify(result.payload),app.run('JSON.stringify(payload)'));
 app.context.good=structuredClone(result);
 await assert.rejects(app.run("good.name='Different';decodeProjectFile(JSON.stringify(good))"),/integrity/);
 await assert.rejects(app.run("good.version=2;decodeProjectFile(JSON.stringify(good))"),/version/);
});

test('project schema refuses unsafe properties and missing tracks even in resealed input',async()=>{
 const app=makeAlpha();
 app.headlessRender();
 app.run('playlist=generate();payload=payloadFromSession()');
 for(const mutation of [
  "p.payload.session.frame.cfg.foreign=true",
  "p.payload.session.frame.playlist[0]='missing'",
  "p.payload.library[0].location='unexpected-path'",
  "Object.defineProperty(p.payload.session.frame.cfg,'__proto__',{value:{unsafe:true},enumerable:true})"
 ]){
  await assert.rejects(app.run(`p={format:PROJECT_FORMAT,version:1,name:'Synthetic',payload:cloneSessionValue(payload)};${mutation};sealSessionPayload(p).then(v=>decodeProjectFile(JSON.stringify(v)))`));
 }
});

test('packed versions share content-addressed catalog data and verify both revision and catalog',async()=>{
 const app=makeAlpha(makeCatalog(10000));
 app.headlessRender();
 app.run('playlist=generate();payload=payloadFromSession()');
 const result=await app.run(`(async()=>{
  const first=await packProjectRevision(payload);
  moveTrack(0,3);
  const second=await packProjectRevision(payloadFromSession());
  const catalogs=[...first.catalogs.keys()];
  const unpacked=await unpackProjectRevision(first,first.catalogs,{integrity:first.integrity,catalogs});
  return {first:[...first.catalogs.keys()],second:[...second.catalogs.keys()],text:first.text,exact:JSON.stringify(unpacked.session)===JSON.stringify(payload.session)};
 })()`);
 assert.deepEqual(Array.from(result.first),Array.from(result.second));
 assert.ok(result.exact);
 assert.ok(result.text.length<15000);
 await assert.rejects(app.run(`(async()=>{
  const prepared=await packProjectRevision(payload),catalogs=[...prepared.catalogs.keys()];
  prepared.catalogs.set(catalogs[0],'[]');
  return unpackProjectRevision(prepared,prepared.catalogs,{integrity:prepared.integrity,catalogs});
 })()`),/missing or damaged/);
});
