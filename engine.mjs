const setNames = ['Marquee players', 'Batsmen', 'Bowlers', 'All-rounders', 'Wicketkeepers', 'Emerging players', 'Uncapped players', 'Unsold players', 'Accelerated auction']
const roles = ['Batsman', 'Bowler', 'All-rounder', 'Wicketkeeper']
const defaults = {
  name: 'Hostel Premier League', season: '2026', venue: 'Mahima and Kapilash Chatrabash, Dhenkanal', defaultBudget: 1200000000, minSquad: 0,
  maxSquad: 25, reservePerSlot: 3000000, increments: [{from:0,step:500000},{from:10000000,step:1000000},{from:20000000,step:2000000},{from:50000000,step:2500000}],
  theme: 'Royal Blue and Gold', currency: 'INR', timerSeconds: 0,
  sponsor: 'PrimeNet — WiFi Broadband', sponsorLogo: '/primenet-sponsor.png',
  adMode: 'corner', adLogo: 'both'
}
const bidding = ['live','once','twice']
const scenes = ['welcome','rules','teams','set','reveal','live','once','twice','sold','unsold','purses','squads','break','completed','paused','ad']
const error = msg => {throw new Error(msg)}
function string(value, label, limit=160) {
  if (typeof value !== 'string' || value.trim().length > limit) error('Invalid '+label)
  return value.trim()
}
function required(value,label) { return string(value,label) || error('Enter '+label) }
function integer(value,label,min=0,max=1000000000000) {
  if(value === '' || !Number.isSafeInteger(Number(value)) || Number(value)<min || Number(value)>max) error('Invalid '+label)
  return Number(value)
}
function id(value,prefix) {
  if(value == null || value === '') return prefix+'-'+crypto.randomUUID()
  if(typeof value !== 'string' || !/^[\w.-]{1,80}$/.test(value)) error('Invalid identifier')
  return value
}
function lookup(rows,id,label) {return rows.find(item=>item.id===id) || error(label+' was not found')}
function media(value) {
  if (!value) return ''
  if (typeof value !== 'string' || value.length>2500000 || !/^(https?:\/\/[^\s]+|data:image\/(png|jpeg|webp|gif);base64,[\w+/=]+|\/[\w/.-]+)$/i.test(value) || value.startsWith('//')) error('Enter a valid image URL or upload an image')
  return value
}
function color(value) {
  if (!/^#[0-9a-f]{6}$/i.test(value)) error('Choose a six-digit hex color')
  return value
}
function strings(source,keys,limit=240) {
  const result={}
  for(const key of keys) if(source[key]!==undefined) result[key]=string(source[key],key,limit)
  return result
}
function configure(old,values) {
  const t={...old,...strings(values,['name','season','venue','shortName','organizer','date','theme','currency','font','sponsor','auctionDate','adMode','adLogo','adTrigger','adDuration','activeRoleIntro'])}
  Object.assign(t,strings(values,['description','rules'],5000))
  required(t.name,'a tournament name')
  for(const key of ['defaultBudget','reservePerSlot','minSquad','maxSquad','timerSeconds']) if(values[key]!==undefined) t[key]=integer(values[key],key)
  if(!t.maxSquad || t.maxSquad<t.minSquad) error('Maximum squad size must cover the minimum squad size')
  for(const key of ['logo','organizerLogo','sponsorLogo','backgroundImage']) if(key in values) t[key]=media(values[key])
  for(const key of ['primaryColor','secondaryColor','accentColor']) if(key in values) t[key]=color(values[key])
  for(const key of ['showStats','showLogo','showTicker','sound','animations']) if(key in values) t[key]=Boolean(values[key])
  for(const key of ['roleMinimums','categoryLimits']) if(key in values){
    record(values[key],key)
    t[key]=Object.fromEntries(Object.entries(values[key]).map(([name,quantity])=>{
      if(!/^[\p{L}\d][\p{L}\d -]{0,60}$/u.test(name)) error('Invalid role or category name')
      return [name,integer(quantity,'squad rule',0,10000)]
    }))
  }
  if(Object.values(t.roleMinimums||{}).reduce((a,b)=>a+b,0)>t.maxSquad) error('Role requirements exceed squad size')
  if(values.increments!==undefined) {
    if(!Array.isArray(values.increments)||!values.increments.length) error('Enter at least one bidding range')
    t.increments=values.increments.map(row=>({from:integer(row.from,'range start'),step:integer(row.step,'increment',1)})).sort((a,b)=>a.from-b.from)
    if(t.increments[0].from!==0 || t.increments.some((r,i)=>i>0 && r.from===t.increments[i-1].from)) error('Ranges must start at zero and have distinct thresholds')
  }
  return t
}
const idle=()=>({playerId:null,phase:'idle',scene:'welcome',bids:[],deadline:null})
export function createTournament(config={}) {
  return {version:0,tournament:{...configure(structuredClone(defaults),config),id:id(config.id,'tour'),demo:false}, players:[],teams:[],
    sets:setNames.map((name,i)=>({id:'set-'+(i+1),name})),live:idle(),history:[]}
}
export const squad=(s,teamId)=>s.players.filter(p=>p.status==='sold' && p.teamId===teamId)
export const remaining=(s,teamId)=>lookup(s.teams,teamId,'Franchise').budget-squad(s,teamId).reduce((sum,p)=>sum+p.price,0)
function composition(s,t,players) {
  const by=(key,label)=>players.filter(p=>p[key]===label).length
  for(const [category,limit] of Object.entries(s.tournament.categoryLimits||{})){
    if(by('category',category)>limit) error('Franchise limit for '+category+' players reached')
  }
  const missing=Object.entries(s.tournament.roleMinimums||{}).reduce((n,[role,min])=>n+Math.max(0,min-by('role',role)),0)
  if(missing>t.maxSquad-players.length) error('Squad slots are reserved for required playing roles')
  return Math.max(missing,s.tournament.minSquad-players.length,0)
}
export function maxBid(s,teamId,playerId=s.live.playerId) {
  const t=lookup(s.teams,teamId,'Franchise'), roster=squad(s,teamId)
  if(roster.length>=t.maxSquad) return 0
  const p=lookup(s.players,playerId,'Player')
  const slots=composition(s,t,[...roster,p])
  return Math.max(0,remaining(s,teamId)-s.tournament.reservePerSlot*slots)
}
const current=s=>lookup(s.players,s.live.playerId,'Current player')
export function nextBid(s) {
  if (!s.live.playerId) return 0
  const last=s.live.bids.at(-1)
  if(!last) return current(s).basePrice
  const range=s.tournament.increments.filter(r=>r.from<=last.amount).at(-1)
  return last.amount+range.step
}
function eligibility(s,teamId,amount,playerId=s.live.playerId) {
  const t=lookup(s.teams,teamId,'Franchise')
  if(squad(s,teamId).length>=t.maxSquad) error('This franchise has filled its squad')
  if(amount>maxBid(s,teamId,playerId)) error('Bid exceeds the available purse or squad reserve')
}
export function canBid(s,teamId) {
  try{
    if(!bidding.includes(s.live.phase)) error('Bidding is closed')
    if(s.live.bids.at(-1)?.teamId===teamId) error('Current leading franchise')
    const amount=nextBid(s)
    eligibility(s,teamId,amount)
    return {eligible:true,reason:'',max:maxBid(s,teamId)}
  }catch(e){return {eligible:false,reason:e.message,max:0}}
}
function player(s,info,old) {
  if(!info || typeof info!=='object') error('Provide a player record')
  const p={...{role:'Batsman',setId:s.sets[0]?.id,basePrice:1000,stats:{},photo:'',hometown:'',battingStyle:'',bowlingStyle:'',status:'pending',teamId:null,price:0},...old,
    ...strings(info,['name','displayName','registrationNumber','role','category','hometown','battingStyle','bowlingStyle','jersey','previousTeam','experience','secondaryRole','availability']),
    ...strings(info,['description'],2000),id:id(old?.id||info.id,'player')}
  required(p.name,'a player name')
  if (info.registrationNumber && s.players.some(row=>row.id!==p.id && row.registrationNumber===p.registrationNumber)) error('Duplicate registration number')
  if ('photo' in info) p.photo=media(info.photo)
  if ('age' in info) p.age=integer(info.age,'age',0,120)
  if ('basePrice' in info) p.basePrice=integer(info.basePrice,'base price',1)
  if ('setId' in info) p.setId=info.setId
  lookup(s.sets,p.setId,'Auction set')
  if (info.stats!==undefined) {
    if(!info.stats || typeof info.stats!=='object' || Array.isArray(info.stats)) error('Invalid statistics')
    p.stats={}
    for(const [rawKey,v] of Object.entries(info.stats)){
      const key=String(rawKey).trim()
      if(!key||key.length>60||['constructor','prototype','__proto__'].includes(key)) continue
      if(v==null||v===''||v==='-'||v==='—') continue
      if(['best','best_bowling','highestScore','highest_score'].includes(key)) p.stats[key]=string(String(v),key,20)
      else if(Number.isFinite(Number(v)) && Number(v)>=0) p.stats[key]=Number(v)
      else p.stats[key]=string(String(v),key,40)
    }
  }
  if(old && (old.status==='sold' || (p.id===s.live.playerId && s.live.bids.length)) && p.basePrice!==old.basePrice) error('Price is locked by the auction result or current bids')
  return p
}
function team(s,info,old) {
  const t={budget:s.tournament.defaultBudget,maxSquad:s.tournament.maxSquad,color:'#1466ed',logo:'',...old,...strings(info,['name','shortName','owner','captain','manager']),id:id(old?.id||info.id,'team')}
  required(t.name,'a franchise name')
  t.shortName=t.shortName||t.name.slice(0,3).toUpperCase()
  if('logo' in info) t.logo=media(info.logo)
  if('color' in info) t.color=color(info.color)
  if('secondaryColor' in info) t.secondaryColor=color(info.secondaryColor)
  if('budget' in info) t.budget=integer(info.budget,'team budget',1)
  if('maxSquad' in info) t.maxSquad=integer(info.maxSquad,'maximum squad size',1,10000)
  return t
}
function phase(s,name,now) {
  s.live.phase=name
  s.live.scene=name
  s.live.deadline=bidding.includes(name) && s.tournament.timerSeconds ? now+s.tournament.timerSeconds*1000 : null
}
function reveal(s,p,now) {
  if(p.status!=='pending') error('Choose an eligible pending player')
  if(s.live.bids.length && !['sold','unsold'].includes(s.live.phase)) error('Finalize or reset the current bids first')
  s.live={...idle(),playerId:p.id}
  phase(s,'revealed',now)
  s.live.scene='reveal'
}
function upsert(rows,item){const index=rows.findIndex(r=>r.id===item.id);if(index<0) rows.push(item);else rows[index]=item}
function audit(s,c,now,details={}) {
  const p=s.players.find(p=>p.id===(details.playerId||s.live.playerId))
  s.history.push({id:crypto.randomUUID(),type:c.type,at:new Date(now).toISOString(),playerId:p?.id??null,
    message:details.message||c.type,...details})
}
export function applyCommand(state,c,now=Date.now()) {
  if(!c||typeof c.type!=='string') error('Invalid auction command')
  if(c.version!==undefined && c.version!==state.version) error('Auction state changed. Refresh and retry')
  const s=structuredClone(state),live=s.live,last=live.bids.at(-1)
  const active=()=>{if(!bidding.includes(live.phase)) error('Start or resume bidding first')}
  let details={}
  switch(c.type) {
    case 'next': case 'skip': {
      if(c.type==='skip' && (live.bids.length || !['revealed','live','paused'].includes(live.phase))) error('Only a player without bids can be skipped')
      const ordered=s.sets.flatMap(set=>s.players.filter(p=>p.setId===set.id)),idx=ordered.findIndex(p=>p.id===live.playerId)
      const match=p=>p.status==='pending' && p.id!==live.playerId && (!c.setId||p.setId===c.setId) && (!c.category||p.category===c.category) && (!c.role||p.role===c.role)
      const pick=[...ordered.slice(idx+1),...ordered.slice(0,idx+1)].find(match)
      if(!pick) error(c.setId||c.category||c.role?'No pending players in selected role/category':'No further eligible players')
      reveal(s,pick,now);break
    }
    case 'prev': {
      if([...bidding,'paused'].includes(live.phase)&&live.bids.length) error('Reset or complete current bids before moving to previous player')
      const ordered=s.sets.flatMap(set=>s.players.filter(p=>p.setId===set.id)),idx=ordered.findIndex(p=>p.id===live.playerId)
      const before=idx>0?ordered.slice(0,idx).reverse():[]
      const after=ordered.slice(idx+1).reverse()
      const match=p=>p.id!==live.playerId && (!c.setId||p.setId===c.setId) && (!c.category||p.category===c.category) && (!c.role||p.role===c.role)
      const pick=[...before,...after].find(match)
      if(!pick) error(c.setId||c.category||c.role?'No previous players in selected role/category':'No previous players')
      if(pick.status==='pending') reveal(s,pick,now)
      else s.live={...idle(),playerId:pick.id,phase:pick.status,scene:pick.status,bids:pick.status==='sold'&&pick.teamId?[{teamId:pick.teamId,amount:pick.price,at:new Date(now).toISOString()}]:[]}
      break
    }
    case 'reveal': reveal(s,lookup(s.players,c.playerId,'Player'),now);break
    case 'start': if(live.phase!=='revealed') error('Reveal a player first');phase(s,'live',now);break
    case 'pause': active();live.resumePhase=live.phase;phase(s,'paused',now);break
    case 'resume': if(live.phase!=='paused') error('Auction is not paused');phase(s,live.resumePhase||'live',now);break
    case 'bid': {
      active()
      if(last?.teamId===c.teamId) error('This franchise already leads the bidding')
      const min=nextBid(s),amount=integer(c.amount??min,'bid amount',min)
      eligibility(s,c.teamId,amount)
      details={teamId:c.teamId,amount,message:'Bid placed'}
      live.bids.push({teamId:c.teamId,amount,at:new Date(now).toISOString()})
      phase(s,'live',now);break
    }
    case 'once': case 'twice': active();if(!last) error('Place a bid first');phase(s,c.type,now);break
    case 'undo': case 'resetBids': {
      if(![...bidding,'paused'].includes(live.phase)||!last) error('No current bids to undo')
      details={teamId:last.teamId,amount:last.amount,message:c.type==='undo'?'Last bid withdrawn':'Bids cleared'}
      if(c.type==='undo') live.bids.pop();else live.bids=[]
      if(live.phase!=='paused') phase(s,'live',now)
      break
    }
    case 'sold': {
      active();if(!last) error('Place a bid before confirming a sale')
      const p=current(s);if(p.status!=='pending') error('Player is already finalized')
      eligibility(s,last.teamId,last.amount)
      Object.assign(p,{status:'sold',price:last.amount,teamId:last.teamId})
      details={teamId:last.teamId,amount:last.amount,message:p.name+' sold to '+lookup(s.teams,last.teamId,'Franchise').name}
      phase(s,'sold',now);break
    }
    case 'retain': {
      const p=lookup(s.players,c.playerId,'Player')
      if(p.status!=='pending'||live.playerId===p.id) error('Choose a pending player outside the active lot')
      if(!['retained','pre-auction'].includes(c.kind)) error('Choose a retention or pre-auction purchase')
      const amount=integer(c.amount,'acquisition amount')
      eligibility(s,c.teamId,amount,p.id)
      Object.assign(p,{status:'sold',price:amount,teamId:c.teamId,acquisition:c.kind})
      if(last?.teamId===c.teamId && !['sold','unsold'].includes(live.phase)) eligibility(s,c.teamId,last.amount)
      details={playerId:p.id,teamId:c.teamId,amount,message:p.name+' signed ('+c.kind+')'}
      break
    }
    case 'unsold': {
      if(![...bidding,'revealed'].includes(live.phase)) error('Reveal a pending player first')
      if(last) error('Undo or reset existing bids before marking unsold')
      const p=current(s);p.status='unsold';phase(s,'unsold',now);details.message=p.name+' went unsold';break
    }
    case 'reverse': case 'requeue': {
      const p=lookup(s.players,c.playerId,'Player')
      if(c.type==='reverse' && p.status!=='sold') error('Only a sale can be reversed')
      if(c.type==='requeue' && p.status!=='unsold') error('Only an unsold player can be reintroduced')
      details={playerId:p.id,teamId:p.teamId,amount:p.price,message:c.type==='reverse'?required(c.reason,'a reversal reason'):'Returned to auction'}
      Object.assign(p,{status:'pending',price:0,teamId:null})
      delete p.acquisition
      if(live.playerId===p.id) s.live=idle()
      break
    }
    case 'savePlayer': {
      const p=player(s,c.player,s.players.find(p=>p.id===c.player?.id));upsert(s.players,p)
      if(p.teamId) composition(s,lookup(s.teams,p.teamId,'Franchise'),squad(s,p.teamId))
      if(last && !['sold','unsold'].includes(live.phase)) eligibility(s,last.teamId,last.amount)
      details={playerId:p.id,message:'Player saved: '+p.name};break
    }
    case 'setPlayerStatus': {
      const p=lookup(s.players,c.playerId,'Player')
      const nextStatus=c.status
      if(!['pending','sold','unsold'].includes(nextStatus)) error('Choose pending, sold, or unsold')
      if(nextStatus==='sold'){
        const teamId=c.teamId || error('Choose a winning franchise')
        const amount=integer(c.price ?? p.price ?? p.basePrice,'sale price',1)
        const prev={status:p.status,price:p.price,teamId:p.teamId}
        Object.assign(p,{status:'pending',price:0,teamId:null})
        try{ eligibility(s,teamId,amount,p.id) }catch(e){ Object.assign(p,prev); throw e }
        Object.assign(p,{status:'sold',price:amount,teamId})
        delete p.acquisition
        if(live.playerId===p.id) s.live=idle()
        details={playerId:p.id,teamId,amount,message:p.name+' marked sold to '+lookup(s.teams,teamId,'Franchise').name}
      }else{
        Object.assign(p,{status:nextStatus,price:0,teamId:null})
        delete p.acquisition
        if(live.playerId===p.id) s.live=idle()
        details={playerId:p.id,message:p.name+' status set to '+nextStatus}
      }
      break
    }
    case 'importPlayers': {
      if(!Array.isArray(c.players)||!c.players.length||c.players.length>5000) error('Import 1–5,000 players at a time')
      const ids=new Set(s.players.map(p=>p.id))
      for(const row of c.players) {const p=player(s,row);if(ids.has(p.id)) error('Duplicate player ID: '+p.id);ids.add(p.id);s.players.push(p)}
      details.message='Imported '+c.players.length+' players';break
    }
    case 'saveTeam': {
      const t=team(s,c.team,s.teams.find(t=>t.id===c.team?.id));upsert(s.teams,t)
      if(remaining(s,t.id)<0||squad(s,t.id).length>t.maxSquad) error('Limits must accommodate confirmed sales')
      composition(s,t,squad(s,t.id))
      if(last?.teamId===t.id && !['sold','unsold'].includes(live.phase)) eligibility(s,t.id,last.amount)
      details={teamId:t.id,message:'Franchise saved: '+t.name};break
    }
    case 'saveSet': {
      const set={id:id(c.set.id,'set'),name:required(c.set.name,'a set name')};upsert(s.sets,set);details.message='Set saved: '+set.name;break
    }
    case 'reorderSets': {
      if(!Array.isArray(c.setIds)||c.setIds.length!==s.sets.length || new Set(c.setIds).size!==s.sets.length) error('Specify every set exactly once')
      s.sets=c.setIds.map(v=>lookup(s.sets,v,'Set'));break
    }
    case 'reorderPlayers': case 'shuffleSet': {
      lookup(s.sets,c.setId,'Auction set')
      const positions=s.players.map((p,i)=>p.setId===c.setId?i:-1).filter(i=>i>=0)
      let group=positions.map(i=>s.players[i])
      if(c.type==='shuffleSet'){
        for(let i=group.length-1;i>0;i--) {
          const j=Math.floor(Math.random()*(i+1))
          ;[group[i],group[j]]=[group[j],group[i]]
        }
      }else{
        if(!Array.isArray(c.playerIds)||c.playerIds.length!==group.length||new Set(c.playerIds).size!==group.length) error('Specify each set member exactly once')
        group=c.playerIds.map(v=>lookup(group,v,'Set member'))
      }
      positions.forEach((pos,i)=>s.players[pos]=group[i])
      details.message='Updated running order for '+lookup(s.sets,c.setId,'Set').name
      break
    }
    case 'assignRoles': {
      const byRole={'batsman':'batsmen','batter':'batsmen','bowler':'bowlers','all-rounder':'all-rounders','wicketkeeper':'wicketkeepers','wicketkeeper-batsman':'wicketkeepers'}
      let n=0
      for(const p of s.players){
        const set=s.sets.find(x=>x.name.toLowerCase()===byRole[p.role.toLowerCase()])
        if(set && p.status==='pending' && p.id!==live.playerId && p.setId!==set.id){p.setId=set.id;n++}
      }
      details.message='Assigned '+n+' players by role';break
    }
    case 'bulkPlayers': {
      const fields=['setId','category','role','basePrice']
      record(c.changes,'changes')
      if(!Array.isArray(c.playerIds)||!c.playerIds.length||c.playerIds.length>5000||!Object.keys(c.changes).length||Object.keys(c.changes).some(k=>!fields.includes(k))) error('Choose players and valid fields to update')
      const selected=new Set(c.playerIds)
      const matched=s.players.filter(p=>selected.has(p.id))
      if(matched.length!==selected.size) error('Player was not found')
      for(const p of matched){
        if(p.status!=='pending'||p.id===live.playerId) error('Bulk updates require pending players outside the active lot')
        Object.assign(p,player(s,c.changes,p))
      }
      details.message='Updated '+matched.length+' player records';break
    }
    case 'deletePlayer': case 'deleteTeam': case 'deleteSet': {
      const [rows,target]=c.type==='deletePlayer'?[s.players,c.playerId]:c.type==='deleteTeam'?[s.teams,c.teamId]:[s.sets,c.setId]
      const item=lookup(rows,target,'Record')
      if(c.type==='deletePlayer' && (item.status!=='pending'||target===live.playerId||s.history.some(h=>h.playerId===target && ['bid','sold','unsold'].includes(h.type)))) error('Player is referenced by the auction')
      if(c.type==='deleteTeam' && (squad(s,target).length||s.history.some(h=>h.teamId===target && h.type==='bid'))) error('Franchise is referenced by auction bids')
      if(c.type==='deleteSet' && (s.sets.length===1||s.players.some(p=>p.setId===target))) error('Keep at least one set and move players before deleting a set')
      rows.splice(rows.indexOf(item),1);details.message='Deleted '+item.name;break
    }
    case 'settings': {
      s.tournament=configure(s.tournament,c.settings)
      for(const t of s.teams) composition(s,t,squad(s,t.id))
      if(last && !['sold','unsold'].includes(live.phase)) eligibility(s,last.teamId,last.amount)
      break
    }
    case 'scene': {
      if(!scenes.includes(c.scene)) error('Unknown presentation scene')
      live.scene=c.scene;break
    }
    default: error('Unknown auction command')
  }
  s.version++
  audit(s,c,now,details)
  return s
}

export function seedDemo() {
  let s=createTournament({id:'demo',name:'Hostel Premier League',season:'2026',venue:'Mahima and Kapilash Chatrabash, Dhenkanal',shortName:'HPL',minSquad:18,maxSquad:25,sponsor:'PrimeNet — WiFi Broadband',sponsorLogo:'/primenet-sponsor.png'})
  s.tournament.demo=true
  const first=['Aditya','Rohan','Arjun','Ishan','Karan','Vikram','Dev','Harsh','Aman','Nikhil','Varun','Manav']
  const last=['Kumar','Rao','Shah','Iyer','Bose','Sethi','Nair','Gill','Patil','Sinha']
  const cities=['Mumbai','Bengaluru','Jaipur','Kolkata','Delhi','Chennai','Pune','Hyderabad']
  const names=[['Royal Tigers','RT','#ed722f'],['Coastal Kings','CK','#1174a1'],['Royal Warriors','RW','#8055c4'],['Thunder Strikers','TS','#1968cf'],['Valley Falcons','VF','#269177'],['Metro Titans','MT','#b44f68'],['Desert Royals','DR','#d49b21'],['Capital Eagles','CE','#344784']]
  s.teams=names.map(([name,shortName,color],i)=>team(s,{id:'t'+(i+1),name,shortName,color,budget:1200000000}))
  const iplBases=[20000000,15000000,12500000,10000000,7500000,5000000,4000000,3000000]
  s.players=Array.from({length:120},(_,i)=>{
    const role=roles[i%roles.length],set=i<8?1:i<88?2+i%4:i<104?6:7
    const bp=set===1?20000000:set===7?3000000:iplBases[1+(i%6)]
    return player(s,{id:'P'+String(i+1).padStart(3,'0'),name:first[i%12]+' '+last[Math.floor(i/12)],role,basePrice:bp,
      setId:'set-'+set,registrationNumber:'PCL-'+String(i+1).padStart(3,'0'),category:set===1?'Marquee':set===6?'Emerging':set===7?'Uncapped':'Senior',
      hometown:cities[i%8],jersey:String(i%99+1),age:20+i%15,battingStyle:i%3?'Right-handed':'Left-handed',bowlingStyle:i%3?'Right-arm medium':'Off-spin',
      stats:{matches:24+i%34,runs:786+i*11,average:Number((32.75+i%10).toFixed(2)),strikeRate:142.6+i%12,highestScore:79+i%27,wickets:12+i%34,economy:6.75+i%3,catches:8+i%15,stumpings:i%8,best:'3/24'}})
  })
  const start=Date.now()-10000
  for(const [i,c] of [{type:'reveal',playerId:s.players[0].id},{type:'start'},{type:'bid',teamId:'t1'},{type:'bid',teamId:'t4'},{type:'bid',teamId:'t3'}].entries()) s=applyCommand(s,c,start+i*2000)
  return s
}

function record(value,label) {
  if (!value || Array.isArray(value) || typeof value!=='object' || Object.getPrototypeOf(value)!==Object.prototype) error('Invalid '+label)
}
function uniqueIds(items,label) {
  if(!Array.isArray(items)) error('Invalid '+label)
  const found=new Set()
  for(const row of items){
    record(row,label)
    if(!row.id || id(row.id,'unused')!==row.id || found.has(row.id)) error('Invalid or duplicate '+label+' ID')
    found.add(row.id)
  }
  return found
}
const sameValues=(actual,expected)=>Object.keys(actual).every(k=>Object.hasOwn(expected,k) && (typeof actual[k]==='object' && actual[k]!==null ? JSON.stringify(actual[k])===JSON.stringify(expected[k]) : actual[k]===expected[k]))

export function validateState(s) {
  record(s,'tournament backup')
  if(!Number.isSafeInteger(s.version)||s.version<0) error('Invalid backup version')
  record(s.tournament,'tournament')
  const t=s.tournament
  if(!t.id || id(t.id,'tournament')!==t.id || typeof t.demo!=='boolean') error('Invalid tournament identity')
  const config=configure(structuredClone(defaults),t)
  if(!sameValues(t,{...config,id:t.id,demo:t.demo}) || !Array.isArray(t.increments)) error('Invalid tournament settings')
  const playerIds=uniqueIds(s.players,'player'),teamIds=uniqueIds(s.teams,'franchise'),setIds=uniqueIds(s.sets,'set')
  if(!setIds.size) error('Include at least one auction set')
  for(const set of s.sets) required(set.name,'a set name')
  for(const item of s.teams) {
    const normalized=team(s,item)
    if(!sameValues(item,normalized)||!item.maxSquad||!item.budget) error('Invalid franchise record')
  }
  for(const p of s.players) {
    if(!setIds.has(p.setId)||!['pending','unsold','sold'].includes(p.status)||!Number.isSafeInteger(p.price)) error('Invalid player auction record')
    if(p.acquisition!==undefined && (!['retained','pre-auction'].includes(p.acquisition) || p.status!=='sold')) error('Invalid acquisition')
    if(p.status==='sold' ? !teamIds.has(p.teamId)||p.price<(p.acquisition?0:p.basePrice) : p.teamId!==null||p.price!==0) error('Invalid player sale')
    const normalized={...player(s,p),status:p.status,price:p.price,teamId:p.teamId,acquisition:p.acquisition}
    if(!sameValues(p,normalized)||!Number.isSafeInteger(p.basePrice)) error('Invalid player record')
  }
  for(const item of s.teams){
    const roster=squad(s,item.id)
    if(remaining(s,item.id)<0||roster.length>item.maxSquad) error('Franchise commitments exceed limits')
    composition(s,item,roster)
  }
  record(s.live,'live auction')
  const live=s.live
  if(!['idle','revealed','sold','unsold','paused',...bidding].includes(live.phase) || !scenes.includes(live.scene) || !Array.isArray(live.bids)) error('Invalid auction stage')
  if(live.phase==='idle' ? live.playerId!==null || live.bids.length : !playerIds.has(live.playerId)) error('Invalid active player')
  if(live.deadline!==null && (!Number.isSafeInteger(live.deadline)||live.deadline<0)) error('Invalid timer')
  if(live.phase==='paused' && !bidding.includes(live.resumePhase)) error('Invalid resume stage')
  const p=live.playerId?current(s):null
  if(p && p.status!==(live.phase==='sold'?'sold':live.phase==='unsold'?'unsold':'pending')) error('Auction stage conflicts with player result')
  let prev=null
  for(const b of live.bids){
    if(!teamIds.has(b.teamId)||!Number.isSafeInteger(b.amount)||!Number.isFinite(Date.parse(b.at))||b.amount<(p?.basePrice??1)||(prev && (prev.teamId===b.teamId||b.amount<=prev.amount))) error('Invalid active bid')
    prev=b
  }
  if((live.phase==='once'||live.phase==='twice'||live.phase==='sold')&&!prev) error('Missing leading bid')
  if(['revealed','unsold'].includes(live.phase)&&prev) error('Unexpected active bids')
  if(live.phase==='sold' && (prev.teamId!==p.teamId || prev.amount!==p.price)) error('Sale does not match winning bid')
  if(prev && live.phase!=='sold') eligibility(s,prev.teamId,prev.amount)
  uniqueIds(s.history,'history entry')
  const sales=new Map()
  for(const h of s.history){
    required(h.type,'an event type');string(h.message,'event description',5000)
    if(!Number.isFinite(Date.parse(h.at))) error('Invalid event timestamp')
    if(h.type==='sold'||h.type==='retain'){
      if(sales.has(h.playerId)||!playerIds.has(h.playerId)||!teamIds.has(h.teamId)||!Number.isSafeInteger(h.amount)||h.amount<(h.type==='retain'?0:1)) error('Invalid sale history')
      sales.set(h.playerId,h)
    }
    if(h.type==='reverse'){
      const sale=sales.get(h.playerId)
      if(!sale || sale.teamId!==h.teamId || sale.amount!==h.amount || !h.message.trim()) error('Invalid reversal history')
      sales.delete(h.playerId)
    }
  }
  for(const p of s.players){
    const sale=sales.get(p.id)
    if(p.status==='sold' ? !sale||sale.teamId!==p.teamId||sale.amount!==p.price : sale) error('Sale history does not match squad records')
  }
  return true
}
export function normalizeBackup(raw) {
  if (!raw || typeof raw !== 'object') error('Choose a valid tournament backup')
  const tRaw = (raw.tournament && typeof raw.tournament === 'object') ? raw.tournament : {}
  const t = { ...structuredClone(defaults), ...tRaw }
  t.id = (typeof t.id === 'string' && /^[\w.-]{1,80}$/.test(t.id)) ? t.id : id(null, 'tour')
  t.demo = Boolean(t.demo)
  t.name = (typeof t.name === 'string' && t.name.trim()) ? t.name.trim().slice(0, 160) : 'Auction Tournament'
  if (!Array.isArray(t.increments) || !t.increments.length) t.increments = structuredClone(defaults.increments)
  const sets = (Array.isArray(raw.sets) && raw.sets.length)
    ? raw.sets.map((s, i) => ({ id: id(s?.id, 'set'), name: (typeof s?.name === 'string' && s.name.trim()) ? s.name.trim().slice(0, 160) : 'Set ' + (i + 1) }))
    : setNames.map((name, i) => ({ id: 'set-' + (i + 1), name }))
  const setIds = new Set(sets.map(s => s.id))
  const teams = Array.isArray(raw.teams) ? raw.teams.map(item => ({
    ...item,
    id: id(item?.id, 'team'),
    name: (typeof item?.name === 'string' && item.name.trim()) ? item.name.trim().slice(0, 160) : 'Franchise',
    shortName: (typeof item?.shortName === 'string' && item.shortName.trim()) ? item.shortName.trim().slice(0, 12) : 'TM',
    budget: Number.isSafeInteger(Number(item?.budget)) && Number(item.budget) > 0 ? Number(item.budget) : t.defaultBudget,
    maxSquad: Number.isSafeInteger(Number(item?.maxSquad)) && Number(item.maxSquad) > 0 ? Number(item.maxSquad) : t.maxSquad,
    color: /^#[0-9a-f]{6}$/i.test(item?.color || '') ? item.color : '#2546a2',
    logo: (typeof item?.logo === 'string' && !item.logo.startsWith('//') && !/^javascript:/i.test(item.logo)) ? item.logo : ''
  })) : []
  const teamIds = new Set(teams.map(x => x.id))
  const players = Array.isArray(raw.players) ? raw.players.map(item => {
    const status = ['pending', 'sold', 'unsold'].includes(item?.status) ? item.status : 'pending'
    const validSold = status === 'sold' && teamIds.has(item?.teamId)
    const price = validSold ? Math.max(0, Math.round(Number(item?.price) || 0)) : 0
    return {
      ...item,
      id: id(item?.id, 'player'),
      name: (typeof item?.name === 'string' && item.name.trim()) ? item.name.trim().slice(0, 160) : 'Player',
      role: (typeof item?.role === 'string' && item.role.trim()) ? item.role.trim().slice(0, 80) : 'Batsman',
      setId: setIds.has(item?.setId) ? item.setId : sets[0].id,
      basePrice: Math.max(1, Math.round(Number(item?.basePrice) || 10000000)),
      status: validSold ? 'sold' : (status === 'unsold' ? 'unsold' : 'pending'),
      teamId: validSold ? item.teamId : null,
      price,
      photo: (typeof item?.photo === 'string' && !item.photo.startsWith('//') && !/^javascript:/i.test(item.photo)) ? item.photo : '',
      stats: (item?.stats && typeof item.stats === 'object' && !Array.isArray(item.stats)) ? item.stats : {}
    }
  }) : []
  const playerIds = new Set(players.map(p => p.id))
  let live = (raw.live && typeof raw.live === 'object') ? { ...idle(), ...raw.live } : idle()
  if (!live.playerId || !playerIds.has(live.playerId) || live.phase === 'idle') live = idle()
  if (!scenes.includes(live.scene)) live.scene = 'welcome'
  if (!Array.isArray(live.bids)) live.bids = []
  const history = Array.isArray(raw.history) ? raw.history : []
  const version = (Number.isSafeInteger(raw.version) && raw.version >= 0) ? raw.version : 1
  return { version, tournament: t, sets, teams, players, live, history }
}
