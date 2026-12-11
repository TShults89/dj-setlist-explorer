import assert from 'node:assert/strict';
import test from 'node:test';
import {makeAlpha} from '../helpers/alpha-vm.mjs';

test('WA-VAR-01 variation distinguishes exact unsafe and noncanonical TrackIDs',()=>{
 const app=makeAlpha();
 const series=id=>Array.from(app.run(`[0,1,2].map(v=>hash(${JSON.stringify(id)},4,v))`));
 const pairs=[['9007199254740992','9007199254740993'],['1','001'],['100','1e2']];
 for(const [left,right] of pairs){
  assert.notDeepEqual(series(left),series(right),left+' vs '+right);
  assert.deepEqual(series(left),series(left));
 }
 const historical=(n,i,v)=>((Math.sin(n*.0000198+i*7.11+v*21.047)*43758.5453)%1+1)%1;
 assert.deepEqual(series('123'),[0,1,2].map(v=>historical(123,4,v)));
 assert.deepEqual(series('0'),[0,1,2].map(v=>historical(151,4,v)));
 assert.deepEqual(series('SYN-849X'),[0,1,2].map(v=>historical(3508627405,4,v)));
});
