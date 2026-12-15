// Isolated collection tokenizer experiment. No production import or persistence hooks.
export const LIMITS=Object.freeze({
 bytes:45_000_000, elements:1_000_000, tracks:100_000, depth:64,
 tokenUnits:65_536, attributeUnits:16_384, attributes:128, nameUnits:256, chunkBytes:65_536
});
const NAME=/^[A-Za-z_][A-Za-z0-9_.-]*(?::[A-Za-z_][A-Za-z0-9_.-]*)?/;
const XML_NS='http://www.w3.org/XML/1998/namespace';
const XMLNS_NS='http://www.w3.org/2000/xmlns/';
const SPACE=/^[\t\n\r ]*/;
const XML_CHAR=/^[\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]*$/u;
const ENTITIES={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
function check(condition,message){if(!condition)throw Error(message);}
function decodeReferences(text){
 check(XML_CHAR.test(text),'Invalid XML character.');
 return text.replace(/&([^;]*);|&/g,(whole,name)=>{
  if(Object.hasOwn(ENTITIES,name))return ENTITIES[name];
  const code=/^#\d+$/.test(name)?Number(name.slice(1)):/^#x[\da-fA-F]+$/.test(name)?Number.parseInt(name.slice(2),16):NaN;
  check(Number.isInteger(code)&&code<=0x10FFFF,'Invalid XML entity reference.');
  const value=String.fromCodePoint(code);
  check(XML_CHAR.test(value),'Invalid XML character reference.');
  return value;
 });
}
function parsedName(text,limits){
 const match=text.match(NAME);
 check(match&&match[0].length<=limits.nameUnits,'Invalid or oversized XML name.');
 return match[0];
}
function parseTag(text,limits){
 let input=text.slice(1,-1),closed=input.endsWith('/');
 if(closed)input=input.slice(0,-1);
 const name=parsedName(input,limits),attributes=new Map();
 input=input.slice(name.length);
 while(input.length){
  const spaces=input.match(SPACE)[0].length;
  check(spaces,'Expected XML attribute separator.');
  input=input.slice(spaces);
  if(!input)break;
  const key=parsedName(input,limits);
  check(!attributes.has(key)&&attributes.size<limits.attributes,'Duplicate or too many XML attributes.');
  const assign=/^[\t\r\n ]*=[\t\r\n ]*(["'])/.exec(input.slice(key.length));
  check(assign,'Invalid XML attribute assignment.');
  const start=key.length+assign[0].length,end=input.indexOf(assign[1],start);
  check(end>=start&&end-start<=limits.attributeUnits,'Unclosed or oversized XML attribute.');
  const raw=input.slice(start,end);
  check(!raw.includes('<'),'Invalid less-than sign in XML attribute.');
  attributes.set(key,decodeReferences(raw.replace(/\r\n?/g,'\n').replace(/[\t\n]/g,' ')));
  input=input.slice(end+1);
 }
 return {name,attributes,closed};
}
function namespaceFrame(name,attributes,parent){
 let namespaces=parent;
 for(const [key,uri] of attributes){
  if(key!=='xmlns'&&!key.startsWith('xmlns:'))continue;
  if(namespaces===parent)namespaces=new Map(parent);
  const prefix=key==='xmlns'?'':key.slice(6);
  check(prefix!=='xmlns'&&uri!==XMLNS_NS&&(prefix==='xml'?uri===XML_NS:uri!==XML_NS)&&
   (!prefix||uri),'Invalid XML namespace binding.');
  namespaces.set(prefix,uri);
 }
 function qualify(value,isAttribute){
  const [first,local]=value.split(':');
  if(local===undefined)return [isAttribute?'':namespaces.get('')??'',first];
  check(first!=='xmlns'&&namespaces.has(first),'Undeclared XML namespace prefix.');
  return [namespaces.get(first),local];
 }
 const [,local]=qualify(name,false),seen=new Set();
 for(const key of attributes.keys()){
  if(key==='xmlns'||key.startsWith('xmlns:'))continue;
  const id=JSON.stringify(qualify(key,true));
  check(!seen.has(id),'Duplicate expanded XML attribute.');
  seen.add(id);
 }
 return {name,local,namespaces};
}
function markupEnd(buffer){
 const special=buffer.startsWith('<!--')?'-->':buffer.startsWith('<![CDATA[')?']]>':buffer.startsWith('<?')?'?>':null;
 if(special){const at=buffer.indexOf(special,2);return at<0?0:at+special.length;}
 let quote=null;
 for(let i=1;i<buffer.length;i++){
  const character=buffer[i];
  if(quote){if(character===quote)quote=null;}
  else if(character==='"'||character==="'")quote=character;
  else if(character==='>')return i+1;
 }
 return 0;
}

export async function readCollection(file,{projectTrack,finish,signal,limits=LIMITS,onChunk=()=>{},yieldTask=()=>Promise.resolve(),chunkBytes=LIMITS.chunkBytes,collectTracks=true,onTag=null}){
 signal?.throwIfAborted();
 check(Number.isInteger(file.size)&&file.size>=0&&file.size<=limits.bytes,'XML exceeds the file byte ceiling.');
 check(Number.isInteger(chunkBytes)&&chunkBytes>0&&chunkBytes<=LIMITS.chunkBytes,'Invalid read chunk budget.');
 const stack=[], tracks=[], defaultNamespaces=new Map([['xml',XML_NS]]);
 let rootSeen=false, collections=0, declaredCount=null, buffer='', tail='', bytes=0, elements=0, trackCount=0;
 let maxWindow=0,maxBuffer=0,maxDepth=0,markupCount=0,sawSignificantContent=false;
 const report=()=>({bytes,elements,tracks:trackCount,maxWindow,maxBuffer,maxDepth});
 function process(value){
  const depth=stack.length;
  if(!value.startsWith('<')){
   check(depth?XML_CHAR.test(value)&&!value.includes(']]>'):/^[\t\n\r ]*$/.test(value),'Invalid XML text.');
   if(depth)decodeReferences(value);
   if(value.length)sawSignificantContent=true;
   return;
  }
  check(XML_CHAR.test(value),'Invalid XML character in markup.');
  if(value.startsWith('<!--')){
   const body=value.slice(4,-3);
   check(!body.includes('--')&&!body.endsWith('-'),'Invalid XML comment.');
  }else if(value.startsWith('<![CDATA[')){
   check(depth>0&&XML_CHAR.test(value.slice(9,-3)),'Invalid XML CDATA section.');
  }else if(value.startsWith('<?')){
   const target=parsedName(value.slice(2),limits);
   const instruction=value.slice(2+target.length,-2);
   check(!instruction||/^[\t\n\r ]/.test(instruction),'Invalid XML processing instruction separator.');
   if(target.toLowerCase()==='xml'){
    check(target==='xml'&&!sawSignificantContent&&markupCount===0,'Misplaced XML declaration.');
    check(/^[\t\n\r ]+version[\t\n\r ]*=[\t\n\r ]*(?:"1\.0"|'1\.0')(?:[\t\n\r ]+encoding[\t\n\r ]*=[\t\n\r ]*(?:"UTF-8"|'UTF-8'|"utf-8"|'utf-8'))?(?:[\t\n\r ]+standalone[\t\n\r ]*=[\t\n\r ]*(?:"(?:yes|no)"|'(?:yes|no)'))?[\t\n\r ]*$/.test(instruction),'Unsupported XML declaration.');
   }
  }else if(value.startsWith('</')){
   const name=parsedName(value.slice(2),limits);
   check(stack.at(-1)?.name===name&&/^[\t\r\n ]*>$/.test(value.slice(name.length+2)),'Invalid or unbalanced XML closing tag.');
   if(onTag)onTag({event:'close',local:stack.at(-1).local,depth:depth-1});
   stack.pop();
  }else{
   check(!value.startsWith('<!'),'Unsupported XML declaration.');
   check(elements<limits.elements&&depth<=limits.depth,'XML element or nesting ceiling exceeded.');
   const {name,attributes,closed}=parseTag(value,limits);
   const frame=namespaceFrame(name,attributes,stack.at(-1)?.namespaces??defaultNamespaces);
   const local=frame.local;
   elements++;maxDepth=Math.max(maxDepth,depth);
   if(!depth){
    check(!rootSeen&&local==='DJ_PLAYLISTS','Expected one DJ_PLAYLISTS root.');
    rootSeen=true;
   }
   if(depth===1&&local==='COLLECTION'){
    check(++collections===1,'Ambiguous XML: multiple collections.');
    declaredCount=attributes.get('Entries')??null;
   }
   if(depth===2&&stack[1].local==='COLLECTION'&&local==='TRACK'){
    check(trackCount<limits.tracks,'XML track ceiling exceeded.');
    trackCount++;
    if(collectTracks)tracks.push(projectTrack(attributes,trackCount));
   }
   if(onTag)onTag({event:'open',local,attributes,depth});
   if(!closed)stack.push(frame);
   else if(onTag)onTag({event:'close',local,depth});
  }
  ++markupCount;sawSignificantContent=true;
 }
 function consume(final){
  let at=0;
  while(at<buffer.length){
   const rest=buffer.slice(at);
   const size=rest[0]==='<'?markupEnd(rest):rest.indexOf('<');
   if(size<=0){
    check(rest.length<=limits.tokenUnits,'XML token buffer ceiling exceeded.');
    maxWindow=Math.max(maxWindow,rest.length);
    if(final){
     check(rest[0]!=='<','Unclosed XML markup.');
     process(rest);at=buffer.length;
    }
    break;
   }
   check(size<=limits.tokenUnits,'XML token buffer ceiling exceeded.');
   maxWindow=Math.max(maxWindow,size);
   process(rest.slice(0,size));at+=size;
  }
  buffer=buffer.slice(at);
 }
 const decoder=new TextDecoder('utf-8',{fatal:true});
 for(let offset=0;offset<file.size;offset+=chunkBytes){
  signal?.throwIfAborted();
  const block=await file.slice(offset,offset+chunkBytes).arrayBuffer();
  signal?.throwIfAborted();
  check(block.byteLength===Math.min(chunkBytes,file.size-offset),'Source returned unexpected bytes.');
  bytes+=block.byteLength;
  const text=decoder.decode(block,{stream:true});
  check(!/<!DOCTYPE|<!ENTITY/i.test(tail+text),'DTD or entity declarations are forbidden.');
  tail=(tail+text).slice(-10);
  buffer+=text;
  maxBuffer=Math.max(maxBuffer,buffer.length);
  consume(false);
  onChunk(report());
  await yieldTask();
 }
 signal?.throwIfAborted();
 buffer+=decoder.decode();
 consume(true);
 check(rootSeen&&!stack.length&&collections===1&&trackCount,'Incomplete XML collection.');
 const catalog=collectTracks?finish(tracks,declaredCount):null;
 signal?.throwIfAborted();
 return {catalog,stats:report()};
}
export function createImportGate(accept){
 let current=null;
 return Object.freeze({
  async run(read){
   current?.abort();
   const request=new AbortController();
   current=request;
   try{
    const value=await read(request.signal);
    if(current!==request||request.signal.aborted)return {status:'discarded'};
    accept(value);
    return {status:'accepted'};
   }catch(error){
    if(current!==request||request.signal.aborted)return {status:'discarded'};
    throw error;
   }finally{if(current===request)current=null;}
  },
  cancel(){current?.abort();current=null;}
 });
}
