const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const money = n => { const v = Number(n || 0); if (v >= 10000000) { const c = v / 10000000; return '₹' + (Number.isInteger(c) ? c : c.toFixed(2).replace(/\.?0+$/, '')) + ' Cr'; } if (v >= 100000) { const l = v / 100000; return '₹' + (Number.isInteger(l) ? l : l.toFixed(2).replace(/\.?0+$/, '')) + ' L'; } return '₹' + v.toLocaleString('en-IN'); }
const uid = () => crypto.randomUUID()
const roles = ['Batsman','Bowler','All-rounder','Wicketkeeper','Wicketkeeper-batsman']
const sections = {dashboard:'Dashboard',tournaments:'Tournaments',players:'Player registry',teams:'Franchises',sets:'Auction sets',studio:'Presentation studio',sold:'Sold players',unsold:'Unsold players',squads:'Team squads',history:'Auction history',reports:'Reports & exports',settings:'Tournament settings',backup:'Backup & restore'}
const descriptions = {dashboard:'The current tournament at a glance.',tournaments:'Switch competitions or create a fresh auction.',players:'Manage registrations, statistics and auction eligibility.',teams:'Manage franchise identities, budgets and squad limits.',sets:'Organize the running order and player groups.',studio:'Set the appearance of the audience display.',sold:'Confirmed purchases and winning franchises.',unsold:'Review players available for another round.',squads:'Review each franchise’s roster and remaining purse.',history:'A chronological record of tournament activity.',reports:'Download tournament records or print a branded report.',settings:'Configure tournament details and bidding rules.',backup:'Save and recover a tournament snapshot.'}
const safeColor = value => /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#3155bd'
const button = (title,action,arg='',primary=false) => '<button type="button" class="mg-btn'+(primary?' mg-primary':'')+'" data-action="'+escape(action)+'" data-arg="'+escape(arg)+'">'+escape(title)+'</button>'
const options = (items,current) => items.map(item => { const [value,label] = Array.isArray(item)?item:[item,item]; return '<option value="'+escape(value)+'" '+(String(current)===String(value)?'selected':'')+'>'+escape(label)+'</option>' }).join('')
const empty = message => '<div class="mg-empty">'+escape(message)+'</div>'
const stats = (title,number) => '<div class="mg-metric"><span>'+escape(title)+'</span><strong>'+escape(number)+'</strong></div>'
const table = (headers,rows) => rows.length ? '<div class="mg-scroll"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>' : empty('No matching records.')
const teamName = (s,id) => s.teams.find(t=>t.id===id)?.name || '—'
const setName = (s,id) => s.sets.find(t=>t.id===id)?.name || 'Unassigned'
const spent = (s,id) => s.players.filter(p=>p.status==='sold' && p.teamId===id).reduce((sum,p)=>sum+p.price,0)
const badge = status => '<span class="mg-status mg-'+escape(status)+'">'+escape(status)+'</span>'
let ctx, activeKey, filter = {}, page = 0, report = 'Registration list', library
const api = () => window.api
const act = async (type,fields) => api().act({type,...fields})
function download(name,data,type='text/plain'){
 const link=document.createElement('a'), url=URL.createObjectURL(new Blob([data],{type}))
 link.href=url; link.download=name; link.click(); setTimeout(()=>URL.revokeObjectURL(url),5000)
}
async function spreadsheet(){
 if (!library) library=new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=new URL('./xlsx.full.min.js',import.meta.url);el.onload=()=>resolve(window.XLSX);el.onerror=()=>{library=null;reject(Error('The spreadsheet library could not load. Please retry.'))};document.head.append(el)})
 return library
}
function notify(message){
 document.querySelector('.mg-toast')?.remove()
 const el=document.createElement('div'); el.className='mg-toast';el.role='status';el.textContent=message;document.body.append(el);setTimeout(()=>el.remove(),5000)
}
function field(label,name,value='',type='text',attrs=''){
 return '<label class="mg-field"><span>'+escape(label)+'</span><input type="'+type+'" name="'+name+'" value="'+escape(value)+'" '+attrs+'></label>'
}
function selectField(label,name,values,current){
 return '<label class="mg-field"><span>'+escape(label)+'</span><select name="'+name+'">'+options(values,current)+'</select></label>'
}
function textarea(label,name,value){
 return '<label class="mg-field mg-wide"><span>'+escape(label)+'</span><textarea name="'+name+'" rows="3">'+escape(value || '')+'</textarea></label>'
}
function check(label,name,checked){ return '<label class="mg-check"><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'>'+escape(label)+'</label>' }
function modal(title,body,submit,onSave){
 document.querySelector('dialog.mg-dialog')?.remove()
 const el=document.createElement('dialog');el.className='mg-dialog';el.setAttribute('aria-label',title)
 el.innerHTML='<form><header><h2>'+escape(title)+'</h2><button type="button" aria-label="Close" class="mg-x">×</button></header><div class="mg-fields">'+body+'</div><div role="alert" class="mg-error"></div><footer><button type="button" class="mg-btn mg-cancel">Cancel</button><button class="mg-btn mg-primary" type="submit">'+escape(submit)+'</button></footer></form>'
 el.onclose=()=>el.remove(); el.querySelector('.mg-x').onclick=el.querySelector('.mg-cancel').onclick=()=>el.close()
 el.querySelector('form').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{await onSave(new FormData(e.target),el);el.close()}catch(err){el.querySelector('.mg-error').textContent=err.message || String(err)}finally{b.disabled=false}}
 document.body.append(el);el.showModal();return el
}
function playerEditor(s,p={},duplicate=false){
 const name=duplicate?p.name+' (copy)':p.name
 const editing=Boolean(p.id&&!duplicate)
 const curStatus=p.status||'pending'
 const statusBlock=editing?selectField('Auction status','status',[['pending','Pending'],['sold','Sold'],['unsold','Unsold']],curStatus)+selectField('Winning franchise','teamId',s.teams.map(x=>[x.id,x.name]),p.teamId||s.teams[0]?.id||'')+field('Sale price (₹)','price',p.price||p.basePrice||10000000,'number','min="1" step="1"'):''
 const fields=field('Full name','name',name,'text','required maxlength="100"')+field('Playing role','role',p.role || roles[0],'text','required list="mg-roles"')+'<datalist id="mg-roles">'+options(roles)+'</datalist>'+field('Base price (₹)','basePrice',p.basePrice ?? 10000000,'number','required min="1" step="1"')+selectField('Auction set','setId',s.sets.map(x=>[x.id,x.name]),p.setId)+statusBlock+field('Hometown','hometown',p.hometown)+field('Category','category',p.category)+selectField('Batting style','battingStyle',['','Right-handed','Left-handed','Not applicable'],p.battingStyle)+field('Bowling style','bowlingStyle',p.bowlingStyle)+field('Replace photograph','file','','file','accept="image/png,image/jpeg,image/webp"')+field('Existing photograph URL','photo',p.photo)+ '<h3 class="mg-wide">Career statistics</h3>'+Object.entries({matches:'Matches',runs:'Runs',average:'Batting average',strikeRate:'Strike rate',wickets:'Wickets',economy:'Economy',highestScore:'Highest score',catches:'Catches',stumpings:'Stumpings',best:'Best bowling'}).map(([k,v])=>field(v,'stat_'+k,p.stats?.[k],k==='best'?'text':'number',k==='best'?'':'min="0" step="any"')).join('')
 const dlg=modal(duplicate?'Duplicate player':p.id?'Edit player':'Register player',fields,'Save player',async fd=>{
  const player={...p}; if(duplicate) delete player.id
  for(const k of ['name','role','hometown','category','setId','bowlingStyle','battingStyle','photo']) player[k]=String(fd.get(k)||'').trim()
  player.basePrice=Number(fd.get('basePrice'));player.stats={}
  for(const [key,v] of fd) if(key.startsWith('stat_')&&v!=='') player.stats[key.slice(4)]=key==='stat_best'?v:Number(v)
  if(fd.get('file')?.size) player.photo=await api().upload(fd.get('file'))
  if(duplicate){delete player.teamId;delete player.price;delete player.status}
  const nextStatus=editing?String(fd.get('status')||'pending'):null
  const nextTeam=editing?String(fd.get('teamId')||''):null
  const nextPrice=editing?Number(fd.get('price')||0):0
  const statusChanged=editing&&(nextStatus!==curStatus||(nextStatus==='sold'&&(nextTeam!==p.teamId||nextPrice!==p.price)))
  if(editing&&curStatus==='sold'&&nextStatus!=='sold'){
   await act('setPlayerStatus',{playerId:p.id,status:nextStatus})
   await act('savePlayer',{player})
  }else{
   await act('savePlayer',{player})
   if(statusChanged)await act('setPlayerStatus',{playerId:p.id,status:nextStatus,teamId:nextTeam,price:nextPrice})
  }
  notify('Player saved.')
 })
 if(editing){
  const statusSel=dlg.querySelector('[name="status"]')
  const teamField=dlg.querySelector('[name="teamId"]')?.closest('.mg-field')
  const priceField=dlg.querySelector('[name="price"]')?.closest('.mg-field')
  const syncSoldFields=()=>{
   const isSold=statusSel.value==='sold'
   if(teamField){teamField.hidden=!isSold;teamField.querySelector('select').disabled=!isSold}
   if(priceField){priceField.hidden=!isSold;priceField.querySelector('input').disabled=!isSold}
  }
  syncSoldFields()
  statusSel.addEventListener('change',syncSoldFields)
 }
}
function teamEditor(s,t={}){
 const f=field('Franchise name','name',t.name,'text','required maxlength="100"')+field('Short name','shortName',t.shortName,'text','required maxlength="8"')+field('Starting purse (₹)','budget',t.budget ?? s.tournament.defaultBudget,'number','min="1" required')+field('Maximum squad','maxSquad',t.maxSquad ?? s.tournament.maxSquad,'number','min="1" required')+field('Team color','color',safeColor(t.color),'color')+field('Owner','owner',t.owner)+field('Captain','captain',t.captain)+field('Replace team logo','file','','file','accept="image/png,image/jpeg,image/webp"')+field('Existing logo URL','logo',t.logo)
 modal(t.id?'Edit franchise':'Add franchise',f,'Save franchise',async fd=>{const team={...t};for(const k of ['name','shortName','color','owner','captain','logo'])team[k]=String(fd.get(k)||'').trim();for(const k of ['budget','maxSquad'])team[k]=Number(fd.get(k));if(fd.get('file')?.size)team.logo=await api().upload(fd.get('file'));await act('saveTeam',{team});notify('Franchise saved.')})
}
function playerRows(s,section){
 const term=(filter.search||'').toLowerCase();let list=s.players.filter(p=>(section==='players'||p.status===section)&&(!term||(p.name+' '+p.id).toLowerCase().includes(term))&&(!filter.role||p.role===filter.role)&&(!filter.status||p.status===filter.status)&&(!filter.setId||p.setId===filter.setId)&&(!filter.category||p.category===filter.category)&&(!filter.base||p.basePrice<=Number(filter.base)))
 page=Math.max(0,Math.min(page,Math.ceil(list.length/25)-1));const visible=list.slice(page*25,page*25+25)
 const rows=visible.map(p=>['<strong>'+escape(p.name)+'</strong><small>'+escape(p.id)+'</small>',escape(p.role),escape(setName(s,p.setId)),money(p.basePrice),section==='sold'?escape(teamName(s,p.teamId))+'<small>'+money(p.price)+'</small>':badge(p.status),section==='sold'?button('Reverse sale','reverse',p.id):section==='unsold'?button('Return to pool','requeue',p.id):button('Edit','player',p.id)+button('More','player-more',p.id)])
 return table(['Player','Role','Auction set','Base price',section==='sold'?'Winning franchise':'Status','Actions'],rows)+'<div class="mg-page"><span>'+list.length+' players</span><div>'+ (page?button('Previous','page-back'):'')+'<span>Page '+(page+1)+' of '+Math.max(1,Math.ceil(list.length/25))+'</span>'+(list.length>(page+1)*25?button('Next','page-next'):'')+'</div></div>'
}
function playerSection(s,key){
 return '<div class="mg-toolbar"><input aria-label="Search players by name or ID" type="search" data-filter="search" placeholder="Search players by name or ID" value="'+escape(filter.search)+'"><select aria-label="Filter by role" data-filter="role">'+options([['','All roles'],...new Set(s.players.map(p=>p.role))],filter.role)+'</select><select aria-label="Filter by auction set" data-filter="setId">'+options([['','All sets'],...s.sets.map(x=>[x.id,x.name])],filter.setId)+'</select>'+(key==='players'?'<select aria-label="Filter by status" data-filter="status">'+options([['','All statuses'],'pending','sold','unsold'],filter.status)+'</select>':'')+'</div><div id="mg-list">'+playerRows(s,key)+'</div>'
}
function dashboard(s){
 const sold=s.players.filter(p=>p.status==='sold'),unsold=s.players.filter(p=>p.status==='unsold'),total=sold.reduce((n,p)=>n+p.price,0),budget=s.teams.reduce((n,t)=>n+t.budget,0)
 const maxBudget=Math.max(1,...s.teams.map(t=>t.budget))
 return '<div class="mg-kpis">'+stats('Registered players',s.players.length)+stats('Sold / unsold',sold.length+' / '+unsold.length)+stats('Auction spending',money(total))+stats('Available purse',money(budget-total))+'</div><div class="mg-columns"><section class="mg-panel"><h2>Franchise spending</h2>'+s.teams.map(t=>'<div class="mg-bars"><div><span>'+escape(t.name)+'</span><b>'+money(spent(s,t.id))+'</b></div><progress aria-label="'+escape(t.name)+' spending" max="'+maxBudget+'" value="'+spent(s,t.id)+'"></progress></div>').join('')+'</section><section class="mg-panel"><h2>Highest purchases</h2>'+table(['Player','Franchise','Price'],sold.sort((a,b)=>b.price-a.price).slice(0,8).map(p=>[escape(p.name),escape(teamName(s,p.teamId)),money(p.price)]))+'<h2>Player pool</h2>'+table(['Role','Players'],[...new Set(s.players.map(p=>p.role))].map(role=>[escape(role),String(s.players.filter(p=>p.role===role).length)]))+'</section></div>'
}
const emblem=t=>/^(https?:\/\/|data:image\/(png|jpeg|webp);base64,|\/(?!\/))/.test(t?.logo||'')?'<div class="mg-emblem" style="background:#fff;padding:3px;border:1px solid #cbd5e1"><img src="'+escape(t.logo)+'" alt="'+escape(t.name)+'" style="width:100%;height:100%;object-fit:contain;display:block"></div>':'<div class="mg-emblem">'+escape(t.shortName)+'</div>'
function teams(s){
 return '<div class="mg-grid">'+s.teams.map(t=>{const cost=spent(s,t.id);return '<article class="mg-card" style="--club:'+safeColor(t.color)+'">'+emblem(t)+'<h2>'+escape(t.name)+'</h2><dl><dt>Available purse</dt><dd>'+money(t.budget-cost)+'</dd><dt>Starting purse</dt><dd>'+money(t.budget)+'</dd><dt>Squad</dt><dd>'+s.players.filter(p=>p.status==='sold' && p.teamId===t.id).length+' / '+escape(t.maxSquad||s.tournament.maxSquad)+'</dd></dl><div class="mg-actions">'+button('Edit franchise','team',t.id)+button('Remove','deleteTeam',t.id)+'</div></article>'}).join('')+'</div>'
}
function sets(s){
 return table(['Order','Set','Registered','Pending','Actions'],s.sets.map((a,i)=>[String(i+1),'<strong>'+escape(a.name)+'</strong>',String(s.players.filter(p=>p.setId===a.id).length),String(s.players.filter(p=>p.setId===a.id&&p.status==='pending').length),button('Edit','set',a.id)+button('Shuffle','shuffleSet',a.id)+(i?button('Move up','up',a.id):'')+(i<s.sets.length-1?button('Move down','down',a.id):'')+button('Remove','deleteSet',a.id)]))
}
function squads(s){
 return '<div class="mg-toolbar"><select data-filter="team" aria-label="Choose franchise">'+options([['','All franchises'],...s.teams.map(t=>[t.id,t.name])],filter.team)+'</select></div><div class="mg-squad-grid">'+s.teams.filter(t=>!filter.team||t.id===filter.team).map(t=>{const players=s.players.filter(p=>p.status==='sold'&&p.teamId===t.id);return '<article class="mg-card mg-squad-card" style="--club:'+safeColor(t.color)+'"><div class="mg-squad-head">'+emblem(t)+'<div><h2>'+escape(t.name)+'</h2><p>'+players.length+'/'+escape(t.maxSquad||s.tournament.maxSquad)+' signed · '+money(t.budget-spent(s,t.id))+' left</p></div></div>'+ (players.length?'<ul class="mg-squad-list">'+players.sort((a,b)=>a.role.localeCompare(b.role)).map(p=>'<li><span><b>'+escape(p.name)+'</b><small>'+escape(p.role)+'</small></span><strong>'+money(p.price)+'</strong></li>').join('')+'</ul>':'<p class="mg-squad-empty">No players signed yet.</p>')+'</article>'}).join('')+'</div>'
}
function history(s){
 const list=[...s.history].reverse().filter(h=>!filter.event||h.type===filter.event)
 return '<div class="mg-toolbar"><select data-filter="event" aria-label="Filter event type">'+options([['','All events'],...new Set(s.history.map(h=>h.type))],filter.event)+'</select></div>'+table(['Time','Event','Details','Amount'],list.slice(page*50,(page+1)*50).map(h=>[escape(new Date(h.at).toLocaleString()),escape(h.type),escape(h.message || s.players.find(p=>p.id===h.playerId)?.name || ''),h.amount?money(h.amount):'—']))+'<div class="mg-page">'+(page?button('Previous','hback'):'')+'<span>'+list.length+' events</span>'+(list.length>(page+1)*50?button('Next','hnext'):'')+'</div>'
}

