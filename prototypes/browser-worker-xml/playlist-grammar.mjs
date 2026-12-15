// Independent ordered playlist grammar probe for the worker experiment.
function createOrderedNodeProbe(){
 let playlistTree=false,foundTree=false,nodes=0,occurrences=0;
 const folders=[],leaves=[];
 function count(value){
  if(!/^[0-9]+$/.test(value??'')||!Number.isSafeInteger(Number(value)))throw Error('Invalid playlist count.');
  return Number(value);
 }
 function onTag({event,local,attributes,depth}){
  const previous=folders.at(-1);
  if(event==='close'){
   if(playlistTree&&local==='NODE'&&previous?.depth===depth){
    if(previous.count!==previous.children)throw Error('Playlist declared count differs from actual children.');
    folders.pop();
   }
   if(local==='PLAYLISTS'&&depth===1){
    if(nodes===0||folders.length)throw Error('Incomplete playlist node tree.');
    playlistTree=false;
   }
   return;
  }
  if(depth===1&&local==='PLAYLISTS'){
   if(foundTree)throw Error('Duplicate PLAYLISTS.');
   foundTree=playlistTree=true;
   return;
  }
  if(!playlistTree)return;
  if(local==='NODE'){
   const type=attributes.get('Type'), name=attributes.get('Name');
   if(++nodes>4096||depth>25||!name||!['0','1'].includes(type))throw Error('Invalid playlist node or structure limit.');
   if(!previous&&(nodes!==1||depth!==2||type!=='0')||previous?.type==='1')throw Error('Invalid playlist folder relationship.');
   const mode=type==='1'?attributes.get('KeyType'):null;
   if(type==='1'&&!['0','1'].includes(mode))throw Error('Unsupported playlist KeyType.');
   const path=previous?[...previous.path,name]:[name],ordinals=previous?[...previous.ordinals,previous.children++]:[0];
   const entries=[];
   folders.push({type,count:count(attributes.get(type==='0'?'Count':'Entries')),children:0,path,ordinals,entries,depth});
   if(type==='1')leaves.push({path,ordinals,mode,entries});
  }else if(local==='TRACK'&&previous?.type==='1'&&depth===previous.depth+1){
   const rawKey=attributes.get('Key');
   if(++occurrences>100000||!rawKey||rawKey.length>8192)throw Error('Invalid ordered playlist occurrence.');
   previous.entries.push({ordinal:previous.children++,rawKey});
  }else throw Error('Unexpected element inside PLAYLISTS.');
 }
 return {onTag,result:()=>{
  if(!foundTree)throw Error('No ordered PLAYLISTS tree.');
  return {nodes,occurrences,leaves};
 }};
}
