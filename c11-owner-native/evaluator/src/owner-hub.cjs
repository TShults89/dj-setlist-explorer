'use strict';
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomBytes,timingSafeEqual}=require('node:crypto');
const {openEvaluation}=require('./owner-runtime.cjs');

const port=47631;
const bind='127.0.0.1';
const maxBody=110;
function page(nonce,message) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>C11 Listening Review</title></head>
  <body><main><h1>C11 Listening Review</h1><p>${message}</p><form action="/open" method="post"><input type="hidden" name="nonce" value="${nonce}"><button>Open evaluation</button></form>
  <p>The review opens in its own browser window. Files and answers never pass through this launch page.</p></main></body></html>`;
}
async function listenHub(open,listenPort=port) {
  const nonce=randomBytes(32).toString('hex');
  let active=null,launching=false;
  let message='Open the prepared local evaluation.';
  const server=http.createServer({requestTimeout:4000,headersTimeout:4000,maxHeaderSize:4096},async(req,res)=>{
    const address=bind+':'+server.address().port, origin='http://'+address;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Content-Security-Policy',"default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    const end=(status,body='')=>{res.writeHead(status,{'Content-Type':'text/html; charset=utf-8'});res.end(body);};
    if(req.headers.host!==address)return end(400);
    if(req.method==='GET'&&req.url==='/')return end(200,page(nonce,message));
    if(req.method!=='POST'||req.url!=='/open')return end(404);
    if(req.headers.origin!==origin||req.headers['sec-fetch-site']!=='same-origin'||
      req.headers['content-type']!=='application/x-www-form-urlencoded')return end(403);
    try{
      const chunks=[];let size=0;
      for await(const chunk of req){
        size+=chunk.length;
        if(size>maxBody)return end(413);
        chunks.push(chunk);
      }
      const body=Buffer.concat(chunks);
      const expected=Buffer.from('nonce='+nonce);
      if(body.length!==expected.length||!timingSafeEqual(body,expected))return end(403);
      if(!launching&&!active){
        launching=true;message='Opening the local evaluation in Chrome…';
        open().then(result=>{
          active=result;message='The local evaluation is open in Chrome.';
          result.closed.then(()=>{active=null;message='Open the prepared local evaluation.';});
        }).catch(()=>{message='The local evaluation could not open. The reviewer can verify the installation.';})
          .finally(()=>{launching=false;});
      }
      res.writeHead(303,{'Location':'/'});res.end();
    }catch{if(!res.headersSent)end(400);}
  });
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(listenPort,bind,resolve);
  });
  return {url:'http://'+bind+':'+server.address().port+'/',close:()=>new Promise(resolve=>server.close(resolve))};
}

async function main() {
  const root=path.resolve(__dirname,'..');
  const [configPath]=process.argv.slice(2);
  if(!configPath)throw Error('The reviewer must provision this local route.');
  const config=JSON.parse(await fs.readFile(configPath,'utf8'));
  const {chromium}=require('playwright');
  await listenHub(()=>openEvaluation({root,data:config.data,chromium,executablePath:config.chrome,config}));
}
if(require.main===module)main().catch(()=>{console.error('Could not start the reviewed local launch service.');process.exitCode=1;});
module.exports={listenHub,port};
