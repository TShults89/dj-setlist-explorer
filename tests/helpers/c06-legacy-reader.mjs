import vm from 'node:vm';import{execFileSync}from'node:child_process';import{webcrypto}from'node:crypto';
const BASE='da4a40fb9c738e9d04915a0ae1a491d8ab6a0bf9';let executable;
export function validateAcceptedC05Project(value){
 if(!executable){const read=p=>execFileSync('git',['show',BASE+':src/'+p],{encoding:'utf8',maxBuffer:5000000});const manifest=JSON.parse(read('source-manifest.json'));executable=manifest.scripts.filter(p=>!['ui/generation-events.js','ui/refresh-events.js','ui/editor-events.js','ui/startup.js','ui/library-events.js'].includes(p)).map(read).join('');}
 const context=vm.createContext({value,TextEncoder,crypto:webcrypto,console,setTimeout:()=>0,window:{setTimeout:()=>0},localStorage:{getItem:()=>null,setItem:()=>{}},document:{body:{style:{}},getElementById:()=>({}),querySelector:()=>({})},confirm:()=>true});
 vm.runInContext(executable,context,{timeout:30000});return vm.runInContext('validateProjectSession(value)',context,{timeout:30000});
}
