import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {networkInterfaces} from 'node:os';
import {randomInt} from 'node:crypto';
import {handle} from '../server.mjs';
process.chdir(new URL('..',import.meta.url).pathname.replace(/^\/([A-Z]:)/i,'$1'));
await mkdir('.local/media',{recursive:true});const db=new DatabaseSync('.local/auction.db');for(const name of ['0000_auction','0001_reporting'])db.exec(await readFile('drizzle/'+name+'.sql','utf8'));
const pinFile='.local/remote-pin.txt';
let REMOTE_PIN=process.env.REMOTE_PIN||'';
if(!REMOTE_PIN){try{REMOTE_PIN=(await readFile(pinFile,'utf8')).trim()}catch{}}
if(!/^\d{6}$/.test(REMOTE_PIN)){REMOTE_PIN=String(randomInt(100000,999999));await writeFile(pinFile,REMOTE_PIN,'utf8')}
function getLanIps(){
 const scored=[];
 for(const [name,list] of Object.entries(networkInterfaces())){
  for(const iface of list||[]){
   if(iface.family!=='IPv4'||iface.internal)continue;
   const ip=iface.address;
   if(ip.startsWith('169.254.'))continue;
   let score=0;
   if(/wi-?fi|wlan|wireless/i.test(name))score+=100;
   else if(/ethernet/i.test(name)&&!/vethernet|virtual|vmware|vbox/i.test(name)&&!ip.startsWith('192.168.56.'))score+=60;
   if(/vethernet|wsl|tailscale|virtual|vmware|vbox|hyper-v/i.test(name)||ip.startsWith('192.168.56.'))score-=100;
   if(ip.startsWith('192.168.'))score+=20;
   else if(ip.startsWith('10.'))score+=15;
   scored.push({ip,score});
  }
 }
 scored.sort((a,b)=>b.score-a.score);
 return scored.map(x=>x.ip);
}
const isLoopback=addr=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(addr||'');
const DB={prepare(sql){const s=db.prepare(sql);return {bind(...args){return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})}}}},batch(stmts){db.exec('BEGIN IMMEDIATE');try{const values=stmts.map(s=>s.run());db.exec('COMMIT');return values}catch(e){db.exec('ROLLBACK');throw e}}};
const BUCKET={async put(id,data,o){await writeFile('.local/media/'+id,Buffer.from(data));await writeFile('.local/media/'+id+'.type',o.httpMetadata.contentType)},async get(id){if(!/^[\da-f-]{36}$/.test(id))return null;try{return {body:await readFile('.local/media/'+id),httpMetadata:{contentType:await readFile('.local/media/'+id+'.type','utf8')}}}catch{return null}}};
const types={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',png:'image/png',ttf:'font/ttf'};
const PORT=Number(process.env.PORT||4178);
const HOST=process.env.HOST||'0.0.0.0';
createServer(async(req,res)=>{try{const url=new URL(req.url,'http://'+req.headers.host);
if(url.pathname==='/api/lan'){
 const pin=req.headers['x-remote-pin']||url.searchParams.get('pin')||'';
 if(!isLoopback(req.socket.remoteAddress)&&pin!==REMOTE_PIN){res.writeHead(401,{'content-type':'application/json'});res.end(JSON.stringify({error:'Invalid or missing pairing PIN.'}));return}
 const ips=getLanIps();
 const t=url.searchParams.get('t')||'demo';
 const primary=ips[0]||'127.0.0.1';
 res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});
 res.end(JSON.stringify({ips,port:PORT,pin:REMOTE_PIN,url:`http://${primary}:${PORT}/remote?t=${encodeURIComponent(t)}&pin=${REMOTE_PIN}`}));
 return;
}
if(url.pathname.startsWith('/api/')){
 const pin=req.headers['x-remote-pin']||url.searchParams.get('pin')||'';
 const authorized=isLoopback(req.socket.remoteAddress)||pin===REMOTE_PIN;
 if(!authorized){res.writeHead(401,{'content-type':'application/json'});res.end(JSON.stringify({error:'Enter the 6-digit Remote Pairing PIN shown on the auction computer.'}));return}
 const body=[];for await(const chunk of req)body.push(chunk);
 const request=new Request(url,{method:req.method,headers:{...req.headers,'oai-authenticated-user-id':'local-owner'},body:body.length?Buffer.concat(body):undefined});
 const r=await handle(request,{DB,BUCKET});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return
}
const path=['/','/presentation','/remote'].includes(url.pathname)?'index.html':url.pathname.slice(1);if(!/^[\w.-]+$/.test(path))throw Error();const data=await readFile(path==='engine.mjs'?path:'ui/'+path);res.setHeader('content-type',types[path.split('.').pop()]||'application/octet-stream');res.end(data)}catch{res.writeHead(404);res.end('Unavailable')}}).listen(PORT,HOST,()=>{
 const ips=getLanIps();
 console.log(`PrimeDev at http://127.0.0.1:${PORT}`);
 if(ips.length)console.log(`Phone Remote at http://${ips[0]}:${PORT}/remote?pin=${REMOTE_PIN}`);
});
