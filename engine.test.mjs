import test from 'node:test'
import assert from 'node:assert/strict'
import {createTournament, seedDemo, applyCommand, validateState, remaining, squad, nextBid, maxBid} from './engine.mjs'

function fixture() {
  let s=createTournament({name:'Club Cup',id:'test',defaultBudget:1000,maxSquad:2,increments:[{from:100,step:50},{from:0,step:10}]})
  for(const cmd of [
    {type:'saveTeam',team:{id:'red',name:'Red'}},{type:'saveTeam',team:{id:'blue',name:'Blue'}},
    {type:'importPlayers',players:[{id:'a',name:'A',basePrice:90},{id:'b',name:'B',basePrice:80},{id:'c',name:'C',basePrice:60}]},
    {type:'next'},{type:'start'}
  ]) s=applyCommand(s,cmd)
  return s
}
const run=(s,...commands)=>commands.reduce((v,cmd)=>applyCommand(v,typeof cmd==='string'?{type:cmd}:cmd),s)
const bid=(teamId,amount)=>({type:'bid',teamId,amount})

test('sample tournament is populated, isolated, and round-trips through a backup',()=>{
  const s=seedDemo()
  assert.equal(s.players.length,120);assert.equal(s.teams.length,8);assert.equal(new Set(s.players.map(p=>p.name)).size,120)
  assert.equal(nextBid(s),26000000)
  assert.ok(validateState(JSON.parse(JSON.stringify(s))))
  assert.equal(createTournament({}).players.length,0)
})
test('bid ranges are inclusive at each lower threshold, extended bids are allowed, and contention is rejected',()=>{
  let s=fixture()
  const version=s.version
  assert.equal(nextBid(s),90)
  s=run(s,bid('red'));assert.equal(nextBid(s),100)
  assert.throws(()=>run(s,bid('red')),/already leads/)
  assert.throws(()=>run(s,{...bid('blue'),version}),/changed/)
  s=run(s,bid('blue'));assert.equal(nextBid(s),150)
  assert.throws(()=>run(s,bid('red',149)),/Invalid bid/)
  assert.throws(()=>run(s,bid('red',1001)),/purse/)
  s=run(s,bid('red',730),'once','twice','pause')
  assert.throws(()=>run(s,bid('blue')),/resume/)
  s=run(s,'resume','undo');assert.equal(s.live.bids.at(-1).amount,100)
  assert.ok(validateState(s))
})
test('confirmed sale is atomic and reversible with an audit entry',()=>{
  const before=run(fixture(),bid('red',825))
  const sold=run(before,'sold')
  assert.equal(remaining(before,'red'),1000);assert.equal(remaining(sold,'red'),175)
  assert.equal(squad(sold,'red')[0].price,825)
  assert.throws(()=>run(sold,'sold'))
  assert.throws(()=>run(sold,{type:'reverse',playerId:'a',reason:''}))
  const corrected=run(sold,{type:'reverse',playerId:'a',reason:'Incorrect franchise'})
  assert.equal(remaining(corrected,'red'),1000);assert.equal(squad(corrected,'red').length,0)
  assert.equal(corrected.history.filter(e=>e.type==='sold').length,1)
  assert.ok(validateState(sold));assert.ok(validateState(corrected))
})
test('reserve budget and team capacity are enforced for all bids',()=>{
  let s=run(fixture(),{type:'settings',settings:{minSquad:2,reservePerSlot:300}},{type:'saveTeam',team:{id:'red',maxSquad:1}})
  assert.equal(maxBid(s,'red'),700)
  assert.throws(()=>run(s,bid('red',701)),/purse/)
  s=run(s,bid('red',700),'sold','next')
  assert.equal(s.live.phase,'revealed')
  s=run(s,'start')
  assert.throws(()=>run(s,bid('red')),/filled/)
  assert.ok(validateState(s))
})
test('unsold players can be reintroduced and live bids cannot be discarded on advance',()=>{
  let s=run(fixture(),bid('red'))
  assert.throws(()=>run(s,'unsold'));assert.throws(()=>run(s,'next'))
  s=run(s,'resetBids','unsold');assert.equal(s.players[0].status,'unsold')
  s=run(s,{type:'requeue',playerId:'a'},{type:'reveal',playerId:'a'})
  assert.equal(s.players[0].status,'pending');assert.equal(s.live.phase,'revealed')
  assert.ok(validateState(s))
})
test('bulk import rejects invalid rows atomically and accepts one thousand players',()=>{
  const s=createTournament()
  const players=Array.from({length:1000},(_,i)=>({id:'row-'+i,name:'Player '+i,registrationNumber:'reg-'+i}))
  assert.equal(run(s,{type:'importPlayers',players}).players.length,1000)
  for(const row of [{...players[0]},{id:'dup',name:'Unique',registrationNumber:'reg-8'},{id:'invalid',name:'',basePrice:10}])
    assert.throws(()=>run(s,{type:'importPlayers',players:[...players,row]}))
  assert.equal(s.players.length,0)
})
test('ordering, images and referential restrictions',()=>{
  let s=run(fixture(),{type:'saveSet',set:{id:'elite',name:'Elite'}},{type:'savePlayer',player:{id:'c',setId:'elite',photo:'/api/media/example'}})
  const setIds=s.sets.map(set=>set.id).reverse()
  s=run(s,{type:'reorderSets',setIds});assert.equal(s.sets[0].id,'elite')
  assert.throws(()=>run(s,{type:'deleteSet',setId:'elite'}))
  assert.throws(()=>run(s,{type:'savePlayer',player:{id:'c',photo:'javascript:alert(1)'}}))
  assert.ok(validateState(s))
})
test('backup integrity rejects contradictory financial records and malformed display data',()=>{
  const sold=run(fixture(),bid('red',750),'sold')
  for(const corrupt of [
    s=>s.players[0].price++,s=>s.live.bids.at(-1).teamId='blue',s=>s.history.pop(),s=>s.teams[0].budget=1,
    s=>s.teams[0].color='red;position:absolute',s=>s.players[1].setId='absent',s=>s.players[1].status='purchased',
    s=>s.players[0].photo='javascript:alert(1)',s=>s.tournament.increments=[{from:20,step:10}]
  ]){const s=structuredClone(sold);corrupt(s);assert.throws(()=>validateState(s))}
})
