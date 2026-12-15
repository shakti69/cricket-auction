let state, role, id=new URLSearchParams(location.search).get('t')||'demo', listeners=new Set();
const urlPin=new URLSearchParams(location.search).get('pin');
if(urlPin){localStorage.setItem('primedev_remote_pin',urlPin);}
const screen=location.pathname==='/presentation'||new URLSearchParams(location.search).get('view')==='presentation';
async function request(path,body,extra=''){
 const pin=localStorage.getItem('primedev_remote_pin')||'';
 const headers=body===undefined?{'x-remote-pin':pin}:{'content-type':'application/json','x-remote-pin':pin};
 const r=await fetch('/api/'+path+'?t='+encodeURIComponent(id)+(screen?'&screen=1':'')+extra,body===undefined?{headers}:{method:'POST',headers,body:JSON.stringify(body)});
 if(r.status===304)return null;
 const v=await r.json();
 if(!r.ok)throw Object.assign(Error(v.error||'Request failed'),{status:r.status});
 return v;
}
function update(v){if(v&&(!state||v.state.version>=state.version)){state=v.state;role=v.role;listeners.forEach(fn=>fn(state))}return state}
const load=async()=>update(await request('state'));
const act=async command=>update(await request('state',{version:state.version,command}));
window.api={load,act,lanInfo:()=>request('lan'),setPin(p){localStorage.setItem('primedev_remote_pin',p.trim())},get id(){return id},get role(){return role},subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},listTournaments:()=>request('rooms'),async createTournament(config){const key=await request('rooms',config);return window.api.switchTournament(key)},switchTournament(key){const url=new URL(location.href);url.searchParams.set('t',key);location.assign(url)},resetDemo:()=>act({type:'resetDemo'}),restore:s=>act({type:'restore',state:s}),members:()=>request('members'),grant:(email,role)=>request('members',{email,role}),async upload(file){const r=await fetch('/api/asset',{method:'POST',headers:{'x-remote-pin':localStorage.getItem('primedev_remote_pin')||''},body:file});const v=await r.json();if(!r.ok)throw Error(v.error);return v}};
let ws,lastTry=0,lastAnswer=0;
function pulse(){
 if(location.protocol!=='https:')return false;
 if(ws?.readyState===1){ws.send(String(state.version));return Date.now()-lastAnswer<5000}
 if(Date.now()-lastTry>15000){lastTry=Date.now();ws=new WebSocket('wss://'+location.host+'/ws?t='+encodeURIComponent(id)+(screen?'&screen=1':''));ws.onmessage=e=>{lastAnswer=Date.now();if(e.data!=='304')update(JSON.parse(e.data));document.documentElement.dataset.connection='online'};ws.onerror=()=>ws.close()}
 return false;
}
let polling=false;setInterval(async()=>{if(!state||polling||pulse())return;polling=true;try{update(await request('state',undefined,'&since='+state.version));document.documentElement.dataset.connection='online'}catch{document.documentElement.dataset.connection='offline'}finally{polling=false}},900);