const themes=['Royal Blue and Gold','Black and Gold','Stadium Night','Franchise Color','Minimal Sports Broadcast']
const reportTypes=['Registration list','Player catalog','Auction sets','Sold players','Unsold players','Team squads','Franchise budgets','Transaction history','Bid history','Auction summary','Highest purchases']
function reportData(s,name){
 const player=p=>[p.id,p.name,p.role,setName(s,p.setId),p.basePrice,p.status,teamName(s,p.teamId),p.price || '']
 if(name==='Franchise budgets')return [['Franchise','Starting purse','Spent','Remaining purse','Players','Maximum squad'],s.teams.map(t=>[t.name,t.budget,spent(s,t.id),t.budget-spent(s,t.id),s.players.filter(p=>p.status==='sold'&&p.teamId===t.id).length,t.maxSquad])]
 if(name.includes('history'))return [['Time','Action','Player','Franchise','Amount','Details'],s.history.filter(h=>name!=='Bid history'||h.type==='bid').map(h=>[new Date(h.at).toISOString(),h.type,s.players.find(p=>p.id===h.playerId)?.name||'',teamName(s,h.teamId),h.amount??'',h.message||''])]
 if(name==='Auction summary')return [['Metric','Value'],[['Registered players',s.players.length],['Franchises',s.teams.length],['Sold players',s.players.filter(p=>p.status==='sold').length],['Unsold players',s.players.filter(p=>p.status==='unsold').length],['Pending players',s.players.filter(p=>p.status==='pending').length],['Total spending',s.teams.reduce((sum,t)=>sum+spent(s,t.id),0)]]]
 let list=[...s.players]
 if(['Sold players','Team squads','Highest purchases'].includes(name))list=list.filter(p=>p.status==='sold')
 if(name==='Unsold players')list=list.filter(p=>p.status==='unsold')
 if(name==='Highest purchases')list.sort((a,b)=>b.price-a.price)
 if(name==='Auction sets')list.sort((a,b)=>s.sets.findIndex(x=>x.id===a.setId)-s.sets.findIndex(x=>x.id===b.setId))
 if(name==='Team squads')list.sort((a,b)=>teamName(s,a.teamId).localeCompare(teamName(s,b.teamId)))
 if(name==='Player catalog')return [['Name','Role','Category','Hometown','Set','Base price','Matches','Runs','Wickets'],list.map(p=>[p.name,p.role,p.category,p.hometown,setName(s,p.setId),p.basePrice,p.stats?.matches??'—',p.stats?.runs??'—',p.stats?.wickets??'—'])]
 return [['Player ID','Name','Role','Set','Base price','Status','Franchise','Final price'],list.map(player)]
}
function reportScreen(s){
 const [headers,rows]=reportData(s,report)
 return '<div class="mg-toolbar"><select aria-label="Choose report" data-filter="report">'+options(reportTypes,report)+'</select>'+button('CSV','csv')+button('Excel','xlsx')+button('Print / PDF','printReport')+'</div><div class="mg-panel"><h2>'+escape(report)+'</h2><p>'+rows.length+' records · '+escape(s.tournament.name)+'</p>'+table(headers,rows.slice(0,30).map(r=>r.map(escape)))+(rows.length>30?'<p>Showing the first 30 records. Exports include all records.</p>':'')+'</div>'
}
function printSheet(s,title,content){
 const win=window.open('','_blank');if(!win)throw Error('Allow the report window to open.')
 win.opener=null;win.document.write('<!doctype html><html lang="en"><title>'+escape(title)+'</title><meta charset="utf-8"><style>body{font:13px system-ui;color:#13233f;margin:32px}h1{font-size:26px}header{border-bottom:3px solid #bf9429}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:7px;border-bottom:1px solid #ddd}th{background:#edf1f7}tr{break-inside:avoid}small{display:block}.mg-card{break-inside:avoid}.mg-toolbar,button{display:none}dt{font-weight:bold}dd{margin:0}</style><header><p>'+escape(s.tournament.name)+' · '+escape(s.tournament.season)+'</p><h1>'+escape(title)+'</h1></header><p>Generated '+escape(new Date().toLocaleString())+'</p>'+content+'</html>');win.document.close();win.focus();win.print()
}
function settings(s){
 const t=s.tournament
 return '<div class="mg-columns"><section class="mg-panel"><h2>Tournament details</h2><dl>'+pairs([['Tournament',t.name],['Season',t.season],['Venue',t.venue||'—'],['Organizer',t.organizer||'—'],['Sponsor',t.sponsor||'—'],['Date',t.date||'—']])+'</dl>'+button('Edit tournament','details')+'</section><section class="mg-panel"><h2>Bidding rules</h2><dl>'+pairs([['Default purse',money(t.defaultBudget)],['Squad size',t.minSquad+'–'+t.maxSquad],['Reserve per open slot',money(t.reservePerSlot)],['Bid clock',t.timerSeconds?t.timerSeconds+' seconds':'Manual']])+'</dl>'+table(['From (inclusive)','Increment'],t.increments.map(r=>[money(r.from),money(r.step)]))+button('Edit rules','rules')+'</section></div>'+(api().role==='admin'?'<section class="mg-panel"><h2>Team access</h2><div id="mg-members"></div>'+button('Assign role','grant')+'</section>':'')
}
const pairs = entries=>entries.map(([k,v])=>'<dt>'+escape(k)+'</dt><dd>'+escape(v)+'</dd>').join('')
function settingsEditor(s,rules){
 const t=s.tournament
 const content=rules?field('Default purse (₹)','defaultBudget',t.defaultBudget,'number','required min="1"')+field('Reserve per mandatory slot (₹)','reservePerSlot',t.reservePerSlot,'number','required min="0"')+field('Minimum squad','minSquad',t.minSquad,'number','required min="0"')+field('Maximum squad','maxSquad',t.maxSquad,'number','required min="1"')+field('Bid clock in seconds (0 for manual)','timerSeconds',t.timerSeconds,'number','required min="0"')+textarea('Bid ranges, one “starting price, increment” pair per line','increments',t.increments.map(r=>r.from+', '+r.step).join('\n'))+textarea('Auction rules','rules',t.rules):
 field('Tournament name','name',t.name,'text','required')+field('Short name','shortName',t.shortName)+field('Season','season',t.season)+field('Venue','venue',t.venue)+field('Organizer','organizer',t.organizer)+field('Sponsor','sponsor',t.sponsor)+field('Auction date','date',t.date,'date')+field('Tournament logo','logo','','file','accept="image/png,image/jpeg,image/webp"')+field('Sponsor / Corner logo','sponsorLogo','','file','accept="image/png,image/jpeg,image/webp"')+textarea('Description','description',t.description)
 modal(rules?'Bidding rules':'Tournament details',content,'Save changes',async fd=>{
 const next=Object.fromEntries(fd);if(rules){for(const k of ['defaultBudget','reservePerSlot','minSquad','maxSquad','timerSeconds'])next[k]=Number(next[k]);next.increments=next.increments.trim().split(/\r?\n/).map(row=>{const m=/^\s*(\d+)\s*,\s*(\d+)\s*$/.exec(row);if(!m)throw Error('Each range needs two whole numbers separated by a comma.');return {from:Number(m[1]),step:Number(m[2])}})}else{if(next.logo?.size)next.logo=await api().upload(next.logo);else delete next.logo;if(next.sponsorLogo?.size)next.sponsorLogo=await api().upload(next.sponsorLogo);else delete next.sponsorLogo}
 await act('settings',{settings:next});notify('Tournament settings saved.')})
}
const sceneLabels={welcome:'Welcome',rules:'Auction rules',teams:'Franchise introductions',set:'Set announcement',reveal:'Player reveal',live:'Live bidding',purses:'Franchise purses',squads:'Squad showcase',break:'Intermission',ad:'Sponsor ad',completed:'Auction summary'}
function studio(s){
 const t=s.tournament
 return '<div class="mg-columns"><section class="mg-panel"><h2>Live broadcast preview</h2><div style="border-radius:10px;overflow:hidden;border:2px solid #d4af37;aspect-ratio:16/9;background:#051142"><iframe title="Live presentation preview" src="/presentation?t='+encodeURIComponent(api().id)+'" style="width:200%;height:200%;transform:scale(0.5);transform-origin:top left;border:0;pointer-events:none"></iframe></div><div class="mg-actions">'+button('Customize theme','theme','',true)+button('Download sold card PNG','pngCard')+'<a class="mg-btn" href="/presentation?t='+encodeURIComponent(api().id)+'" target="_blank" rel="noopener">Open full screen</a></div></section><section class="mg-panel"><h2>Presentation scene</h2><p>Changing a scene updates the audience display in real time.</p><div class="mg-scenes">'+Object.entries(sceneLabels).map(([v,name])=>button(v===s.live.scene?name+' · On screen':name,'scene',v,v===s.live.scene)).join('')+'</div><dl>'+pairs([['Active theme',t.theme],['Statistics visible',t.showStats!==false?'Yes':'No'],['Animations',t.animations!==false?'Enabled':'Disabled'],['Ticker',t.showTicker?'Enabled':'Disabled']])+'</dl></section></div>'
}
function themeEditor(t){
 const f=selectField('Theme','theme',themes,t.theme)+field('Accent color','accentColor',t.accentColor||'#ecc55d','color')+field('Background image','backgroundImage','','file','accept="image/png,image/jpeg,image/webp"')+check('Show player statistics','showStats',t.showStats!==false)+check('Show tournament logo','showLogo',t.showLogo!==false)+check('Enable animations','animations',t.animations!==false)+check('Show auction ticker','showTicker',t.showTicker)+check('Enable broadcast sound','sound',t.sound)
 modal('Broadcast appearance',f,'Save appearance',async fd=>{const next={theme:fd.get('theme'),accentColor:fd.get('accentColor')};for(const k of ['showStats','showLogo','animations','showTicker','sound'])next[k]=fd.has(k);if(fd.get('backgroundImage')?.size)next.backgroundImage=await api().upload(fd.get('backgroundImage'));await act('settings',{settings:next});notify('Broadcast appearance saved.')})
}
async function importPlayers(s){
 const f=field('CSV or Excel workbook','file','','file','accept=".csv,.xlsx,.xls" required')+'<p class="mg-wide">Include a name for each player. Optional columns include id, registrationNumber, role, basePrice, setId, hometown, battingStyle, bowlingStyle and cricket statistics.</p><div class="mg-wide mg-import-preview"></div>'
 let players=[],seq=0
 const el=modal('Import players',f,'Import records',async()=>{if(!players.length)throw Error('Select a file and review its contents first.');await act('importPlayers',{players});notify(players.length+' players imported.')})
 const preview=el.querySelector('.mg-import-preview'),save=el.querySelector('[type=submit]');save.disabled=true
 el.querySelector('input').onchange=async e=>{const file=e.target.files[0],job=++seq;players=[];save.disabled=true;preview.textContent='Reading records…';if(!file)return
 try{if(file.size>10000000)throw Error('Choose a file smaller than 10 MB.');const X=await spreadsheet();const wb=X.read(await file.arrayBuffer(),{type:'array'});const sheet=wb.Sheets[wb.SheetNames[0]],data=X.utils.sheet_to_json(sheet,{defval:''});const ids=new Set(s.players.map(p=>p.id)),regs=new Set(s.players.map(p=>p.registrationNumber).filter(Boolean))
 const next=data.map((row,i)=>{const p={};for(const k of ['id','name','registrationNumber','role','setId','hometown','category','bowlingStyle','battingStyle','photo','displayName','jersey','previousTeam','experience','availability'])if(row[k]!==undefined && row[k]!=='')p[k]=String(row[k]).trim();if(!p.name)throw Error('Missing name in row '+(i+2));if(p.id&&ids.has(p.id))throw Error('Duplicate ID in row '+(i+2));if(p.registrationNumber&&regs.has(p.registrationNumber))throw Error('Duplicate registration number in row '+(i+2));if(p.id)ids.add(p.id);if(p.registrationNumber)regs.add(p.registrationNumber);p.basePrice=Number(row.basePrice || 1000);if(!Number.isSafeInteger(p.basePrice)||p.basePrice<=0)throw Error('Invalid base price in row '+(i+2));p.role=p.role||'Batsman';p.setId=p.setId||s.sets[0]?.id;if(!s.sets.some(v=>v.id===p.setId))throw Error('Unknown set in row '+(i+2));p.stats={};for(const key of ['matches','runs','wickets','average','economy','strikeRate','highestScore','catches','stumpings','best'])if(row[key]!==undefined && row[key]!=='')p.stats[key]=row[key];return p})
 if(!next.length)throw Error('The first worksheet contains no player records.');if(job!==seq)return;players=next;preview.innerHTML='<b>'+next.length+' players ready</b>'+table(['Player','Role','Base price'],next.slice(0,5).map(p=>[escape(p.name),escape(p.role),money(p.basePrice)]));save.disabled=false
 }catch(err){if(job===seq)preview.textContent=err.message}}
}
function menu(s,p){
 const el=modal(p.name,button('Preview broadcast card','previewCard')+button('Duplicate profile','copy')+button('Delete registration','remove'),'Close',async()=>{});el.querySelector('.mg-cancel').hidden=true
 el.querySelector('[data-action=previewCard]').onclick=()=>{el.close();previewPlayerCard(s,p)}
 el.querySelector('[data-action=copy]').onclick=()=>{el.close();playerEditor(s,p,true)}
 el.querySelector('[data-action=remove]').onclick=()=>{el.close();confirmDelete('Player',p.id)}
}
function previewPlayerCard(s,p){
 const tm=s.teams.find(x=>x.id===p.teamId)
 const body='<div class="mg-wide mg-preview" style="padding:22px"><span>'+escape(setName(s,p.setId))+' · '+escape(p.role)+'</span><strong>'+escape(p.name)+'</strong><small>Base: '+money(p.basePrice)+(p.status==='sold'?' · SOLD to '+escape(tm?.name)+' for '+money(p.price):'')+'</small><div style="margin-top:8px;font-size:.82rem;color:#e2e8f0">Matches: '+escape(p.stats?.matches??'—')+' | Runs: '+escape(p.stats?.runs??'—')+' | Wickets: '+escape(p.stats?.wickets??'—')+' | Avg: '+escape(p.stats?.average??'—')+'</div></div>'
 modal('Broadcast card preview',body,'Download PNG card',async()=>{downloadPlayerPng(s,p)})
}
function downloadPlayerPng(s,p){
 const c=document.createElement('canvas');c.width=1280;c.height=720;const ctx=c.getContext('2d')
 const g=ctx.createLinearGradient(0,0,1280,720);g.addColorStop(0,'#040e38');g.addColorStop(0.5,'#0b246b');g.addColorStop(1,'#040e38');ctx.fillStyle=g;ctx.fillRect(0,0,1280,720)
 ctx.strokeStyle='#d4af37';ctx.lineWidth=8;ctx.strokeRect(24,24,1232,672)
 ctx.fillStyle='#f8d568';ctx.font='bold 28px sans-serif';ctx.fillText((s.tournament.name||'CRICKET AUCTION').toUpperCase(),60,84)
 ctx.fillStyle='#ffffff';ctx.font='bold 78px sans-serif';ctx.fillText((p.name||'PLAYER').toUpperCase(),60,210)
 ctx.fillStyle='#cbd5e1';ctx.font='bold 30px sans-serif';ctx.fillText('ROLE: '+(p.role||'—').toUpperCase()+'   |   BATTING: '+(p.battingStyle||'—').toUpperCase(),60,275)
 ctx.fillStyle='#f8d568';ctx.font='bold 56px sans-serif';ctx.fillText((p.status==='sold'?'SOLD PRICE: ':'BASE PRICE: ')+money(p.price||p.basePrice),60,390)
 if(p.status==='sold'){const tm=s.teams.find(x=>x.id===p.teamId);ctx.fillStyle='#dc2626';ctx.fillRect(60,440,210,74);ctx.fillStyle='#fff';ctx.font='bold 42px sans-serif';ctx.fillText('SOLD',102,492);if(tm){ctx.fillStyle='#fff';ctx.font='bold 36px sans-serif';ctx.fillText('FRANCHISE: '+tm.name.toUpperCase(),300,490)}}
 ctx.fillStyle='#e2e8f0';ctx.font='24px sans-serif';ctx.fillText('MAT: '+(p.stats?.matches??'-')+'   RUNS: '+(p.stats?.runs??'-')+'   WKTS: '+(p.stats?.wickets??'-')+'   AVG: '+(p.stats?.average??'-')+'   SR: '+(p.stats?.strikeRate??'-'),60,620)
 c.toBlob(blob=>{if(blob)download((p.name||'player').replace(/\s+/g,'_')+'_card.png',blob,'image/png')},'image/png')
}
function confirmDelete(kind,id){
 modal('Remove '+kind.toLowerCase(),'<p class="mg-wide">Remove this record from the tournament? Records required by existing transactions are protected.</p>','Remove '+kind.toLowerCase(),async()=>{await act('delete'+kind,{[kind.toLowerCase()+'Id']:id});notify('Record removed.')})
}
function blobToDataUrl(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob)})}
function collectMediaUrls(s){
 const urls=new Set()
 const add=v=>{if(typeof v==='string'&&v&&!v.startsWith('data:')&&!/^https?:\/\//i.test(v))urls.add(v)}
 for(const p of s.players||[])add(p.photo)
 for(const t of s.teams||[])add(t.logo)
 const tour=s.tournament||{}
 for(const k of ['logo','organizerLogo','sponsorLogo','backgroundImage'])add(tour[k])
 return [...urls]
}
async function exportBackupWithMedia(s){
 const urls=collectMediaUrls(s), mediaMap={}
 if(urls.length)notify('Preparing backup with '+urls.length+' image(s)…')
 for(const url of urls){
  try{const res=await fetch(url.startsWith('/')?url:'/'+url);if(res.ok)mediaMap[url]=await blobToDataUrl(await res.blob())}catch{}
 }
 const payload=structuredClone(s)
 const inline=v=>mediaMap[v]||v
 for(const p of payload.players||[])if(p.photo)p.photo=inline(p.photo)
 for(const t of payload.teams||[])if(t.logo)t.logo=inline(t.logo)
 for(const k of ['logo','organizerLogo','sponsorLogo','backgroundImage'])if(payload.tournament?.[k])payload.tournament[k]=inline(payload.tournament[k])
 const count=Object.keys(mediaMap).length
 download((s.tournament.shortName||'auction')+'-backup-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(payload,null,2),'application/json')
 notify('Backup downloaded'+(count?' with '+count+' image(s).':'.'))
}
async function restoreBackupWithMedia(data){
 if(!data.tournament||!Array.isArray(data.players)||!Array.isArray(data.teams))throw Error('Choose a valid tournament backup.')
 const uploaded=new Map()
 const legacyMedia=(data._media&&typeof data._media==='object')?data._media:{}
 const uploadDataUrl=async dataUrl=>{
  if(uploaded.has(dataUrl))return uploaded.get(dataUrl)
  const blob=await (await fetch(dataUrl)).blob()
  const url=await api().upload(blob)
  uploaded.set(dataUrl,url)
  return url
 }
 const resolveMedia=async v=>{
  if(typeof v!=='string'||!v)return v
  if(v.startsWith('data:image/'))return uploadDataUrl(v).catch(()=>v)
  if(typeof legacyMedia[v]==='string'&&legacyMedia[v].startsWith('data:image/'))return uploadDataUrl(legacyMedia[v]).catch(()=>v)
  return v
 }
 const hasEmbedded=data.players.some(p=>p.photo?.startsWith('data:image/'))||data.teams.some(t=>t.logo?.startsWith('data:image/'))||Object.keys(legacyMedia).length>0
 if(hasEmbedded)notify('Restoring bundled images…')
 for(const p of data.players)if(p.photo)p.photo=await resolveMedia(p.photo)
 for(const t of data.teams)if(t.logo)t.logo=await resolveMedia(t.logo)
 for(const k of ['logo','organizerLogo','sponsorLogo','backgroundImage'])if(data.tournament[k])data.tournament[k]=await resolveMedia(data.tournament[k])
 delete data._media
 await api().restore(data)
}
async function handle(action,arg,s){
 const p=s.players.find(x=>x.id===arg),t=s.teams.find(x=>x.id===arg),a=s.sets.find(x=>x.id===arg)
 switch(action){
 case 'player':return playerEditor(s,p)
 case 'player-more':return menu(s,p)
 case 'team':return teamEditor(s,t)
 case 'set':return modal(a?'Rename auction set':'Create auction set',field('Set name','name',a?.name,'text','required'),'Save set',fd=>act('saveSet',{set:{...a,name:fd.get('name')}}))
 case 'deleteSet':case 'deleteTeam':return confirmDelete(action.slice(6),arg)
 case 'up':case 'down':{const ids=s.sets.map(x=>x.id),i=ids.indexOf(arg),j=i+(action==='up'?-1:1);[ids[i],ids[j]]=[ids[j],ids[i]];return act('reorderSets',{setIds:ids})}
 case 'assignRoles':await act('assignRoles',{});return notify('Pending players assigned to role sets.')
 case 'shuffleSet':await act('shuffleSet',{setId:arg});return notify('Set order randomized.')
 case 'bulkCategorize':{const pending=s.players.filter(x=>x.status==='pending');if(!pending.length)throw Error('No pending players to update.');return modal('Bulk categorize pending players','<p class="mg-wide">Update all '+pending.length+' pending players at once.</p>'+selectField('Target auction set','setId',[['','Keep current set'],...s.sets.map(x=>[x.id,x.name])],'')+field('Category label (optional)','category',''), 'Apply to '+pending.length+' players',async fd=>{const patch={};if(fd.get('setId'))patch.setId=fd.get('setId');if(fd.get('category').trim())patch.category=fd.get('category').trim();if(!Object.keys(patch).length)throw Error('Choose a set or category.');await act('bulkPlayers',{ids:pending.map(x=>x.id),patch});notify('Players updated.')})}
 case 'retain':{const pending=s.players.filter(x=>x.status==='pending');if(!pending.length||!s.teams.length)throw Error('Need at least one pending player and franchise.');return modal('Retain pre-auction player',selectField('Player','playerId',pending.map(x=>[x.id,x.name+' ('+x.role+')']),pending[0].id)+selectField('Franchise','teamId',s.teams.map(x=>[x.id,x.name]),s.teams[0].id)+field('Retention price (₹)','price',1000,'number','min="1" required'),'Confirm retention',async fd=>{await act('retain',{playerId:fd.get('playerId'),teamId:fd.get('teamId'),price:Number(fd.get('price'))});notify('Player retained.')})}
 case 'pngCard':{const target=s.players.find(x=>x.id===s.live.playerId)||s.players[0];if(!target)throw Error('Add a player first.');return downloadPlayerPng(s,target)}
 case 'requeue':await act('requeue',{playerId:arg});return notify('Player returned to the pending pool.')
 case 'reverse':return modal('Reverse sale for '+p.name,'<p class="mg-wide">'+escape(teamName(s,p.teamId))+' will receive a refund of '+money(p.price)+'. The reversal is recorded in the auction history.</p>'+field('Reason for reversal','reason','','text','required minlength="3"'),'Reverse sale',fd=>act('reverse',{playerId:p.id,reason:fd.get('reason')}))
 case 'details':case 'rules':return settingsEditor(s,action==='rules')
 case 'theme':return themeEditor(s.tournament)
 case 'scene':await act('scene',{scene:arg});return notify('Audience display updated.')
 case 'template':return download('player-import-template.csv','name,registrationNumber,role,basePrice,setId,hometown,matches,runs,wickets\r\nSample Player,DEMO-001,Batsman,1000,'+(s.sets[0]?.id||'')+',Mumbai,24,786,0\r\n','text/csv')
 case 'import':return importPlayers(s)
 case 'page-back':case 'page-next':case 'hback':case 'hnext':page+=action.endsWith('back')?-1:1;return draw()
 case 'switch':return api().switchTournament(arg)
 case 'new':return modal('Create tournament',field('Tournament name','name','','text','required')+check('Copy current registrations, franchises and settings','duplicate',false),'Create tournament',fd=>api().createTournament({name:fd.get('name').trim(),duplicate:fd.has('duplicate')}))
 case 'backup':return exportBackupWithMedia(s)
 case 'restore':return modal('Restore tournament backup',field('Backup file','file','','file','required accept=".json"')+'<p class="mg-wide">Restoring replaces the active tournament’s registrations, budgets, sale results, images and auction state. Save a backup first if you need to retain the current records.</p>','Restore backup',async fd=>{const data=JSON.parse(await fd.get('file').text());await restoreBackupWithMedia(data);notify('Backup restored.')})
 case 'reset':return modal('Reset demonstration','<p class="mg-wide">Restore the original fictional players, franchises and bids for the demonstration tournament?</p>','Reset demonstration',async()=>{await api().resetDemo();notify('Demonstration restored.')})
 case 'grant':return modal('Assign tournament access',field('Account email','email','','email','required')+selectField('Role','role',['viewer','operator','auctioneer','admin'],'viewer')+'<p class="mg-wide">Roles apply across this site. Administrators can manage members and restore tournament data.</p>','Assign role',async fd=>{await api().grant(fd.get('email'),fd.get('role'));draw();notify('Access updated.')})
 case 'printSquads':return printSheet(s,'Franchise squads',squads(s))
 case 'printReport':{const [headers,rows]=reportData(s,report);return printSheet(s,report,table(headers,rows.map(r=>r.map(escape))))}
 case 'csv':case 'xlsx':{const [headers,rows]=reportData(s,report),X=await spreadsheet();const sheet=X.utils.aoa_to_sheet([headers,...rows]);if(action==='csv'){const safe=rows.map(row=>row.map(v=>typeof v==='string' && /^\s*[=+@-]/.test(v)?"'"+v:v));return download(report+'.csv','\ufeff'+X.utils.sheet_to_csv(X.utils.aoa_to_sheet([headers,...safe])),'text/csv;charset=utf-8')}
 const wb=X.utils.book_new();X.utils.book_append_sheet(wb,sheet,'Report');wb.Props={Title:report,Subject:s.tournament.name,CreatedDate:new Date()};return X.writeFile(wb,report+'.xlsx')}
 }
}
function draw(){
 const {key,s,root}=ctx,t=s.tournament
 const controls={players:button('Import template','template')+button('Import players','import')+button('Bulk categorize','bulkCategorize')+button('Add player','player','',true),teams:button('Retain player','retain')+button('Add franchise','team','',true),sets:button('Auto-assign by role','assignRoles')+button('Create set','set','',true),tournaments:button('Create tournament','new','',true),squads:button('Print squads','printSquads')}
 const health='<section class="mg-panel"><h2>Pre-auction system health check</h2><div class="mg-health-grid"><div class="mg-health-item"><span>Database & State</span>'+badge('active')+'</div><div class="mg-health-item"><span>Franchises ('+s.teams.length+')</span>'+badge(s.teams.length>=2?'active':'unsold')+'</div><div class="mg-health-item"><span>Auction Sets ('+s.sets.length+')</span>'+badge(s.sets.length>=1?'active':'unsold')+'</div><div class="mg-health-item"><span>Players ('+s.players.length+')</span>'+badge(s.players.length>=1?'active':'unsold')+'</div></div></section>'
 const body={dashboard:()=>dashboard(s),tournaments:()=>'<div class="mg-panel" id="mg-rooms">Loading tournaments…</div>',players:()=>playerSection(s,key),teams:()=>teams(s),sets:()=>sets(s),studio:()=>studio(s),sold:()=>playerSection(s,key),unsold:()=>playerSection(s,key),squads:()=>squads(s),history:()=>history(s),reports:()=>reportScreen(s),settings:()=>settings(s),backup:()=>health+'<div class="mg-columns"><section class="mg-panel"><h2>Save a backup</h2><p>Download the current tournament, including player photos, team logos, squads, bids, rules and presentation settings.</p>'+button('Download backup','backup','',true)+'</section><section class="mg-panel"><h2>Recover a tournament</h2><p>Restore the active tournament (including bundled player photos and logos) from a JSON backup.</p>'+button('Restore backup','restore')+'</section></div>'+(api().id==='demo'?'<section class="mg-panel"><h2>Demonstration tournament</h2><p>Return the practice auction to its initial state.</p>'+button('Reset demonstration','reset')+'</section>':'')}
 root.innerHTML='<section class="mg"><header class="mg-head"><div><p class="mg-kicker">'+escape(t.shortName||t.name)+' / '+escape(t.season)+'</p><h1>'+escape(sections[key])+'</h1><p>'+escape(descriptions[key])+'</p></div><div class="mg-actions">'+(controls[key]||'')+'</div></header>'+body[key]()+'</section>'
 root.onclick=async e=>{const b=e.target.closest('[data-action]');if(!b||b.disabled)return;b.disabled=true;try{await handle(b.dataset.action,b.dataset.arg,s)}catch(err){notify(err.message || 'Action failed.')}finally{b.disabled=false}}
 root.oninput=e=>{if(e.target.dataset.filter==='search'){filter.search=e.target.value;page=0;root.querySelector('#mg-list').innerHTML=playerRows(s,key)}}
 root.onchange=e=>{const k=e.target.dataset.filter;if(!k || k==='search')return;filter[k]=e.target.value;page=0;if(k==='report')report=e.target.value;draw()}
 if(key==='tournaments'){const target=root.querySelector('#mg-rooms');api().listTournaments().then(rooms=>{target.innerHTML=table(['Tournament','Access'],rooms.map(r=>[escape(r.name),r.id===api().id?badge('active'):button('Open tournament','switch',r.id)]))}).catch(e=>target.textContent=e.message)}
 if(key==='settings'&&api().role==='admin'){const target=root.querySelector('#mg-members');api().members().then(users=>{target.innerHTML=users.length?table(['Account','Role'],users.map(x=>[escape(x.email),escape(x.role)])):empty('No additional member roles assigned.')}).catch(e=>target.textContent=e.message)}
}
export function renderManage(section,state,container){
 if(!Object.hasOwn(sections,section))section='dashboard'
 if(section!==activeKey){activeKey=section;filter={};page=0}
 ctx={key:section,s:state,root:container};draw()
}
