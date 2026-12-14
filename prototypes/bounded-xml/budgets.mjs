import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {setImmediate as eventTurn} from 'node:timers/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {readCollection,LIMITS} from './parser.mjs';
import {legacyProjection} from './projection.mjs';

const checkout=resolve(process.argv[2]||'.'),mode=process.argv[3],count=Number(process.argv[4]);
const {projectTrack,finish}=await legacyProjection(checkout);
const xml=(n,extra='')=>new Blob(['<DJ_PLAYLISTS><COLLECTION Entries="'+n+'">',
 Array.from({length:n},(_,index)=>'<TRACK TrackID="'+String(index).padStart(6,'0')+'" Name="Synthetic '+index+'" Artist="Fictional Budget" TotalTime="240" AverageBpm="126" Tonality="8A"/>').join(''),
 '</COLLECTION>',extra,'</DJ_PLAYLISTS>']);
const input=xml(count), consumer={projectTrack,finish,yieldTask:()=>eventTurn()};
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
if(mode==='boundary'){
 let exact=await readCollection(input,{...consumer,collectTracks:false});
 assert.equal(exact.stats.tracks,100000);
 await assert.rejects(readCollection(xml(count+1),{...consumer,collectTracks:false}),/track ceiling/);
 exact=await readCollection(xml(1,'<X/>'.repeat(999997)),{...consumer,collectTracks:false});
 assert.equal(exact.stats.elements,1_000_000);
 await assert.rejects(readCollection(xml(1,'<X/>'.repeat(999998)),{...consumer,collectTracks:false}),/element or nesting ceiling/);
 const nested=depth=>'<X>'.repeat(depth)+'</X>'.repeat(depth);
 assert.equal((await readCollection(xml(1,nested(64)),{...consumer,collectTracks:false})).stats.maxDepth,64);
 await assert.rejects(readCollection(xml(1,nested(65)),{...consumer,collectTracks:false}),/nesting ceiling/);
 const tail='<DJ_PLAYLISTS><COLLECTION Entries="1"><TRACK TrackID="001"/></COLLECTION></DJ_PLAYLISTS>';
 const encoded=new TextEncoder().encode(tail);
 // Byte cap checked before slice, including a hypothetical oversized UTF-8 file.
 const lazy={size:LIMITS.bytes+1,slice(){throw Error('file was read before checking its size');}};
 await assert.rejects(readCollection(lazy,consumer),/byte ceiling/);
 assert.equal((await readCollection(new Blob([encoded]),{...consumer,limits:{...LIMITS,bytes:encoded.length}})).stats.bytes,encoded.length);
 const unicode=new Blob([tail.replace('TrackID="001"','TrackID="001" Name="Synthetic Écho 🎶"')]);
 const decoded=new TextDecoder().decode(await unicode.arrayBuffer());
 assert.ok(unicode.size>decoded.length);
 await assert.rejects(readCollection(unicode,{...consumer,limits:{...LIMITS,bytes:decoded.length}}),/byte ceiling/);
 console.log(JSON.stringify({trackLimit:[100000,100001],elementLimit:[1000000,1000001],depthLimit:[64,65],exactByteBudget:encoded.length,lazyOversizedRejected:true,utf8BytesEnforced:true}));
}else{
 const old=mode==='concurrent'?(await readCollection(input,consumer)).catalog:null;
 const oldHash=old&&hash(old);
 globalThis.gc?.();
 const start=performance.now(),before=process.memoryUsage();
 let heapPeak=before.heapUsed,rssPeak=before.rss,maxTask=0,previous=performance.now(),yields=0;
 const result=await readCollection(input,{...consumer,collectTracks:mode!=='tokenizer',
  onChunk:()=>{const memory=process.memoryUsage();heapPeak=Math.max(heapPeak,memory.heapUsed);rssPeak=Math.max(rssPeak,memory.rss);},
  yieldTask:async()=>{await eventTurn();const now=performance.now();maxTask=Math.max(maxTask,now-previous);previous=now;yields++;}
 });
 const buildAfter=process.memoryUsage();
 if(old)assert.equal(hash(old),oldHash);
 assert.equal(result.catalog?.length??count,count);
 console.log(JSON.stringify({mode,count,ms:performance.now()-start,stats:result.stats,yields,maxTaskMs:maxTask,
  baseline:{heap:before.heapUsed,rss:before.rss},sampledHighWater:{heap:Math.max(heapPeak,buildAfter.heapUsed),rss:Math.max(rssPeak,buildAfter.rss)},
  processMaxRssKiB:process.resourceUsage().maxRSS,retainedCatalogEntries:(old?.length??0)+(result.catalog?.length??0),
  retainedOldExact:old?true:null}));
}
