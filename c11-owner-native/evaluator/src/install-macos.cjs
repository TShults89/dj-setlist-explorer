'use strict';
// Reviewer's provisioning command. The owner opens the generated internet location.
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {sha}=require('./adapter.cjs');
const {privateDirectory}=require('./owner-runtime.cjs');
const {port}=require('./owner-hub.cjs');

const service='org.djsetlist.c11.rehearsal';
const root=path.resolve(__dirname,'..');
const xml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const plist=body=>'<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>'+body+'</dict></plist>\n';
const domain=()=> 'gui/'+process.getuid();

async function verifyManifest() {
  const lines=(await fs.readFile(path.join(root,'MANIFEST-SHA256.txt'),'utf8')).trimEnd().split('\n');
  for(const line of lines) {
    const match=/^([a-f0-9]{64})  ([^\r\n]+)$/.exec(line);
    if(!match||path.isAbsolute(match[2])||match[2].split('/').includes('..'))throw Error('Invalid package manifest.');
    const file=path.join(root,match[2]);
    if(!(await fs.lstat(file)).isFile()||sha(await fs.readFile(file))!==match[1])throw Error('Rehearsal package failed integrity verification.');
  }
}

async function main() {
  if(process.platform!=='darwin'||process.getuid()===0)throw Error('Use the permitted logged-in Mac user session, without administrator privileges.');
  const desktop=path.join(os.homedir(),'Desktop');
  const data=path.join(os.homedir(),'Library','Application Support','C11 Synthetic Listening Rehearsal');
  const agents=path.join(os.homedir(),'Library','LaunchAgents');
  const agent=path.join(agents,service+'.plist');
  const start=path.join(desktop,'C11 Listening Rehearsal.webloc');
  if(process.argv.includes('--remove')){
    execFileSync('/bin/launchctl',['bootout',domain(),agent],{stdio:'ignore'});
    await Promise.all([fs.unlink(agent),fs.unlink(start),fs.unlink(path.join(data,'config.json'))]);
    return;
  }
  if(!process.argv.includes('--synthetic-rehearsal'))throw Error('Explicit generated rehearsal mode is required.');
  await verifyManifest();
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  for(const command of [process.execPath,chrome])await fs.access(command,fs.constants.X_OK);
  await privateDirectory(data);
  await fs.mkdir(agents,{recursive:true,mode:0o700});
  const config=path.join(data,'config.json');
  const args=[process.execPath,path.join(root,'src','owner-hub.cjs'),config];
  let madeConfig=false,madeAgent=false,madeLink=false,installed=false;
  try{
    await fs.writeFile(config,JSON.stringify({mode:'synthetic-rehearsal',data,chrome})+'\n',{flag:'wx',mode:0o600});madeConfig=true;
    await fs.writeFile(agent,plist('<key>Label</key><string>'+service+'</string><key>ProgramArguments</key><array>'+
      args.map(value=>'<string>'+xml(value)+'</string>').join('')+'</array><key>RunAtLoad</key><true/>'),{flag:'wx',mode:0o600});madeAgent=true;
    execFileSync('/bin/launchctl',['bootstrap',domain(),agent],{stdio:'pipe'});installed=true;
    const url='http://127.0.0.1:'+port+'/';
    for(let i=0;;i++){
      try{if((await fetch(url,{signal:AbortSignal.timeout(750)})).ok)break;}catch{}
      if(i>=20)throw Error('The installed launcher did not start in the logged-in session.');
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    await fs.writeFile(start,plist('<key>URL</key><string>'+url+'</string>'),{flag:'wx',mode:0o600});madeLink=true;
    console.log('Synthetic listening rehearsal provisioned.');
  }catch(error){
    if(installed)try{execFileSync('/bin/launchctl',['bootout',domain(),agent],{stdio:'ignore'});}catch{}
    for(const file of [madeLink&&start,madeAgent&&agent,madeConfig&&config])if(file)await fs.unlink(file).catch(()=>{});
    throw error;
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
