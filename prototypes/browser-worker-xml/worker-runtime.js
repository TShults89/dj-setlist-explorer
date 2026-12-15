// Test-only protocol. Post data only after the coordinator explicitly requests transfer.
let context=null;
const sleepToServiceMessages=()=>new Promise(resolve=>setTimeout(resolve,0));
self.onmessage=async ({data})=>{
 const {kind,id}=data;
 if(kind==='cancel'&&context?.id===id){
  const request=context;
  context=null;
  request.controller.abort();
  self.postMessage({id,kind:'cancelled'});
  return;
 }
 if(kind==='transfer'&&context?.id===id&&context.result){
  self.postMessage({id,kind:'transferred',catalog:context.result.catalog});
  return;
 }
 if(kind==='release'&&context?.id===id){
  context=null;
  self.postMessage({id,kind:'released'});
  return;
 }
 if(kind!=='parse')return;
 context?.controller.abort();
 const request={id,controller:new AbortController(),result:null};
 context=request;
 try{
  const ordered=data.mode==='playlist'?createOrderedNodeProbe():null;
  let chunks=0;
  const result=await readCollection(data.file,{
   projectTrack,finish,signal:request.controller.signal,collectTracks:data.mode!=='tokenizer',
   onTag:ordered?.onTag,yieldTask:sleepToServiceMessages,
   onChunk:stats=>{if(++chunks===1||chunks%32===0)self.postMessage({id,kind:'chunk',chunks,stats});}
  });
  if(context!==request)return;
  request.result=result;
  self.postMessage({id,kind:'ready',stats:result.stats,chunks,playlists:ordered?.result()??null});
 }catch(error){
  if(context!==request)return;
  context=null;
  self.postMessage({id,kind:'rejected',error:error.message});
 }
};
