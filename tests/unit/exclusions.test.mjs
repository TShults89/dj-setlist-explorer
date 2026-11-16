import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {replacementCatalog} from '../helpers/synthetic.mjs';

function setup(count=80){
 const app=makeAlpha(replacementCatalog(count).map(track=>({...track,collectionId:'synthetic-a',sourceId:track.id})));
 app.headlessRender();
 app.run('render=()=>{};updateSelection()');
 return app;
}
test('temporary exclusions affect only the intended picker or successful automatic cycle',()=>{
 const a=setup();
 a.run("notThisTime(library[6],'swap')");
 assert.equal(a.run("exclusionMatcher('swap')(library[7])"),true);
 assert.equal(a.run("exclusionMatcher('neighbor')"),null);
 assert.equal(a.run('exclusionMatcher()'),null);
 a.run("finishRecommendationCycle('swap')");
 assert.equal(a.run("exclusionMatcher('swap')"),null);
 const first=a.run('playlist[0].id');
 a.context.selectedId=first;
 a.run("globalThis.savedFamily=recordingKey(playlist[0]);notThisTime(playlist[0],'next');refreshEntireSet()");
 a.flushTimers();
 assert.equal(a.run('playlist.some(track=>recordingKey(track)===savedFamily)'),false);
 assert.equal(a.run('exclusionMatcher()'),null);
 assert.equal(a.run('payloadFromSession().exclusions'),undefined);
});
test('exact and recording exclusions reach the planner, replacement and neighbor lists while manual tracks stay eligible',()=>{
 const a=setup();
 a.run("cfg.manualOrder=['1','2','3'];updateSelection();setRecommendationExclusion(library[6],'track')");
 assert.equal(a.run('exclusionMatcher()(library[6])'),true);
 assert.equal(a.run('exclusionMatcher()(library[7])'),false);
 a.run("setRecommendationExclusion(library[6],'recording')");
 assert.equal(a.run('planGeneratedSet().tracks.some(track=>recordingKey(track)===recordingKey(library[6]))'),false);
 assert.equal(a.run('rankedReplacementCandidates(1).some(({track})=>recordingKey(track)===recordingKey(library[6]))'),false);
 assert.equal(a.run('neighborCandidates(1).some(({track})=>recordingKey(track)===recordingKey(library[6]))'),false);
 assert.equal(a.run('exclusionMatcher()(library[22])'),false);
 assert.equal(a.run('addEligibility(library[6])'),'');
 assert.equal(a.run('swapEligibility(library[6],1)'),'');
 a.run("cfg.mustPlay=[{id:'7',placement:'opening',locked:true,slot:null}];globalThis.out=planGeneratedSet()");
 assert.equal(a.run('out.tracks[0].id'),'7');
 assert.match(a.run("out.diagnostics.join(' ')"),/excluded song\(s\) stayed because of Must-Play/);
});
test('XML updates corroborate exact identity and scope across reused and changed IDs',()=>{
 const a=setup();
 a.run("setRecommendationExclusion(library[22],'track');globalThis.excludedTrack={...library[22]};globalThis.priorCatalog=library");
 a.run("library=[...library.slice(0,22),{...library[22],title:'Synthetic unrelated'},...library.slice(23),{...excludedTrack,id:'new-id',sourceId:'new-id'}]");
 assert.equal(a.run('exclusionMatcher()(library[22])'),false);
 assert.equal(a.run('exclusionMatcher()(library.at(-1))'),true);
 a.run("library.push({...excludedTrack,id:'ambiguous-id'})");
 assert.equal(a.run('exclusionMatcher()(library.at(-1))'),false);
 a.run("library=library.map(t=>({...t,collectionId:'synthetic-b'}))");
 assert.equal(a.run('exclusionMatcher()'),null);
 a.run('library=priorCatalog');
 assert.equal(a.run('exclusionMatcher()(library[22])'),true);
});
test('portable rules load in a clean collection and cannot resurrect cleared local rules',async()=>{
 const a=setup();
 a.run("setRecommendationExclusion(library[6],'recording');globalThis.exported=payloadFromSession();validateProjectSession(exported)");
 a.run('saveExclusionEntries([]);adoptPortableExclusions(exported)');
 assert.equal(a.run('exclusionMatcher()'),null);
 a.run('exclusionCache.clear();exclusionCopies.clear()');
 a.storage.clear();
 a.run('adoptPortableExclusions(exported)');
 assert.equal(a.run('exclusionMatcher()(library[6])'),true);
 assert.throws(()=>a.run("validateExclusions({...exported.exclusions,scope:'synthetic-other'},library)"),/collection identity/);
});
test('quota failures keep successive rule edits and a newer recovery copy supersedes stale local rules',()=>{
 const a=setup();
 a.run("setRecommendationExclusion(library[6],'track');globalThis.oldPayload=payloadFromSession()");
 a.context.localStorage.setItem=()=>{throw Error('synthetic quota');};
 assert.equal(a.run("setRecommendationExclusion(library[10],'track')"),false);
 assert.equal(a.run("setRecommendationExclusion(library[15],'track')"),false);
 assert.equal(a.run('currentExclusions().entries.length'),3);
 a.run('globalThis.newPayload=payloadFromSession();exclusionCopies.clear();exclusionCache.clear()');
 assert.equal(a.run('currentExclusions().entries.length'),1);
 a.run('adoptPortableExclusions(newPayload);adoptPortableExclusions(oldPayload)');
 assert.equal(a.run('currentExclusions().entries.length'),3);
 assert.equal(a.run('saveExclusionEntries([])'),false);
 a.run('adoptPortableExclusions(newPayload);exclusionCache.clear()');
 assert.equal(a.run('currentExclusions().entries.length'),0);
 assert.throws(()=>a.run('validateExclusions({...newPayload.exclusions,updatedAt:-1},library)'),/Invalid recommendation exclusions/);
});
