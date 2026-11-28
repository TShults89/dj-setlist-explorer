import test from 'node:test';import assert from 'node:assert/strict';import {makeAlpha} from '../helpers/alpha-vm.mjs';import {makeCatalog} from '../helpers/synthetic.mjs';
const ev=(remixer='Fictional Cobalt',mix='Extended Remix')=>({version:1,source:'rekordbox-xml',remixer,mix});
const app=()=>{const a=makeAlpha(makeCatalog(36));a.headlessRender();return a;};
const plain=v=>JSON.parse(JSON.stringify(v));
test('C05 typed evidence rejects malformed, unsupported and overlong attributes without mutation',()=>{
 const a=app();for(const value of [null,[],{},ev(null,null),{...ev(),version:2},{...ev(),source:'verified-audio'},{...ev(),extra:1},ev(7),ev('x'.repeat(1025)),ev('bad\u0000credit')]){a.context.value=value;assert.throws(()=>a.run('validateVersionEvidence(value)'));}
 a.context.value=ev('x'.repeat(1024),'');assert.deepEqual(plain(a.run('validateVersionEvidence(value)')),a.context.value);
 a.run('recordingKey(library[0]);library[0].versionEvidence={}');assert.throws(()=>a.run('recordingKey(library[0])'),/Invalid recording version/);
});
test('C05 credited remixes, equivalent packaging, title evidence and collaborators use conservative families',()=>{
 const a=app();a.context.cobalt=ev();a.context.violet=ev('Fictional Violet');a.context.radio=ev('Fictional Cobalt','Radio Remix');a.context.collab=ev('Fictional Cobalt & Fictional Beacon');
 const keys=a.run(`base={...library[0],title:'Synthetic Shared Signal',artist:'Fictional Main'};tracks=[{...base,id:'A',versionEvidence:cobalt},{...base,id:'B',versionEvidence:violet},{...base,id:'C',versionEvidence:radio},{...base,id:'D',title:base.title+' (Fictional Cobalt Remix)'},{...base,id:'E',versionEvidence:collab},{...base,id:'F',versionEvidence:{...cobalt,mix:'VIP Remix'}},{...base,id:'G',title:base.title+' (Fictional Violet Remix)',versionEvidence:cobalt}];tracks.map(recordingKey)`);
 assert.equal(keys[0],keys[2]);assert.equal(keys[0],keys[3]);for(const i of[1,4,5,6])assert.notEqual(keys[0],keys[i]);assert.equal(a.run('recordingVersion(tracks[6]).status'),'conflict');
 a.run(`before=recordingKey(tracks[0]);tracks[0].versionEvidence.remixer='Fictional Violet'`);assert.notEqual(a.run('recordingKey(tracks[0])'),a.run('before'));
});
test('C05 missing, blank, generic and contradictory evidence expose uncertainty rather than invented audio identity',()=>{
 const a=app();a.context.unknown=ev(null,'Extended Remix');a.context.blank=ev('',null);
 const out=a.run(`b={...library[0],title:'Synthetic Signal'};x={...b,id:'A',versionEvidence:unknown};y={...b,id:'B',versionEvidence:unknown};({unknown:recordingVersion(x).status,distinct:recordingKey(x)!==recordingKey(y),blank:recordingVersion({...b,versionEvidence:blank}).status,legacy:recordingVersionComparison(b,{...b}),sameUnknown:recordingVersionComparison(x,{...x}),missing:recordingVersionComparison(x,b)})`);
 assert.deepEqual(plain(out),{unknown:'unknown',distinct:false,blank:'unspecified',legacy:'legacy-metadata',sameUnknown:'unchanged-metadata',missing:'uncertain'});
 a.context.evidence=ev('Fictional Cobalt','Original Mix');assert.equal(a.run('recordingVersion({...library[0],versionEvidence:evidence}).status'),'conflict');
});
test('C05 same-source metadata correction preserves identity; changed or lost explicit credit does not',()=>{
 const a=app();a.context.evidence=ev();const out=a.run(`x={...library[0],versionEvidence:evidence};({correction:sameRecording(x,{...x,bpm:128,key:'9A',genre:'House',plays:8,label:'Synthetic correction'}),packaging:sameRecording(x,{...x,versionEvidence:{...evidence,mix:'Radio Remix'}}),changed:sameRecording(x,{...x,versionEvidence:{...evidence,remixer:'Fictional Violet'}}),missing:sameRecording(x,{...x,versionEvidence:undefined})})`);
 assert.deepEqual(plain(out),{correction:true,packaging:true,changed:false,missing:false});
});
test('C05 every configuration reference rejects version substitution, including annotations and rotation',()=>{
 const a=app();a.context.evidence=ev();a.run('library[0].versionEvidence=evidence;next=cloneSessionValue(library);next[0].versionEvidence.remixer="Fictional Violet"');
 for(const refs of [{savedPlaylist:['1']},{manualOrder:['1']},{locks:[{id:'1',mode:'keep'}]},{pins:[{id:'1'}]},{energyRatings:{'1':8}},{mustPlay:[{id:'1'}]},{mustPlayDraft:[{id:'1'}]},{buildDraft:{settings:{mustPlay:[{id:'1'}]}}},{refreshAvoid:['1']},{refreshHistory:[['1']]}]){a.context.refs=refs;assert.throws(()=>a.run('reconcileReferences(library,next,refs)'),/recording version.*cobalt.*violet/i);}
});
test('C05 history-only version conflicts abort XML update instead of clearing nested restore histories',()=>{
 const a=app();a.context.evidence=ev();a.run(`library[0].versionEvidence=evidence;manualChange(['1','2','3','4','5','6','7'],'Synthetic original');manualChange(['2','3','4','5','6','7'],'Synthetic remove');before=JSON.stringify(payloadFromSession());next=cloneSessionValue(library);next[0].versionEvidence.remixer='Fictional Violet'`);
 assert.throws(()=>a.run(`applyLibrary(next,{name:'Synthetic update'},true,true)`),/recording version/i);assert.equal(a.run('JSON.stringify(payloadFromSession())'),a.run('before'));
});
test('C05 optional v2 session/project contract round-trips while strict v1 is unchanged and cannot hide evidence',async()=>{
 const a=app();assert.equal(a.run('payloadFromSession().version'),1);a.context.evidence=ev();a.run('library[0].versionEvidence=evidence;payload=payloadFromSession()');assert.equal(a.run('payload.version'),2);
 const encoded=await a.run(`encodeProjectFile('Synthetic version project',payload)`);a.context.encoded=encoded;const decoded=await a.run('decodeProjectFile(encoded)');assert.equal(decoded.version,2);assert.deepEqual(plain(decoded.payload),plain(a.run('payload')));
 a.run('payload.version=1');assert.throws(()=>a.run('validateProjectSession(payload)'),/version/);
 a.run('payload.version=2;payload.library[0].audio="not permitted"');assert.throws(()=>a.run('validateProjectSession(payload)'),/Unexpected track metadata/);
});
test('C05 v2 imports retain mixed v1/v2 Import Undo and current-only policy without silent downgrade',()=>{
 const a=app();a.run('old=payloadFromSession()');a.context.evidence=ev();a.run('library[0].versionEvidence=evidence;undoState={portable:old};full=payloadFromSession()');assert.equal(a.run('full.version'),2);assert.equal(a.run('full.importUndo.version'),1);assert.doesNotThrow(()=>a.run('validateProjectSession(full)'));
 a.run('undoState={portable:full};delete library[0].versionEvidence;full=payloadFromSession()');assert.equal(a.run('full.version'),2);assert.equal(a.run('full.importUndo.version'),2);assert.equal(a.run('currentSetBackupPayload().version'),1);
 // Nested Import Undo remains intentionally unsupported; never remove it to pass.
 assert.throws(()=>a.run('validateProjectSession(full)'),/Nested import undo/);
});
test('C05 permanent track exclusions retain version evidence and cannot rebind to a different remix',()=>{
 const a=app();a.context.evidence=ev();a.run(`library=library.map(t=>({...t,collectionId:'synthetic-version-scope'}));library[0].versionEvidence=evidence;setRecommendationExclusion(library[0],'track');rules=currentExclusions();entry=rules.entries[0]`);assert.equal(a.run('rules.version'),2);assert.equal(a.run('payloadFromSession().version'),2);assert.equal(a.run('resolveExclusionTracks([entry]).size'),1);
 a.run(`library[0].versionEvidence.remixer='Fictional Violet'`);assert.equal(a.run('resolveExclusionTracks([entry]).size'),0);
 a.run(`library[0].versionEvidence.remixer='Fictional Cobalt';library[0].id='moved-ID'`);assert.equal(a.run('resolveExclusionTracks([entry]).get(entry)'),'moved-ID');
 a.run('rules.version=1');assert.throws(()=>a.run('validateExclusions(rules,library)'),/version evidence/);
});
test('C05 100000-track bound and evidence budgets remain enforced',()=>{
 const a=app();a.context.large=makeCatalog(100000).map(t=>({...t,versionEvidence:ev()}));assert.equal(a.run('validateCatalog(large).length'),100000);a.run('large.push({...large[0],id:"extra"})');assert.throws(()=>a.run('validateCatalog(large)'),/collection size/);
});
test('C05 legacy exclusions remain readable and new rules are isolated from older application writers',()=>{
 const a=app();a.run(`library=library.map(t=>({...t,collectionId:'synthetic-old-rules'}));oldRules={version:1,scope:collectionScope(),updatedAt:10,entries:[{mode:'recording',key:recordingKey(library[0]),title:library[0].title,artist:library[0].artist}]};localStorage.setItem(LEGACY_EXCLUSION_KEY+collectionScope(),JSON.stringify(oldRules))`);
 assert.deepEqual(plain(a.run('currentExclusions()')),plain(a.run('oldRules')));a.run(`setRecommendationExclusion(library[1],'track');newRules=currentExclusions();localStorage.setItem(LEGACY_EXCLUSION_KEY+collectionScope(),JSON.stringify({...oldRules,updatedAt:Date.now()+1000,entries:[]}));exclusionCache.clear()`);
 assert.deepEqual(plain(a.run('currentExclusions()')),plain(a.run('newRules')));assert.equal(a.run('newRules.entries.length'),2);
});
test('C05 final exact-metadata guard distinguishes explicit versions without dropping duplicate or protection assertions',()=>{
 const a=app();a.context.evidence=ev();a.run(`x={...library[0],versionEvidence:evidence};y={...x,id:'other',versionEvidence:{...evidence,remixer:'Fictional Violet'}};cfg.locks=[];cfg.pins=[];cfg.mustPlay=[]`);
 assert.doesNotThrow(()=>a.run('assertProtectedSet([x,y]);assertRecordingSet([x,y])'));
 assert.throws(()=>a.run('assertProtectedSet([x,{...x,id:"copy"}])'),/duplicate exact/);
 assert.throws(()=>a.run('assertProtectedSet([library[0],{...library[0],id:"copy"}])'),/duplicate exact/);
 assert.throws(()=>a.run('assertProtectedSet([x,x])'),/duplicate TrackID/);
 a.context.missing=ev(null,'Extended Remix');assert.throws(()=>a.run(`assertProtectedSet([{...library[0],id:'missing-A',title:'Untitled',artist:'',versionEvidence:missing},{...library[0],id:'missing-B',title:'Untitled',artist:'',versionEvidence:missing}])`),/duplicate exact/);
});
test('C05 all nested manual, swap, refresh, rebuild and transferred histories expose version-bearing references',()=>{
 const a=app();a.context.evidence=ev();a.run(`library[0].versionEvidence=evidence;next=cloneSessionValue(library);next[0].versionEvidence.remixer='Fictional Violet';empty=historyFrame();frame={cfg:cloneSessionValue(cfg),playlist:['1']};reflow={frame,history:cloneSessionValue(empty),manualOrder:['1'],manualUndo:[],swapUndo:[]}`);
 for(const expr of ['({...empty,manualUndo:[{frame}]})','({...empty,swapUndo:[{frame}]})','({...empty,lastFullRefresh:{frame,history:cloneSessionValue(empty)}})','({...empty,lastReflow:reflow})','({...empty,manualUndo:[{frame:{cfg:cloneSessionValue(cfg),playlist:[]},editLastReflow:reflow}]})']){
  a.run('nested='+expr);assert.ok(a.run('historyReferences(nested,library).includes("1")'));assert.throws(()=>a.run('reconcileReferences(library,next,{savedPlaylist:historyReferences(nested,library)})'),/recording version/);
 }
});
test('C05 evidence-bearing v2 retains the actual 45 MB serialization limit',()=>{
 const a=app();a.context.evidence=ev();a.run(`library[0].versionEvidence=evidence;manualChange(['1','2','3'],'Synthetic size test');value=payloadFromSession();value.session.history.manualUndo[0].syntheticPadding='x'.repeat(45000001);before=JSON.stringify(payloadFromSession())`);
 assert.throws(()=>a.run('encodeSessionPayload(value)'),/45 MB/);assert.equal(a.run('JSON.stringify(payloadFromSession())'),a.run('before'));
});
test('C05 structured version keys do not flatten root words, remixer names or version roles together',()=>{
 const a=app();a.context.evidence=ev();const out=a.run(`base={...library[0],title:'Synthetic Signal',artist:'Fictional Main'};x={...base,versionEvidence:{...evidence,remixer:'Fictional Cobalt VIP'}};y={...base,versionEvidence:{...evidence,mix:'VIP Remix'}};z={...base,title:base.title+' (VIP Remix)',versionEvidence:evidence};({differentRoles:recordingKey(x)!==recordingKey(y),sameVariant:recordingKey(y)===recordingKey(z),rootBoundary:recordingKey({...base,title:base.title+' Fictional Cobalt',versionEvidence:{...evidence,remixer:'Violet'}})!==recordingKey({...base,versionEvidence:{...evidence,remixer:'Fictional Cobalt Violet'}})})`);
 assert.deepEqual(plain(out),{differentRoles:true,sameVariant:true,rootBoundary:true});
});
test('C05 old title-remix family rules translate without rewriting their data; new version keys require v2',()=>{
 const a=app();a.context.evidence=ev();a.run(`library=library.map(t=>({...t,collectionId:'synthetic-old-family'}));library[0].title='Synthetic Signal';library[0].artist='Fictional Main';library[0].versionEvidence=evidence;legacyTrack={...library[0],title:'Synthetic Signal (Fictional Cobalt Remix)'};delete legacyTrack.versionEvidence;rule={mode:'recording',key:legacyRecordingKey(legacyTrack),title:legacyTrack.title,artist:legacyTrack.artist};saveExclusionEntries([rule]);original=JSON.stringify(currentExclusions())`);
 assert.equal(a.run('exclusionMatcher()(library[0])'),true);assert.equal(a.run('JSON.stringify(currentExclusions())'),a.run('original'));a.run('setRecommendationExclusion(library[0],"recording")');assert.equal(a.run('currentExclusions().version'),2);
});
test('C05 recovery format domains preserve the exact legacy mapping and cannot collide',()=>{
 const a=app();a.context.workspace='file:///synthetic/C05.html';a.context.scope='synthetic-collection';
 assert.equal(a.run('recoveryGroup(workspace,scope,1)'),JSON.stringify([a.context.workspace,a.context.scope]));
 assert.equal(a.run('recoveryGroup(workspace,scope)'),a.run('recoveryGroup(workspace,scope,1)'));
 assert.notEqual(a.run('recoveryGroup(workspace,scope,2)'),a.run('recoveryGroup(workspace,scope,1)'));
});
test('C05 legacy browser cache keeps separate v2 data and remains current after an explicit v1 restore',async()=>{
 const a=app();a.run(`library=library.map(t=>({...t,collectionId:'synthetic-cache-scope'}));manualChange(['1','2','3'],'Synthetic legacy cache');old=payloadFromSession()`);await a.run('cacheSession(old)');
 a.context.evidence=ev();a.run('library[0].versionEvidence=evidence;modern=payloadFromSession()');assert.equal(await a.run('cacheSession(modern)'),true);
 const protectedText=a.run('localStorage.getItem(SESSION_CACHE_V2_KEY+collectionScope())');assert.equal(JSON.parse(protectedText).version,2);
 a.run(`localStorage.setItem(SESSION_CACHE_KEY+collectionScope(),'older writer')`);assert.equal(a.run('localStorage.getItem(SESSION_CACHE_V2_KEY+collectionScope())'),protectedText);
 a.run(`old.session.frame.cfg.setName='Synthetic newer deliberate v1 restore'`);assert.equal(await a.run('cacheSession(old)'),true);
 assert.deepEqual(JSON.parse(a.run('localStorage.getItem(SESSION_CACHE_V2_KEY+collectionScope())')),plain(a.run('old')));
});
