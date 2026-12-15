import * as engine from './engine.mjs';
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const response=(v,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store'}});
export async function handle(req,env){
try{
 const url=new URL(req.url), route=url.pathname.slice(5), id=url.searchParams.get('t')||'demo', db=env.DB;
 const uid=req.headers.get('oai-authenticated-user-id'),email=req.headers.get('oai-authenticated-user-email')||'';
 if(!uid)fail('Sign in to access this auction.',401);
 if(req.method==='POST' && req.headers.get('origin') && req.headers.get('origin')!==url.origin)fail('Origin rejected',403);
 const query=(q,...args)=>db.prepare(q).bind(...args);
 let organizer=await query('SELECT uid FROM organizer WHERE singleton=1').first();if(!organizer){await query('INSERT OR IGNORE INTO organizer(singleton,uid) VALUES(1,?)',uid).run();organizer=await query('SELECT uid FROM organizer WHERE singleton=1').first()}
 const owner=organizer.uid===uid;
 const role=owner?'admin':(await query('SELECT role FROM members WHERE email=?',email).first())?.role||'viewer';
 const admin=()=>{if(role!=='admin')fail('Administrator access required',403)};
  const projections=(key,rev)=>[
 query("DELETE FROM player_records WHERE room=? AND EXISTS(SELECT 1 FROM rooms WHERE id=? AND revision=?)",key,key,rev),
 query("DELETE FROM franchise_records WHERE room=? AND EXISTS(SELECT 1 FROM rooms WHERE id=? AND revision=?)",key,key,rev),
 query("INSERT INTO franchise_records SELECT rooms.id,p.value->>'$.id',p.value->>'$.name',p.value->>'$.budget',p.value->>'$.maxSquad' FROM rooms,json_each(rooms.state,'$.teams') p WHERE rooms.id=? AND revision=?",key,rev),
 query("INSERT INTO player_records SELECT rooms.id,p.value->>'$.id',p.value->>'$.name',p.value->>'$.role',p.value->>'$.setId',p.value->>'$.status',p.value->>'$.teamId',p.value->>'$.price' FROM rooms,json_each(rooms.state,'$.players') p WHERE rooms.id=? AND revision=?",key,rev)];
 const add=async(key,state)=>db.batch([query('INSERT OR IGNORE INTO rooms VALUES(?,?,?,?)',key,state.tournament.name,state.version,JSON.stringify(state)),...projections(key,state.version)]);
 if(route==='asset' && req.method==='POST'){if(!['admin','operator'].includes(role))fail('Access denied',403);const buf=await req.arrayBuffer();const bytes=new Uint8Array(buf);const isPng=bytes[0]===137&&bytes[1]===80;const isJpg=bytes[0]===255&&bytes[1]===216;const isWebp=bytes[0]===82&&bytes[1]===73&&bytes[2]===70&&bytes[3]===70&&bytes[8]===87&&bytes[9]===69&&bytes[10]===66&&bytes[11]===80;const type=isPng?'image/png':isJpg?'image/jpeg':isWebp?'image/webp':null;if(!type||buf.byteLength>12000000)fail('Choose a PNG, JPEG, or WebP under 12 MB');const key=crypto.randomUUID();await env.BUCKET.put(key,buf,{httpMetadata:{contentType:type}});return response('/api/media/'+key)}
 if(route.startsWith('media/')){const item=await env.BUCKET.get(route.slice(6));if(!item)fail('Missing image',404);return new Response(item.body,{headers:{'content-type':item.httpMetadata.contentType,'x-content-type-options':'nosniff'}})}
 if(route==='members'){admin();if(req.method==='GET')return response((await query('SELECT * FROM members').all()).results);const a=await req.json();if(!['admin','auctioneer','operator','viewer'].includes(a.role)||!/^\S+@\S+\.\S+$/.test(a.email))fail('Invalid member');await query('INSERT OR REPLACE INTO members VALUES(?,?)',a.email.trim(),a.role).run();return response(true)}
 if(route==='state' && req.method==='GET' && url.searchParams.has('since')){const rev=await query('SELECT revision FROM rooms WHERE id=?',id).first();if(rev?.revision===Number(url.searchParams.get('since')))return new Response(null,{status:304})} let room=await query('SELECT * FROM rooms WHERE id=?',id).first();
 if(!room&&id==='demo'){await add('demo',engine.seedDemo());room=await query('SELECT * FROM rooms WHERE id=?',id).first()}
 if(!room)fail('Tournament not found',404);
 let state=JSON.parse(room.state);
 if(route==='rooms' && req.method==='GET')return response((await query('SELECT id,name FROM rooms ORDER BY name').all()).results);
 if(route==='rooms'){admin();const a=await req.json();const fresh=engine.createTournament({name:a.name});if(a.duplicate){fresh.teams=state.teams;fresh.sets=state.sets;fresh.players=state.players.map(p=>({...p,status:'pending',price:0,teamId:null}));fresh.tournament={...state.tournament,id:fresh.tournament.id,demo:false,name:fresh.tournament.name}}const key=crypto.randomUUID();await add(key,fresh);return response(key)}
 const projection=()=>({...state,players:state.players.map(({description,registrationNumber,availability,...p})=>p),history:[]});
 if(route==='state' && req.method==='GET'){if(Number(url.searchParams.get('since')??-1)===room.revision)return new Response(null,{status:304});return response({role,state:role==='viewer'||url.searchParams.has('screen')?projection():state})}
 if(route!=='state'||req.method!=='POST')fail('Unknown endpoint',404);
 if(role==='viewer')fail('Read-only presentation access',403);
 const {version,command}=await req.json();if(version!==room.revision)fail('Auction changed. Review the latest state and try again.',409);
 const allowed={auctioneer:['bid','sold','unsold','next','prev','reveal','start','pause','resume','once','twice','undo','resetBids','skip','scene'],operator:['savePlayer','importPlayers','saveSet','reorderSets']};
 if(role!=='admin'&&!allowed[role]?.includes(command.type))fail('Access denied',403);
 if(command.type==='resetDemo'){admin();if(id!=='demo')fail('Only the demo can be reset');state=engine.seedDemo()}
 else if(command.type==='restore'){admin();state=engine.normalizeBackup(command.state)}
 else state=engine.applyCommand(state,command);
 state.version=version+1;
 const result=await db.batch([query('UPDATE rooms SET revision=?,name=?,state=? WHERE id=? AND revision=?',state.version,state.tournament.name,JSON.stringify(state),id,version),query('INSERT INTO ledger(room,revision,actor,command) SELECT ?,?,?,? WHERE changes()=1',id,state.version,uid,JSON.stringify(command.type==='restore'?{type:'restore'}:command)),...projections(id,state.version)]);
 if(!result[0].meta.changes)fail('Another operator updated the auction. Refresh and retry.',409);return response({state,role});
}catch(e){return response({error:e.message},e.status||400)}}
