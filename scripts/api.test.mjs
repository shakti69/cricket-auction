import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handle} from '../server.mjs';
test('auction isolation, stale commands, permissions, ledger and projector results',async()=>{
 const db=new DatabaseSync(':memory:');for(const name of ['0000_auction','0001_reporting'])db.exec(readFileSync(new URL('../drizzle/'+name+'.sql',import.meta.url),'utf8'));
 const env={DB:{prepare(q){const stmt=db.prepare(q);return {bind(...a){return {run:()=>({meta:stmt.run(...a)}),first:()=>stmt.get(...a),all:()=>({results:stmt.all(...a)})}}}},batch(stmts){db.exec('begin');try{const results=stmts.map(s=>s.run());db.exec('commit');return results}catch(e){db.exec('rollback');throw e}}}};
 const call=(url,body,uid='owner')=>handle(new Request('https://example.test/api/'+url,{method:body?'POST':'GET',headers:{'oai-authenticated-user-id':uid},body:body&&JSON.stringify(body)}),env);
 const initial=await (await call('state')).json();assert.equal(initial.state.players.length,120);
 const cmd={command:{type:'sold'},version:initial.state.version};
 const both=await Promise.all([call('state',cmd),call('state',cmd)]);assert.deepEqual(both.map(r=>r.status).sort(),[200,409]);
 const viewer=await (await call('state?screen=1',undefined,'audience')).json();assert.equal(viewer.state.live.phase,'sold');assert.equal(viewer.role,'viewer');assert.equal(viewer.state.history.length,0);
 assert.equal((await call('state',{command:{type:'next'},version:viewer.state.version},'audience')).status,403);
 const newId=await(await call('rooms',{name:'Venue auction',duplicate:true})).json();const fresh=await(await call('state?t='+newId)).json();assert.equal(fresh.state.players.length,120);assert.equal(fresh.state.players.filter(p=>p.status==='sold').length,0);assert.equal(db.prepare('SELECT count(*) AS n FROM ledger').get().n,1);
 assert.equal((await call('state',undefined,'')).status,401);db.close();
});