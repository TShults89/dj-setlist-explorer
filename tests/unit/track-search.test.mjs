import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog,searchCatalog} from '../helpers/synthetic.mjs';

function ids(app,query,metadata=false){
 return JSON.parse(app.run(`JSON.stringify(searchLibraryTracks(${JSON.stringify(query)},{metadata:${metadata}}).map(track=>track.id))`));
}

for(const count of [3206,10000])test(`${count}-track search ranks an acronym above editions and excludes single-letter substring noise`,()=>{
 const app=makeAlpha(searchCatalog(count));
 assert.equal(app.run("library.filter(t=>recordingText('Q.R.V.Z').split(' ').every(word=>recordingText(t.title+' '+t.artist+' '+t.id).includes(word))).length"),544);
 const expected=[String(count),String(count-1)];
 for(const query of ['Q.R.V.Z','qrvz','Q-R-V-Z','Q R V Z','q/r/v/z','Q.R.V.Z.'])assert.deepEqual(ids(app,query),expected);
 assert.deepEqual(ids(app,'q'),[String(count-1),String(count)]);
 assert.deepEqual(ids(app,'N.L.M'),[String(count)]);
 assert.deepEqual(ids(app,'nlm'),[String(count)]);
 assert.deepEqual(ids(app,'sYn-849x'),['SYN-849X']);
 assert.deepEqual(ids(app,'849X'),['SYN-849X']);
 assert.deepEqual(ids(app,'night\'s tide after hours'),['SYN-849X']);
 assert.deepEqual(ids(app,'nights tide after-hours'),['SYN-849X']);
 assert.deepEqual(ids(app,'missing synthetic tune'),[]);
 assert.equal(ids(app,'House',true).length,count);
 assert.equal(ids(app,'House').length,0);
});

test('search prefers an exact title then a phrase then partial words, and reads only the active catalog',()=>{
 const tracks=makeCatalog(7);
 const titles=['Synthetic Afterglow Midnight','Synthetic Midnight Aftermath','Synthetic Midnight After (Club Edit)',
  'Synthetic Midnight After','Synthetic Midnight: After','Synthetic Midnight Afterglow','Synthetic Midnight and After'];
 titles.forEach((title,index)=>tracks[index].title=title);
 const app=makeAlpha(tracks);
 assert.deepEqual(ids(app,'Synthetic Midnight After'),['4','5','3','1','2','6','7']);
 assert.deepEqual(ids(app,'Fictional Producer 03'),['3']);
 assert.deepEqual(ids(app,'1B',true),['1']);
 assert.deepEqual(ids(app,'122',true),['3']);
 app.run('library=[library[0]];');
 assert.deepEqual(ids(app,'Synthetic Midnight After'),['1']);
});
