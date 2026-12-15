import '/client.js';
import {nextBid,remaining,squad} from '/engine.mjs';
import {renderManage} from '/manage.js';
import {qrSvg} from '/qr.js';

const app=document.querySelector('#app');
const dialog=document.querySelector('#action-dialog');
const present=location.pathname.replace(/\/$/,'')==='/presentation'||new URLSearchParams(location.search).get('view')==='presentation';
const remote=location.pathname.replace(/\/$/,'')==='/remote'||new URLSearchParams(location.search).get('view')==='remote';
const nav={live:'Live auction',players:'Players',teams:'Franchises',dashboard:'Dashboard',tournaments:'Tournaments',sets:'Auction sets',studio:'Presentation studio',sold:'Sold players',unsold:'Unsold players',squads:'Team squads',history:'Auction history',reports:'Reports & exports',settings:'Settings',backup:'Backup & restore'};
const paths={
 brand:'M4 19 13 5h4L8 19zm8 0 9-14h3l-9 14z',
 live:'M2 12h4l3-7 5 14 3-7h5',monitor:'M3 4h18v13H3z M8 21h8m-4-4v4', chevron:'m6 9 6 6 6-6', users:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 7m1 4a4 4 0 0 1 3 4v2',
 shield:'M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6z',
 gavel:'m4 16 7-7m-8 8 3 3 7-7 M10 5l3-3 9 9-3 3z M12 21h10',
 undo:'M4 5v6h6M4 11c6-9 16-5 16 3a6 6 0 0 1-6 6',
 clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20m0-16v6l4 2',
 list:'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',pause:'M8 5v14m8-14v14', play:'m7 4 13 8-13 8z',full:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',plus:'M12 4v16M4 12h16',check:'m3 12 6 6L21 6',menu:'M3 6h18M3 12h18M3 18h18',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 stadium:'M2 8 12 4l10 4v9l-10 4-10-4zm0 0 10 4 10-4M12 12v9'};
const icon=(name,size=18)=>`<svg aria-hidden="true" class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${name==='brand'?'currentColor':'none'}" stroke="currentColor" stroke-width="${name==='brand'?0:1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const color=t=>/^#[\da-f]{3,8}$/i.test(t?.color)?t.color:'#4967ac';
const photoUrl=v=>/^(https?:\/\/|data:image\/(png|jpeg|webp);base64,|\/(?!\/))/.test(v||'')?safe(v):'';
const amount=v=>{const n=Number(v||0);if(state?.tournament?.currency==='points')return `${n.toLocaleString('en-IN')} pts`;if(n>=10000000){const c=n/10000000;return `₹${Number.isInteger(c)?c:c.toFixed(2).replace(/\.?0+$/,'')} Cr`;}if(n>=100000){const l=n/100000;return `₹${Number.isInteger(l)?l:l.toFixed(2).replace(/\.?0+$/,'')} L`;}return `₹${n.toLocaleString('en-IN')}`;};
const initial=n=>String(n||'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('');
const phaseNames={live:'Live bidding',revealed:'Player reveal',paused:'Paused',once:'Going once',twice:'Going twice',sold:'Sold',unsold:'Unsold',idle:'Standby'};
let state,selected='',remoteFilter='',remoteSearch='',busy=false,menu=false,timer,localRev=0,soundMuted=false,audioCtx=null,lastPhase='',lastBidCount=0,lastPlayerId='',lastAnimatedPlayerId='',lastAnimatedBidCount=-1,lastCoreKey='',lastAdTrigger='',adInit=false,lastAdLogo='',lastPresentScene='',lastPresentPlayer='',lastPresentPhase='';
function playCue(kind){
 if(soundMuted||state?.tournament?.sound===false)return;
 try{
  const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;
  if(!audioCtx)audioCtx=new Ctx();if(audioCtx.state==='suspended')audioCtx.resume();
  const now=audioCtx.currentTime;
  // Master warm broadcast low-pass filter so nothing sounds harsh or arcade-like
  const master=audioCtx.createBiquadFilter();
  master.type='lowpass';master.frequency.value=2400;
  master.connect(audioCtx.destination);

  const pad=(freq,dur,delay=0,type='triangle',gain=0.09,endFreq=null)=>{
   const o=audioCtx.createOscillator(),g=audioCtx.createGain();
   o.type=type;o.frequency.setValueAtTime(freq,now+delay);
   if(endFreq)o.frequency.exponentialRampToValueAtTime(endFreq,now+delay+dur);
   g.gain.setValueAtTime(0.0001,now+delay);
   g.gain.linearRampToValueAtTime(gain,now+delay+0.025);
   g.gain.exponentialRampToValueAtTime(0.0005,now+delay+dur);
   o.connect(g);g.connect(master);o.start(now+delay);o.stop(now+delay+dur+0.03);
  };
  const gavel=(delay=0,vol=0.28)=>{
   // Heavy wooden auctioneer mallet strike
   const buf=audioCtx.createBuffer(1,Math.floor(audioCtx.sampleRate*0.09),audioCtx.sampleRate);
   const data=buf.getChannelData(0);
   for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-i/(audioCtx.sampleRate*0.01));
   const src=audioCtx.createBufferSource();src.buffer=buf;
   const flt=audioCtx.createBiquadFilter();flt.type='bandpass';flt.frequency.value=680;flt.Q.value=1.8;
   const g=audioCtx.createGain();g.gain.setValueAtTime(vol,now+delay);g.gain.exponentialRampToValueAtTime(0.0008,now+delay+0.09);
   src.connect(flt);flt.connect(g);g.connect(master);src.start(now+delay);
   pad(125,0.12,delay,'sine',vol*0.85,52);
  };
  if(kind==='bid'){
   // Subtle, crisp broadcast bid tick
   pad(520,0.055,0,'sine',0.06,480);
  }else if(kind==='once'){
   pad(440,0.22,0,'sine',0.08);
  }else if(kind==='twice'){
   pad(440,0.16,0,'sine',0.08);
   pad(554.37,0.24,0.14,'sine',0.09);
  }else if(kind==='sold'){
   // Authoritative gavel strike + warm TV broadcast chord (D major)
   gavel(0,0.32);
   pad(146.83,0.75,0.12,'triangle',0.12); // D3
   pad(220.00,0.75,0.14,'sine',0.1);      // A3
   pad(293.66,0.75,0.16,'triangle',0.09); // D4
   pad(369.99,0.75,0.18,'sine',0.08);     // F#4
  }else if(kind==='unsold'){
   // Clean muted gavel tap + understated low studio tone
   gavel(0,0.18);
   pad(196.00,0.32,0.1,'sine',0.08,146.83);
  }else if(kind==='revealed'){
   // International TV broadcast graphic stinger
   pad(146.83,0.45,0,'sine',0.1);         // D3 sub
   pad(293.66,0.22,0.04,'triangle',0.07); // D4
   pad(440.00,0.38,0.12,'triangle',0.08); // A4
  }else if(kind==='whoosh'){
   // Broadcast transition whoosh (swept bandpass noise + soft sub)
   const dur=0.55,buf=audioCtx.createBuffer(1,Math.floor(audioCtx.sampleRate*dur),audioCtx.sampleRate);
   const data=buf.getChannelData(0);
   for(let i=0;i<data.length;i++){const t=i/data.length;data[i]=(Math.random()*2-1)*Math.sin(Math.PI*t);}
   const src=audioCtx.createBufferSource();src.buffer=buf;
   const flt=audioCtx.createBiquadFilter();flt.type='bandpass';flt.Q.value=1.6;
   flt.frequency.setValueAtTime(220,now);
   flt.frequency.exponentialRampToValueAtTime(1650,now+0.24);
   flt.frequency.exponentialRampToValueAtTime(280,now+dur);
   const g=audioCtx.createGain();g.gain.setValueAtTime(0.001,now);
   g.gain.linearRampToValueAtTime(0.22,now+0.2);
   g.gain.exponentialRampToValueAtTime(0.001,now+dur);
   src.connect(flt);flt.connect(g);g.connect(master);src.start(now);
   pad(110,0.3,0.12,'sine',0.08,60);
  }
 }catch{}
}
const current=()=>state.players.find(p=>p.id===state.live.playerId);
const activeSection=()=>nav[location.hash.slice(1)]?location.hash.slice(1):'live';
const link=(section,label=nav[section])=>`<a href="#${section}" class="${activeSection()===section?'selected':''}">${label}</a>`;
function mark(t){const logo=photoUrl(t?.logo);return logo?`<span class="crest crest-img" style="--team:${color(t)}"><img src="${logo}" alt="${safe(t?.name)}"></span>`:`<span class="crest" style="--team:${color(t)}">${safe(t?.shortName||initial(t?.name))}</span>`;}
function hplBatBallSvg(cls='hpl-bat-ball'){
 return `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="hplg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="50%" stop-color="#f8d568"/><stop offset="100%" stop-color="#c89228"/></linearGradient></defs><g transform="rotate(-34 32 32)"><rect x="27" y="6" width="10" height="30" rx="2.5" fill="url(#hplg)"/><rect x="30" y="36" width="4" height="16" rx="1.5" fill="#e2e8f0"/><rect x="29" y="50" width="6" height="4" rx="1.5" fill="#f8d568"/></g><circle cx="46" cy="20" r="8.5" fill="#dc2626" stroke="#fde68a" stroke-width="2"/><path d="M40.5 14.5c3.5 3 7.5 7 11 11" stroke="#fecaca" stroke-width="1.6" stroke-dasharray="2 2" fill="none"/></svg>`;
}
function brand(){return `<span class="hpl-emblem" style="gap:6px">${hplBatBallSvg('hpl-bat-ball')}<span class="wordmark" style="color:#f8d568">HPL</span></span>`;}
function header(){const dark=document.documentElement.dataset.uiTheme==='dark';return `<header class="top"><div class="bar"><a class="brand" href="#live" aria-label="PrimeDev home">${brand()}</a><span class="barline"></span><nav aria-label="Primary">${link('live')}${link('players')}${link('teams')}<button class="more ${!['live','teams','players'].includes(activeSection())?'selected':''}" data-ui="menu" aria-expanded="${menu}">Workspace ${icon('chevron',14)}</button></nav><div class="rightnav"><button class="textbtn" style="color:#c6cfdc" data-ui="remote" title="Pair Phone Remote (Q)">📱 Phone</button><button class="textbtn" style="color:#c6cfdc" data-ui="sound" title="Toggle sound">${soundMuted?'🔇 Muted':'🔊 Sound'}</button><button class="textbtn" style="color:#c6cfdc" data-ui="theme" title="Toggle light/dark mode">${dark?'☀️ Light':'🌙 Dark'}</button><span class="season">Season ${safe(state.tournament.season||'—')}</span><span class="avatar" title="Auction operator">AO</span><button class="mobile-menu" data-ui="menu" aria-label="Open navigation">${icon('menu')}</button></div></div>${menu?`<div class="menu" id="workspace-menu">${Object.keys(nav).map(k=>link(k)).join('')}</div>`:''}</header>`;}
function crestNumber(p){return String(Math.max(1,state.players.findIndex(x=>x.id===p?.id)+1)).padStart(3,'0');}
function roleStats(p){
 const role=(p.role||'').toLowerCase();
 const fields=role.includes('round')?[['Matches','matches'],['Runs','runs'],['Wickets','wickets'],['Economy','economy']]:role.includes('bowl')?[['Matches','matches'],['Wickets','wickets'],['Economy','economy'],['Best','best']]:role.includes('keep')?[['Matches','matches'],['Runs','runs'],['Catches','catches'],['Stumpings','stumpings']]:[['Matches','matches'],['Runs','runs'],['Average','average'],['Strike rate','strikeRate']];
 return fields.map(([label,key])=>`<div><strong>${safe(p.stats?.[key]??'—')}</strong><small>${label}</small></div>`).join('');
}
function board(p){
 if(!p)return '<div class="blank"><h2>Auction on standby</h2><p>Reveal a registered player to begin.</p></div>';
 const s=state.sets.find(s=>s.id===p.setId), words=p.name.trim().split(/\s+/),last=words.pop(), first=words.join(' ');
 const src=photoUrl(p.photo)||((p.name==='Aditya Kumar'&&p===state.players[0])?'/player.png':'');
 return `<div class="board"><div class="board-grid"></div><div class="board-top"><span class="lot">LOT ${crestNumber(p)}</span><span class="set-name">${safe(s?.name||'Player pool')}</span></div><div class="stripe"></div><div class="photo">${src?`<img src="${src}" alt="${safe(p.name)}">`: `<span class="jersey">${safe(initial(p.name))}</span>`}</div><div class="board-info"><p class="role"><i></i>${safe(p.role)}</p><h2>${first?`<span>${safe(first)}</span>`:''}<em class="name-gold">${safe(last)}</em></h2><p class="bio">${safe([p.battingStyle,p.hometown].filter(Boolean).join(' · '))}</p></div><div class="stats">${roleStats(p)}</div></div>`;
}
function bidBand(p){
 const b=state.live.bids.at(-1),t=state.teams.find(x=>x.id===(b?.teamId||p?.teamId));
 return `<div class="bidband"><div><div class="eyebrow">${state.live.phase==='sold'?'Sale price':b?'Current bid':'Base price'}</div><strong>${amount(b?.amount||p?.price||p?.basePrice)}</strong></div><div class="leader">${t?mark(t):''}<div><div class="eyebrow">${state.live.phase==='sold'?'Winning franchise':'Leading franchise'}</div><b>${safe(t?.name||'Awaiting first bid')}</b></div></div></div>`;
}
const action=(type,label,disabled=false,cls='')=>`<button class="btn ${cls}" data-action="${type}" ${disabled?'disabled':''}>${label}</button>`;
function eligibility(t){return t.id!==state.live.bids.at(-1)?.teamId&&remaining(state,t.id)>=nextBid(state)&&squad(state,t.id).length<t.maxSquad;}
function controls(p){
 const live=['live','once','twice'].includes(state.live.phase),b=state.live.bids.at(-1);
 const chosen=state.teams.find(x=>x.id===selected);
 return `<section class="panel controls"><div class="panelhead"><h2>${icon('gavel')}Bidding desk</h2><span class="keycap">B</span></div><div class="pad"><div class="fieldhead"><strong>Bidding franchise</strong><small>${state.teams.length} teams · 1–9</small></div><div class="teamgrid">${state.teams.map(t=>`<button class="team ${t.id===selected?'chosen':''}" data-team="${safe(t.id)}" ${(!live||!eligibility(t))?'disabled':''} title="${safe(t.name)} · ${amount(remaining(state,t.id))} left · ${squad(state,t.id).length}/${t.maxSquad}" aria-pressed="${t.id===selected}">${mark(t)}<span>${safe(t.name)}<small style="display:block;font-weight:500;color:var(--muted);font-size:.7rem">${amount(remaining(state,t.id))} · ${squad(state,t.id).length}/${t.maxSquad}</small></span></button>`).join('')}</div><div class="fieldhead"><label for="bid-amount">Bid amount</label><small id="bid-formatted">Min ${amount(nextBid(state))}</small></div><div class="bid-input"><span>${state.tournament.currency==='points'?'Pts':'₹'}</span><input id="bid-amount" type="number" step="1" min="${nextBid(state)}" value="${nextBid(state)}" ${!live?'disabled':''}></div><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:6px">${[['+5 L',500000],['+10 L',1000000],['+25 L',2500000],['+1 Cr',10000000]].map(([lbl,add])=>`<button type="button" class="btn" style="min-height:30px;padding:3px 4px;font-size:.76rem" data-bid-add="${add}" ${!live?'disabled':''}>${lbl}</button>`).join('')}</div>${action('bid',icon('gavel')+' Place bid',!live||!chosen||!eligibility(chosen),'primary full')}<div class="secondaryactions">${action('once','Going once',!live||!b)}${action('twice','Going twice',!live||!b)}${action('sold','Sold',!live||!b,'sold')}${action('unsold','Unsold',!live||!!b)}</div><div class="deskfoot">${action('undo',icon('undo',14)+' Undo',!live||!b,'textbtn')}${action('resetBids','Reset bids',!live||!b,'textbtn')}${state.live.phase==='paused'?action('resume',icon('play',14)+' Resume',false,'textbtn'):state.live.phase==='revealed'?action('start',icon('play',14)+' Start bidding',false,'textbtn'):live?action('pause',icon('pause',14)+' Pause',false,'textbtn'):action('next','Reveal next',false,'textbtn')}</div></div></section>`;
}
function bidHistory(){
 const rows=state.live.bids.slice(-5).reverse();
 return `<section class="panel"><div class="panelhead"><h2>${icon('clock')}Bid activity</h2><a href="#history">View history</a></div>${rows.length?`<div class="rows">${rows.map((b,i)=>{const t=state.teams.find(x=>x.id===b.teamId);return `<div class="row">${mark(t)}<div class="rowtext"><b>${safe(t?.name)}</b><small>${new Date(b.at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</small></div>${i===0?'<span class="tag">Latest</span>':''}<strong>${amount(b.amount)}</strong></div>`}).join('')}</div>`:'<p class="empty">Confirmed bids will appear here.</p>'}</section>`;
}
function hasPlayerPhoto(p){return Boolean(photoUrl(p?.photo)||(p?.name==='Aditya Kumar'&&p===state?.players?.[0]));}
function queue(){
 const pending=state.players.filter(x=>x.status==='pending'&&x.id!==state.live.playerId).sort((a,b)=>(hasPlayerPhoto(b)?1:0)-(hasPlayerPhoto(a)?1:0));
 const nextWithPhoto=pending.find(hasPlayerPhoto);
 return `<section class="panel"><div class="panelhead"><h2>${icon('list')}Up next (${pending.length})</h2>${nextWithPhoto?`<button class="btn" style="min-height:28px;padding:3px 10px;font-size:.75rem" data-reveal="${safe(nextWithPhoto.id)}">📷 Next w/ Photo</button>`:'<a href="#players">Player pool</a>'}</div><div class="rows">${pending.slice(0,5).map(p=>`<div class="row"><span class="playericon">${safe(initial(p.name))}</span><div class="rowtext"><b>${hasPlayerPhoto(p)?'📷 ':''}${safe(p.name)}</b><small>${safe(p.role)} · ${amount(p.basePrice)}</small></div><button class="btn" style="min-height:28px;padding:3px 9px;font-size:.75rem" data-reveal="${safe(p.id)}">Reveal</button></div>`).join('')||'<p class="empty">Player queue complete.</p>'}</div></section>`;
}
function room(){
 const p=current(),phase=state.live.phase,done=['sold','unsold','idle'].includes(phase);
 const adMode=state.tournament.adMode||'corner', adLogo=state.tournament.adLogo||'both', adDur=state.tournament.adDuration||'3';
 return `<div class="pagetop"><div><div class="kicker"><i></i>${safe(state.tournament.name)}</div><h1>Auction control room</h1></div><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn ${adMode!=='off'&&adMode!=='corner'?'primary':''}" data-ui="toggle-ad">📢 Ad: ${safe(adMode)} <span class="keycap">V</span></button><button class="btn" data-ui="remote">📱 Phone remote <span class="keycap">Q</span></button><a class="btn" href="/remote" target="_blank" rel="noopener">Open remote</a><a class="btn presentation-link" href="/presentation" target="_blank" rel="noopener">${icon('monitor')}Open presentation <span class="keycap">O</span></a></div></div><div class="room-grid"><div class="player-col"><section class="panel player-panel"><div class="panelhead"><h2>${icon('users')}Player on the block</h2><span class="status ${safe(phase)}"><i></i>${safe(phaseNames[phase]||phase)}</span></div>${board(p)}${bidBand(p)}</section><div class="playerfoot"><span>Base price <b>${amount(p?.basePrice)}</b></span><div>${done?action('next','Reveal next player',false,'textbtn'):action('skip','Skip player',!!state.live.bids.length,'textbtn')}</div></div><div class="panel" style="margin-top:12px;padding:12px 16px"><div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><b style="font-size:.82rem;margin-right:4px">Logo:</b>${[['primenet','PrimeNet'],['hpl','HPL'],['both','Both'],['none','None']].map(([k,l])=>`<button class="btn ${adLogo===k?'primary':''}" style="min-height:28px;padding:3px 10px;font-size:.78rem" data-ad-logo="${k}">${l}</button>`).join('')}</div><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><b style="font-size:.82rem;margin-right:4px">Play Ad:</b>${[['coin-flip','Coin Flip'],['headline','News Headline'],['stinger','Transition'],['spotlight','Spotlight'],['ribbon','Side Ribbon'],['pulse-burst','Pulse Burst']].map(([k,l])=>`<button class="btn" style="min-height:28px;padding:3px 10px;font-size:.78rem" data-ad-mode="${k}">${l}</button>`).join('')}</div></div></div></div>${controls(p)}${bidHistory()}${queue()}</div><div class="shortcut-bar" aria-label="Keyboard shortcuts"><span><kbd>1–9</kbd> / <kbd>← →</kbd> Team</span><span><kbd>B</kbd> Bid box</span><span><kbd>+</kbd>/<kbd>-</kbd> Adjust</span><span><kbd>P</kbd> / <kbd>Enter</kbd> Place bid</span><span><kbd>A</kbd> Start</span><span><kbd>G</kbd> Going 1×</span><span><kbd>H</kbd> Going 2×</span><span><kbd>S</kbd> Sold</span><span><kbd>U</kbd> Unsold</span><span><kbd>K</kbd> Skip</span><span><kbd>Z</kbd> Undo</span><span><kbd>X</kbd> Reset</span><span><kbd>N</kbd> Next</span><span><kbd>Space</kbd> Pause</span><span><kbd>V</kbd> Cycle Ad</span><span><kbd>O</kbd> Screen</span><span><kbd>Q</kbd> Phone</span><span><kbd>M</kbd> Mute</span><span><kbd>?</kbd> All keys</span></div>`;
}
function brandLogosHtml(extraCls=''){
 const adLogo=state.tournament.adLogo||'both';
 if(adLogo==='none')return '';
 const sLogo=photoUrl(state.tournament.sponsorLogo)||'/primenet-sponsor.png';
 const hpl=`<span class="hpl-emblem ${extraCls}">${hplBatBallSvg('hpl-bat-ball')}<span class="hpl-text-logo">HPL</span></span>`;
 const pn=`<img class="sponsor-logo-3d ${extraCls}" src="${sLogo}" alt="PrimeNet">`;
 if(adLogo==='hpl')return hpl;
 if(adLogo==='primenet')return pn;
 return `<span class="logo-duo">${hpl}${pn}</span>`;
}
function adOverlayHtml(autoTransition,transitionLabel='',playManual=false){
 const adMode=state.tournament.adMode||'off';
 const adLogo=state.tournament.adLogo||'both';
 // Auto screen/player/bid-start transition (frosted glass wipe)
 if(autoTransition){
  const caption=transitionLabel?`<div class="ad-transition-caption">${safe(transitionLabel)}</div>`:'';
  if(adLogo!=='none'||caption)return `<div class="ad-overlay-stinger"><div class="ad-stinger-inner">${brandLogosHtml('ad-logo-hero')}${caption}</div></div>`;
 }
 if(!playManual||adLogo==='none')return '';
 if(adMode==='stinger')return `<div class="ad-overlay-stinger"><div class="ad-stinger-inner">${brandLogosHtml('ad-logo-hero')}</div></div>`;
 if(adMode==='coin-flip')return `<div class="ad-overlay-coin">${brandLogosHtml('ad-logo-hero')}</div>`;
 if(adMode==='headline')return `<div class="ad-overlay-headline"><div class="ad-headline-track">${brandLogosHtml('ad-logo-strip')}${brandLogosHtml('ad-logo-strip')}${brandLogosHtml('ad-logo-strip')}</div></div>`;
 if(adMode==='spotlight')return `<div class="ad-overlay-spotlight"><div class="ad-spotlight-beam"></div>${brandLogosHtml('ad-logo-hero')}</div>`;
 if(adMode==='ribbon')return `<div class="ad-overlay-ribbon">${brandLogosHtml('ad-logo-strip')}</div>`;
 if(adMode==='pulse-burst')return `<div class="ad-overlay-burst"><span class="ad-burst-ring"></span><span class="ad-burst-ring r2"></span>${brandLogosHtml('ad-logo-hero')}</div>`;
 return '';
}
function presentationThemeKey(){
 const t=(state.tournament.theme||'').toLowerCase();
 if(t.includes('black'))return 'black';
 if(t.includes('stadium'))return 'stadium';
 if(t.includes('minimal'))return 'minimal';
 if(t.includes('franchise'))return 'franchise';
 return 'royal';
}
function presentation(){
 const p=current(),scene=state.live.scene,phase=state.live.phase,title=state.tournament.name;
 const b=state.live.bids.at(-1),t=state.teams.find(x=>x.id===(b?.teamId||p?.teamId));
 const themeKey=presentationThemeKey();
 const roleIntro=state.tournament.activeRoleIntro||'';
 const roleMatches=Boolean(roleIntro&&p&&p.role===roleIntro);
 const roleTitle=roleMatches?({Batsman:'Batsmen',Bowler:'Bowlers','All-rounder':'All-rounders',Wicketkeeper:'Wicketkeepers'}[roleIntro]||roleIntro):'';
 const setObj=p?state.sets.find(s=>s.id===p.setId):null;
 const setPlayers=roleMatches?state.players.filter(x=>x.role===roleIntro):(setObj?state.players.filter(x=>x.setId===setObj.id):[]);
 const setPos=p&&setPlayers.length?`${String(Math.max(1,setPlayers.findIndex(x=>x.id===p.id)+1)).padStart(2,'0')} OF ${String(setPlayers.length).padStart(2,'0')}`:'';
 const tLogo=state.tournament.showLogo!==false&&photoUrl(state.tournament.logo)?`<img class="tlogo" src="${photoUrl(state.tournament.logo)}" alt="${safe(title)}">`:'';
 let body='';
 const raysStyle=`style="animation-delay:-${((performance.now()/1000)%48).toFixed(3)}s"`;
 const sceneMode=['welcome','rules','break','intermission','completed','set','teams','purses','squads'].includes(scene);
 let isNewPlayer=false;
 if(sceneMode||!p){
  const activeScene=sceneMode?scene:'welcome';
  const roleIntro=state.tournament.activeRoleIntro||'';
  const roleTitle={Batsman:'Batsmen',Bowler:'Bowlers','All-rounder':'All-rounders',Wicketkeeper:'Wicketkeepers'}[roleIntro]||roleIntro;
  const labels={welcome:title,rules:'Auction rules',break:'Auction intermission',intermission:'Auction intermission',completed:'Auction completed',set:roleTitle||(setObj?setObj.name:'Auction set'),teams:'Participating franchises',purses:'Franchise purse overview',squads:'Team squad showcase'};
  let inner='';
  if(activeScene==='teams'){
   inner=`<div class="scene-cards">${state.teams.map(tm=>`<div class="scene-card">${mark(tm)}<div><strong>${safe(tm.name)}</strong><small>${safe([tm.owner?'Owner: '+tm.owner:'',tm.captain?'Capt: '+tm.captain:'',amount(tm.budget)+' purse'].filter(Boolean).join(' · '))}</small></div></div>`).join('')}</div>`;
  }else if(activeScene==='purses'){
   inner=`<div class="scene-purses-grid">${state.teams.map(tm=>{const rem=remaining(state,tm.id),used=tm.budget-rem,pct=Math.min(100,Math.round((rem/Math.max(1,tm.budget))*100)),cnt=squad(state,tm.id).length;return `<div class="scene-purse-card" style="--club:${color(tm)}"><div class="scene-purse-top">${mark(tm)}<div><strong>${safe(tm.name)}</strong><small>${cnt} / ${tm.maxSquad} Players · ${tm.maxSquad-cnt} Slots Left</small></div></div><div class="scene-purse-val">${amount(rem)}</div><div class="scene-purse-bar"><span style="width:${pct}%"></span></div><div class="scene-purse-meta"><span>Spent: <b>${amount(used)}</b></span><span>Total: <b>${amount(tm.budget)}</b></span></div></div>`;}).join('')}</div>`;
  }else if(activeScene==='squads'){
   inner=`<div class="scene-squad-grid">${state.teams.map(tm=>{const sq=squad(state,tm.id);return `<div class="scene-squad-card" style="--club:${color(tm)}"><div class="scene-squad-head">${mark(tm)}<div><strong>${safe(tm.name)}</strong><small>${sq.length}/${tm.maxSquad} Signed · ${amount(remaining(state,tm.id))} Left</small></div></div>${sq.length?`<div class="scene-squad-players">${sq.map(x=>`<span><b>${safe(x.name)}</b><em>${amount(x.price)}</em></span>`).join('')}</div>`:`<p class="scene-squad-empty">No players signed yet</p>`}</div>`;}).join('')}</div>`;
  }else if(activeScene==='rules'){
   inner=`<p style="max-width:900px;line-height:1.5;margin-bottom:16px">${safe(state.tournament.rules||'Bidding starts at each player’s base price. Every sale is final once confirmed by the auctioneer.')}</p><div class="scene-cards"><div class="scene-card"><div><strong>Default purse</strong><small>${amount(state.tournament.defaultBudget)}</small></div></div><div class="scene-card"><div><strong>Squad size</strong><small>${state.tournament.minSquad} – ${state.tournament.maxSquad} players</small></div></div><div class="scene-card"><div><strong>Reserve / slot</strong><small>${amount(state.tournament.reservePerSlot)}</small></div></div></div>`;
  }else if(activeScene==='completed'){
   const sold=state.players.filter(x=>x.status==='sold');
   const top=[...sold].sort((a,b)=>b.price-a.price)[0];
   const totalSpend=sold.reduce((sum,x)=>sum+x.price,0);
   inner=`<div class="scene-cards"><div class="scene-card"><div><strong>${sold.length} Sold · ${state.players.filter(x=>x.status==='unsold').length} Unsold</strong><small>Out of ${state.players.length} registered players</small></div></div><div class="scene-card"><div><strong>${amount(totalSpend)}</strong><small>Total auction spending</small></div></div>${top?`<div class="scene-card"><div><strong>${safe(top.name)} (${amount(top.price)})</strong><small>Most expensive player · ${safe(state.teams.find(x=>x.id===top.teamId)?.name||'')}</small></div></div>`:''}</div>`;
  }else if(activeScene==='set'&&(roleIntro||setObj)){
   const cnt=roleIntro?state.players.filter(x=>x.role===roleIntro).length:setPlayers.length;
   inner=`<p style="font-size:clamp(1.2rem,2.4vw,2.6rem);color:#f8d568;font-family:var(--sport);font-weight:700">${cnt} PLAYERS IN THIS ${roleIntro?'ROLE':'SET'}</p>`;
  }else{
   inner=`<p style="font-size:clamp(1.1rem,2vw,2.2rem);color:#dbeafe;margin-bottom:22px">${safe([state.tournament.season,state.tournament.venue,state.tournament.organizer].filter(Boolean).join('  •  '))}</p>${brandLogosHtml()}`;
  }
  body=`<div class="broadcast-stage anim-reveal"><div class="broadcast-rays" ${raysStyle}></div><div class="broadcast-top-meta"><span></span><div style="display:flex;align-items:center;gap:14px">${tLogo}</div></div><div class="scene${['squads','purses'].includes(activeScene)?' scene-compact':activeScene==='welcome'?' scene-welcome':''}" style="background:transparent"><h1>${safe(labels[activeScene]||title)}</h1><div>${inner}</div></div></div>`;
 }else{
  const words=p.name.trim().split(/\s+/),last=words.pop(),first=words.join(' ');
  const src=photoUrl(p.photo)||((p.name==='Aditya Kumar'&&p===state.players[0])?'/player.png':'');
  const priceLabel=phase==='sold'?'SOLD PRICE':b?'CURRENT BID':'BASE PRICE';
  const priceVal=b?.amount||p.price||p.basePrice;
  isNewPlayer=p.id!==lastAnimatedPlayerId;
  if(isNewPlayer){lastAnimatedPlayerId=p.id;lastAnimatedBidCount=state.live.bids.length;}
  const bidJustPlaced=state.live.bids.length>lastAnimatedBidCount;
  if(bidJustPlaced)lastAnimatedBidCount=state.live.bids.length;
  const stageAnim=phase==='sold'?'anim-sold':phase==='unsold'?'anim-unsold':['once','twice'].includes(phase)?'anim-going':isNewPlayer?'anim-reveal':'';
  const verdict=phase==='sold'?`<div class="sold-seal"><span>SOLD</span></div>`:phase==='unsold'?`<div class="unsold-seal">UNSOLD</div>`:phase==='once'?`<div class="going-banner">GOING ONCE!</div>`:phase==='twice'?`<div class="going-banner">GOING TWICE!</div>`:'';
  const teamBadge=t?`<div class="franchise-badge">${photoUrl(t.logo)?`<img src="${photoUrl(t.logo)}" alt="${safe(t.name)}">`:mark(t)}<div class="franchise-badge-text"><small>${phase==='sold'?'Winning franchise':'Leading franchise'}</small><strong>${safe(t.name)}</strong></div></div>`:'';
  body=`<div class="broadcast-stage ${stageAnim}"${state.tournament.backgroundImage?` style="background-image:linear-gradient(rgba(4,14,56,.82),rgba(4,14,56,.88)),url('${photoUrl(state.tournament.backgroundImage)}');background-size:cover"`:''}><div class="broadcast-rays" ${raysStyle}></div><div class="broadcast-top-meta"><span class="broadcast-set-pill">${safe(roleTitle||setObj?.name||'Player pool')}${setPos?` — PLAYER ${setPos}`:''}</span><div style="display:flex;align-items:center;gap:14px">${tLogo}</div></div><div class="broadcast-grid"><div class="broadcast-left"><div class="portrait-card"><div class="portrait-halo">${src?`<img src="${src}" alt="${safe(p.name)}">`:`<span class="portrait-initials">${safe(initial(p.name))}</span>`}</div><div class="price-plaque"><div class="price-plaque-label">${priceLabel}</div><div class="price-plaque-value${bidJustPlaced?' anim-bid-pop':''}">${amount(priceVal)}</div></div></div></div><div class="broadcast-right"><div class="broadcast-lot-tag">LOT #${crestNumber(p)} &nbsp;•&nbsp; ${safe(p.category||'PLAYER')}</div><h1 class="broadcast-player-name">${first?`${safe(first)}`:''}<span>${safe(last)}</span></h1><div class="broadcast-gold-rule"></div><div class="broadcast-attr-grid"><div class="broadcast-attr-card"><small>PLAYING ROLE</small><strong>${safe(p.role||'—')}</strong></div><div class="broadcast-attr-card"><small>BATTING STYLE</small><strong>${safe(p.battingStyle||'—')}</strong></div><div class="broadcast-attr-card"><small>BOWLING STYLE</small><strong>${safe(p.bowlingStyle||'—')}</strong></div></div><div class="broadcast-verdict-row">${verdict}${teamBadge}</div></div></div></div>`;
 }
 const fixedCornerPrimeNet=`<img class="sponsor-logo-3d" src="${photoUrl(state.tournament.sponsorLogo)||'/primenet-sponsor.png'}" alt="PrimeNet">`;
 const topLeftHpl=`<div class="broadcast-hpl-corner">${hplBatBallSvg('hpl-bat-ball')}<span class="hpl-text-logo">HPL</span></div>`;
 const ticker=state.tournament.showTicker?`<div class="broadcast-ticker-bar">${safe(title)} &nbsp;•&nbsp; ${state.players.filter(x=>x.status==='sold').length} SOLD &nbsp;•&nbsp; ${state.players.filter(x=>x.status==='unsold').length} UNSOLD &nbsp;•&nbsp; ${state.players.filter(x=>x.status==='pending').length} REMAINING</div>`:'';
 return `<div class="broadcast${state.tournament.animations!==false?' motion':''}" data-theme="${themeKey}" style="${t?`--franchise:${color(t)};`:''}${state.tournament.accentColor?`--b-accent:${safe(state.tournament.accentColor)};`:''}"><div class="broadcastbar broadcastbar-3col">${topLeftHpl}<span class="broadcast-league-title">${safe(title)}</span><div style="display:flex;align-items:center;justify-content:flex-end;gap:12px"><span class="offline">Reconnecting…</span>${fixedCornerPrimeNet}</div></div><div class="broadcastbody">${body}</div>${ticker}<div class="broadcastfoot"><b data-phase="${safe(phase)}">${safe(phaseNames[phase]||phase)}</b><span>${safe(state.tournament.season||'2026')} &nbsp; • &nbsp; Dhenkanal Autonomous College</span></div></div>`;
}
function remoteScreen(){
 const p=current(),phase=state.live.phase,live=['live','once','twice'].includes(phase),b=state.live.bids.at(-1);
 const leadTeam=state.teams.find(x=>x.id===(b?.teamId||p?.teamId));
 const chosen=state.teams.find(x=>x.id===selected);
 const minBid=nextBid(state);
 const done=['sold','unsold','idle'].includes(phase);
 const scenes=[['live','Live'],['welcome','Welcome'],['purses','Purses'],['squads','Squads'],['break','Break'],['completed','Summary']];
 const adMode=state.tournament.adMode||'corner', adLogo=state.tournament.adLogo||'both', adDur=state.tournament.adDuration||'3';
 return `<div class="remote-wrap">
  <header class="remote-head">
   <div class="brand">${brand()}</div>
   <span class="remote-pill">${safe(state.tournament.shortName||state.tournament.name)}</span>
  </header>
  <section class="remote-card">
   <div class="remote-card-top">
    <span class="status ${safe(phase)}"><i></i>${safe(phaseNames[phase]||phase)}</span>
    <span class="remote-lot">${p?`LOT ${crestNumber(p)} · ${safe(p.role)}`:'STANDBY'}</span>
   </div>
   <h1 class="remote-player">${p?safe(p.name):'No player on block'}</h1>
   <div class="remote-price-row">
    <div><small>${phase==='sold'?'SOLD PRICE':b?'CURRENT BID':'BASE PRICE'}</small><strong>${p?amount(b?.amount||p.price||p.basePrice):'—'}</strong></div>
    <div><small>${phase==='sold'?'WINNER':'LEADING'}</small><b>${safe(leadTeam?.name||'Awaiting bid')}</b></div>
   </div>
  </section>
  <section class="remote-card">
   <div class="remote-sec-head"><strong>Select Franchise</strong><small>Next min: ${amount(minBid)}</small></div>
   <div class="remote-teams">
    ${state.teams.map(t=>`<button class="remote-team ${t.id===selected?'chosen':''}" data-team="${safe(t.id)}" ${(!live||!eligibility(t))?'disabled':''}>${mark(t)}<div><b>${safe(t.shortName||t.name)}</b><small>${amount(remaining(state,t.id))} · ${squad(state,t.id).length}/${t.maxSquad}</small></div></button>`).join('')}
   </div>
   <div class="remote-bid-bar">
    <button class="btn" data-ui="bid-dec" ${!live?'disabled':''}>−</button>
    <input id="bid-amount" type="number" step="1" min="${minBid}" value="${minBid}" ${!live?'disabled':''}>
    <button class="btn" data-ui="bid-inc" ${!live?'disabled':''}>+</button>
   </div>
   <div class="remote-scenes" style="grid-template-columns:repeat(4,1fr)">
    ${[['+5 L',500000],['+10 L',1000000],['+25 L',2500000],['+1 Cr',10000000]].map(([lbl,add])=>`<button type="button" class="btn" data-bid-add="${add}" ${!live?'disabled':''}>${lbl}</button>`).join('')}
   </div>
   ${action('bid',`PLACE BID · ${amount(minBid)}`,!live||!chosen||!eligibility(chosen),'primary remote-big-btn')}
  </section>
  <section class="remote-card">
   <div class="remote-sec-head"><strong>Auctioneer Controls</strong></div>
   <div class="remote-actions">
    ${phase==='revealed'?action('start','Start Bidding',false,'primary'):phase==='paused'?action('resume','Resume',false,'primary'):action('pause','Pause',!live)}
    ${done?action('next','Reveal Next',false,'primary'):action('skip','Skip Player',!!b)}
    ${action('once','Going Once',!live||!b)}
    ${action('twice','Going Twice',!live||!b)}
    ${action('sold','SOLD',!live||!b,'sold')}
    ${action('unsold','UNSOLD',!live||!!b,'remote-unsold')}
    ${action('prev','Prev Player',['live','once','twice','paused'].includes(phase)&&!!b)}
    ${action('resetBids','Reset Bids',!live||!b)}
   </div>
  </section>
  <section class="remote-card">
   <div class="remote-sec-head"><strong>Ad &amp; Logo Overlay</strong><small>${safe(adMode)} · ${safe(adLogo)} · ${safe(adDur)}s</small></div>
   <div class="remote-scenes">
    ${[['primenet','PrimeNet'],['hpl','HPL Logo'],['both','Both Logos']].map(([k,l])=>`<button class="btn ${adLogo===k?'primary':''}" data-ad-logo="${k}">${l}</button>`).join('')}
   </div>
   <div class="remote-sec-head"><small>Duration (seconds)</small></div>
   <div class="remote-scenes" style="grid-template-columns:repeat(5,1fr)">
    ${['2','3','5','8'].map(sec=>`<button class="btn ${adDur===sec?'primary':''}" data-ad-dur="${sec}">${sec}s</button>`).join('')}<button class="btn ${adMode==='off'?'primary':''}" data-ad-off="1">No Ad</button>
   </div>
   <div class="remote-scenes">
    ${[['coin-flip','Coin Flip'],['headline','Headline'],['stinger','Transition'],['spotlight','Spotlight'],['ribbon','Side Ribbon'],['pulse-burst','Pulse Burst']].map(([k,l])=>`<button class="btn" data-ad-mode="${k}">${l}</button>`).join('')}
   </div>
  </section>
  <section class="remote-card">
   <div class="remote-sec-head"><strong>Presentation Screen</strong></div>
   <div class="remote-scenes">
    ${scenes.map(([sc,label])=>`<button class="btn ${state.live.scene===sc?'primary':''}" data-scene="${sc}">${label}</button>`).join('')}
   </div>
  </section>
  <section class="remote-card">
   <div class="remote-sec-head"><strong>Playing Role</strong><small>${remoteFilter?`<button class="textbtn" style="color:#93c5fd;padding:0;min-height:0" data-role-pick="">Show All</button>`:`${state.players.filter(x=>x.status==='pending').length} pending`}</small></div>
   <div class="remote-actions">
    ${[['Batsman','Batsman'],['Bowler','Bowler'],['All-rounder','All-rounder'],['Wicketkeeper','Wicketkeeper']].map(([r,label])=>{const cnt=state.players.filter(x=>x.status==='pending'&&x.role===r).length;const active=remoteFilter==='role:'+r;return `<button class="btn ${active?'primary':''}" data-role-pick="${r}">${label} (${cnt})</button>`;}).join('')}
   </div>
   ${remoteFilter.startsWith('role:')?`<button class="btn sold remote-big-btn" data-ui="start-role-auction">▶ Start ${safe(remoteFilter.slice(5))} Auction</button>`:''}
  </section>
 </div>`;
}
async function showRemoteModal(){
 try{
  const info=await window.api.lanInfo();
  const qr=qrSvg(info.url,200);
  dialog.innerHTML=`<form method="dialog"><h2>Phone Remote Control</h2><p style="margin:8px 0 12px;color:var(--muted);font-size:.9rem">Scan this QR code with your phone camera on the same Wi‑Fi network, or open the link below.</p><div style="display:grid;place-items:center;padding:12px;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:12px">${qr}</div><div style="background:#f1f5f9;color:#0f172a;padding:12px 14px;border-radius:8px;margin-bottom:12px"><div style="font-size:.75rem;font-weight:700;text-transform:uppercase;color:#475569">Phone Remote URL</div><div style="font-family:monospace;font-size:.86rem;word-break:break-all;margin:4px 0 8px">${safe(info.url)}</div><div style="font-size:.75rem;font-weight:700;text-transform:uppercase;color:#475569">6-Digit Pairing PIN</div><div style="font-size:1.6rem;font-weight:800;letter-spacing:.18em;color:#1d4ed8">${safe(info.pin)}</div></div><div style="display:flex;gap:8px;justify-content:flex-end"><a class="btn" href="/remote" target="_blank" rel="noopener">Open Remote</a><button type="button" class="btn" id="copy-remote-url">Copy URL</button><button class="btn primary" value="close" autofocus>Done</button></div></form>`;
  dialog.showModal();
  dialog.querySelector('#copy-remote-url').onclick=()=>{navigator.clipboard?.writeText(info.url);notice('Phone remote URL copied!')};
 }catch(err){notice(err.message||'Unable to load LAN info.');}
}
let swapTimer=null;
function renderAdLayer(autoTransition,transitionLabel='',playManual=false){
 let layer=document.querySelector('#ad-layer');
 if(!layer){layer=document.createElement('div');layer.id='ad-layer';document.body.appendChild(layer);}
 const dur=Number(state?.tournament?.adDuration||3);
 layer.style.setProperty('--ad-dur',(Number.isFinite(dur)&&dur>0?dur:3)+'s');
 layer.innerHTML='';
 void layer.offsetWidth;
 layer.innerHTML=adOverlayHtml(autoTransition,transitionLabel,playManual);
}
function render(){
 if(!state)return;
 if(present){
  const curScene=state.live.scene||'', curPid=state.live.playerId||'', curPhase=state.live.phase||'';
  const sceneChanged=lastPresentScene!==''&&curScene!==lastPresentScene;
  const playerChanged=lastPresentPlayer!==''&&curPid!==''&&curPid!==lastPresentPlayer;
  const bidStarted=lastPresentPhase==='revealed'&&curPhase==='live';
  const isSoldOrUnsold=['sold','unsold','once','twice'].includes(curPhase);
  const autoTransition=!isSoldOrUnsold&&(sceneChanged||playerChanged||bidStarted);
  const transitionLabel=bidStarted?'BIDDING STARTS':'';
  lastPresentScene=curScene; lastPresentPlayer=curPid; lastPresentPhase=curPhase;
  const coreKey=JSON.stringify([state.live,state.tournament.theme,state.tournament.accentColor,state.tournament.showTicker,state.tournament.showLogo,state.tournament.animations,state.tournament.name,state.tournament.season]);
  const curAdTrigger=state.tournament.adTrigger||'', curAdLogo=state.tournament.adLogo||'both';
  if(!adInit){adInit=true;lastAdTrigger=curAdTrigger;}
  const triggerChanged=curAdTrigger!==''&&curAdTrigger!==lastAdTrigger;
  lastAdLogo=curAdLogo;
  if(isSoldOrUnsold&&!sceneChanged){
   clearTimeout(swapTimer);
   const layer=document.querySelector('#ad-layer');
   if(layer)layer.innerHTML='';
   if(coreKey!==lastCoreKey){app.innerHTML=presentation();lastCoreKey=coreKey;}
   return;
  }
  if(autoTransition){
   playCue('whoosh');
   renderAdLayer(true,transitionLabel,false);
   if(coreKey!==lastCoreKey){
    clearTimeout(swapTimer);
    const durMs=Math.round((Number(state?.tournament?.adDuration||3)||3)*1000);
    swapTimer=setTimeout(()=>{app.innerHTML=presentation();lastCoreKey=coreKey;},Math.round(durMs*0.55));
   }
   return;
  }
  if(coreKey!==lastCoreKey){clearTimeout(swapTimer);app.innerHTML=presentation();lastCoreKey=coreKey;}
  if(triggerChanged){
   lastAdTrigger=curAdTrigger;
   renderAdLayer(false,'',true);
  }
  return;
 }
 if(remote){app.innerHTML=remoteScreen();return;}
 const section=activeSection(),main=document.querySelector('#content');
 if(section!=='live'&&main?.dataset.section===section&&dialog.open)return;
 app.innerHTML=header()+'<main id="content" class="page"></main>';
 const container=document.querySelector('#content');container.dataset.section=section;
 if(section==='live')container.innerHTML=room();else renderManage(section,state,container);
}
function notice(msg){const box=document.querySelector('#notice');box.textContent=msg;box.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>box.classList.remove('show'),4000);}
function confirmAction(title,description,label){return new Promise(resolve=>{
 dialog.innerHTML=`<form method="dialog"><h2>${safe(title)}</h2><p>${safe(description)}</p><div><button value="cancel" class="btn" autofocus>Cancel</button><button class="btn primary" value="confirm">${safe(label)}</button></div></form>`;
 dialog.returnValue='';dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true});dialog.showModal();
});}
async function run(type,extra={}){
 if(busy)return;
 const activeBidding=['live','once','twice','paused'].includes(state?.live?.phase)&&!!state?.live?.bids?.length;
 if(remote&&remoteFilter&&type==='prev'&&!activeBidding){
  if(remoteFilter.startsWith('role:'))extra.role=remoteFilter.slice(5);
  else if(remoteFilter.startsWith('set:'))extra.setId=remoteFilter.slice(4);
  else if(remoteFilter.startsWith('cat:'))extra.category=remoteFilter.slice(4);
 }else if(remote&&remoteFilter&&type==='next'){
  const ordered=state.sets.flatMap(set=>state.players.filter(p=>p.setId===set.id));
  const idx=ordered.findIndex(p=>p.id===state.live.playerId);
  const match=p=>p.status==='pending'&&p.id!==state.live.playerId&&(
   remoteFilter.startsWith('role:')?p.role===remoteFilter.slice(5):
   remoteFilter.startsWith('set:')?p.setId===remoteFilter.slice(4):
   remoteFilter.startsWith('cat:')?p.category===remoteFilter.slice(4):true
  );
  const list=[...ordered.slice(idx+1),...ordered.slice(0,idx+1)];
  const pick=list.find(match);
  if(!pick){notice('No pending players in selected role/set.');return;}
  type='reveal';
  extra={playerId:pick.id};
 }
 const command={type,...extra};
 if(type==='bid'){const field=document.querySelector('#bid-amount');if(!field.reportValidity())return;command.teamId=selected;command.amount=Number(field.value);}
 if(['sold','unsold','skip','resetBids'].includes(type)){
 const b=state.live.bids.at(-1),team=state.teams.find(t=>t.id===b?.teamId);
 const desc=type==='sold'?`${current().name} to ${team?.name} for ${amount(b.amount)}.`:type==='unsold'?`Move ${current().name} to the unsold pool?`:type==='resetBids'?`Clear all bids for ${current().name}?`:`Return ${current().name} to the player queue?`;
 const revision=state.version;if(!await confirmAction(type==='sold'?'Confirm sale':type==='unsold'?'Mark player unsold':type==='resetBids'?'Reset current bidding':'Skip this player',desc,'Confirm'))return;
 if(state.version!==revision){notice('The auction changed. Review the latest bid.');return;}
 }
 busy=true;
 try{const result=await window.api.act(command);if(result?.live)state=result;else state=await window.api.load();selected='';checkAudioCues();render();notice(type==='bid'?'Bid confirmed':'Auction updated');}
 catch(err){notice(err.message||'Action could not be completed.');}
 finally{busy=false;}
}
function checkAudioCues(){
 if(!state?.live)return;
 const ph=state.live.phase, bc=state.live.bids.length, pid=state.live.playerId||'';
 if(pid && pid!==lastPlayerId){
  playCue('revealed');
  lastPlayerId=pid;
  lastPhase=ph;
  lastBidCount=bc;
  return;
 }
 if(ph!==lastPhase){
  if(['sold','unsold','once','twice','revealed'].includes(ph))playCue(ph);
  lastPhase=ph;
 }else if(bc>lastBidCount){playCue('bid');}
 lastBidCount=bc;
}
app.addEventListener('click',event=>{
 const a=event.target.closest('a');if(a&&menu){menu=false;if(location.hash===a.hash)render();}
 const b=event.target.closest('button');if(!b||b.disabled)return;
 if(b.dataset.ui==='menu'){menu=!menu;render();return;}
 if(b.dataset.ui==='remote'){showRemoteModal();return;}
 if(b.dataset.ui==='toggle-ad'){
  const order=['coin-flip','headline','stinger','off'];
  const cur=state.tournament.adMode||'off';
  const next=order[(order.indexOf(cur)+1)%order.length];
  run('settings',{settings:{adMode:next}});
  return;
 }
 if(b.dataset.adLogo){run('settings',{settings:{adLogo:b.dataset.adLogo}});return;}
 if(b.dataset.adDur){run('settings',{settings:{adDuration:b.dataset.adDur}});return;}
 if(b.dataset.adOff){run('settings',{settings:{adMode:'off'}});return;}
 if(b.dataset.adMode){run('settings',{settings:{adMode:b.dataset.adMode,adTrigger:String(Date.now())}});return;}
 if('rolePick' in b.dataset){
  const r=b.dataset.rolePick;
  remoteFilter=r?'role:'+r:'';
  (async()=>{
   await run('settings',{settings:{activeRoleIntro:r||''}});
   if(r)await run('scene',{scene:'set'});
   else await run('scene',{scene:'live'});
  })();
  return;
 }
 if(b.dataset.ui==='start-role-auction'){
  (async()=>{
   await run('next');
   if(state.live.scene!=='live')await run('scene',{scene:'live'});
  })();
  return;
 }
 if(b.dataset.ui==='reveal-cat'){run('next');return;}
 if(b.dataset.bidAdd){
  const f=document.querySelector('#bid-amount');if(!f||f.disabled)return;
  const minVal=nextBid(state);
  const nextVal=Math.max(minVal,Number(f.value||minVal)+Number(b.dataset.bidAdd));
  f.value=String(nextVal);
  const bidBtn=app.querySelector('.remote-big-btn[data-action="bid"]');
  if(bidBtn)bidBtn.textContent=`PLACE BID · ${amount(nextVal)}`;
  const fmt=document.querySelector('#bid-formatted');
  if(fmt)fmt.textContent=amount(nextVal);
  return;
 }
 if(b.dataset.ui==='bid-inc'||b.dataset.ui==='bid-dec'){
  const f=document.querySelector('#bid-amount');if(!f||f.disabled)return;
  const minVal=nextBid(state),lastAmt=state.live.bids.at(-1)?.amount||0;
  const step=lastAmt?Math.max(100,minVal-lastAmt):(minVal>=100000?500000:100);
  const cur=Number(f.value||minVal);
  const nextVal=b.dataset.ui==='bid-dec'?Math.max(minVal,cur-step):cur+step;
  f.value=String(nextVal);
  const bidBtn=app.querySelector('.remote-big-btn[data-action="bid"]');
  if(bidBtn)bidBtn.textContent=`PLACE BID · ${amount(nextVal)}`;
  return;
 }
 if(b.dataset.scene){
  if(b.dataset.scene==='live'&&remoteFilter.startsWith('role:')){
   const r=remoteFilter.slice(5);
   if(current()?.role!==r&&!( ['live','once','twice','paused'].includes(state.live.phase)&&state.live.bids.length )){
    (async()=>{await run('next');if(state.live.scene!=='live')await run('scene',{scene:'live'});})();
    return;
   }
  }
  run('scene',{scene:b.dataset.scene});
  return;
 }
 if(b.dataset.ui==='sound'){soundMuted=!soundMuted;localStorage.setItem('pitchside_muted',soundMuted?'1':'0');render();return;}
 if(b.dataset.ui==='theme'){const next=document.documentElement.dataset.uiTheme==='dark'?'light':'dark';document.documentElement.dataset.uiTheme=next;localStorage.setItem('pitchside_theme',next);render();return;}
 if(b.dataset.ui==='full'){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>notice('Full screen is unavailable.'));return;}
 if(b.dataset.reveal){run('reveal',{playerId:b.dataset.reveal});return;}
 if(b.dataset.team){selected=b.dataset.team;const field=document.querySelector('#bid-amount'),value=field?.value;render();if(value)document.querySelector('#bid-amount').value=value;return;}
 if(b.dataset.action)run(b.dataset.action);
});
function showShortcutHelp(){
 dialog.innerHTML=`<form method="dialog"><h2>Keyboard shortcuts (Mouse-free mode)</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 16px;margin:14px 0;font-size:.88rem"><div><b>1–9</b> Select franchise</div><div><b>← / →</b> Cycle eligible teams</div><div><b>B</b> Focus bid amount</div><div><b>+ / -</b> Increase / decrease bid</div><div><b>P / Enter</b> Place bid</div><div><b>A</b> Start bidding</div><div><b>G</b> Going once</div><div><b>H</b> Going twice</div><div><b>S</b> Mark Sold</div><div><b>U</b> Mark Unsold</div><div><b>K</b> Skip player</div><div><b>Z</b> Undo last bid</div><div><b>X</b> Reset player bids</div><div><b>N</b> Reveal next player</div><div><b>Space</b> Pause / Resume</div><div><b>O</b> Open presentation</div><div><b>V</b> Show / Hide Sponsor Ad</div><div><b>Q</b> Phone remote pairing</div><div><b>M</b> Mute / Unmute sound</div><div><b>Alt+1..9</b> Switch section</div><div><b>F</b> Fullscreen (Presentation)</div><div><b>Esc</b> Close dialog / blur input</div></div><div><button class="btn primary" value="close" autofocus>Close</button></div></form>`;
 dialog.showModal();
}
app.addEventListener('change',event=>{
 if(event.target?.id==='remote-cat-select'){
  remoteFilter=event.target.value;
  const list=document.querySelector('#remote-player-list');
  if(list)list.innerHTML=remotePlayerListHtml();
 }
});
app.addEventListener('input',event=>{
 if(event.target?.id==='remote-player-search'){
  remoteSearch=event.target.value;
  const list=document.querySelector('#remote-player-list');
  if(list)list.innerHTML=remotePlayerListHtml();
 }
});
document.addEventListener('keydown',e=>{
 if(dialog.open){if(e.key==='Escape')dialog.close();return;}
 if(e.repeat||e.ctrlKey||e.metaKey)return;
 // Alt+1..9 switches workspace sections without mouse
 if(e.altKey&&/^[1-9]$/.test(e.key)){
  e.preventDefault();
  const keys=['live','players','teams','dashboard','sets','studio','sold','unsold','squads'];
  location.hash='#'+keys[Number(e.key)-1];
  return;
 }
 if(e.altKey)return;
 const inBidInput=e.target?.id==='bid-amount';
 if(inBidInput){
  if(e.key==='Enter'){e.preventDefault();const btn=app.querySelector('[data-action="bid"]');if(btn&&!btn.disabled)btn.click();return;}
  if(e.key==='Escape'){e.target.blur();return;}
  return;
 }
 if(e.target.closest('input,select,textarea,[contenteditable=true]'))return;
 if(e.key==='Escape'&&menu){menu=false;render();return;}
 if(present){
  if(e.key.toLowerCase()==='f'){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});}
  if(e.key.toLowerCase()==='m'){soundMuted=!soundMuted;localStorage.setItem('pitchside_muted',soundMuted?'1':'0');}
  return;
 }
 const k=e.key.toLowerCase();
 if(k==='?'||(e.key==='/'&&e.shiftKey)){e.preventDefault();showShortcutHelp();return;}
 if(k==='m'){e.preventDefault();app.querySelector('[data-ui="sound"]')?.click();return;}
 if(k==='o'){e.preventDefault();window.open('/presentation?t='+encodeURIComponent(window.api.id),'_blank','noopener');return;}
 if(k==='q'){e.preventDefault();showRemoteModal();return;}
 if(k==='v'){e.preventDefault();app.querySelector('[data-ui="toggle-ad"]')?.click();return;}
 if(activeSection()!=='live')return;
 if(k==='b'){e.preventDefault();const f=document.querySelector('#bid-amount');f?.focus();f?.select();return;}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
  const teams=[...document.querySelectorAll('.team:not(:disabled)')];
  if(!teams.length)return;
  e.preventDefault();
  const idx=teams.findIndex(el=>el.classList.contains('chosen'));
  const nextIdx=e.key==='ArrowRight'?(idx+1)%teams.length:(idx<=0?teams.length-1:idx-1);
  teams[nextIdx].click();
  return;
 }
 if(e.key==='+'||e.key==='='||e.key==='-'){
  const f=document.querySelector('#bid-amount');
  if(!f||f.disabled)return;
  e.preventDefault();
  const minVal=nextBid(state);
  const lastAmt=state.live.bids.at(-1)?.amount||0;
  const step=Math.max(100,lastAmt?minVal-lastAmt:100);
  const cur=Number(f.value||minVal);
  f.value=String(e.key==='-'?Math.max(minVal,cur-step):cur+step);
  return;
 }
 if(/^[1-9]$/.test(e.key)){e.preventDefault();document.querySelectorAll('.team')[Number(e.key)-1]?.click();return;}
 if(e.key==='Enter'||k==='p'){
  const btn=app.querySelector('[data-action="bid"]');
  if(btn&&!btn.disabled){e.preventDefault();btn.click();}
  return;
 }
 const task=({a:'start',s:'sold',u:'unsold',g:'once',h:'twice',n:'next',k:'skip',z:'undo',x:'resetBids',' ':state.live.phase==='paused'?'resume':'pause'})[k];
 const target=task&&app.querySelector(`[data-action="${task}"]`);if(target&&!target.disabled){e.preventDefault();target.click();}
});
window.addEventListener('hashchange',()=>{menu=false;render();window.scrollTo(0,0);});
async function boot(){
 soundMuted=localStorage.getItem('pitchside_muted')==='1';
 const savedTheme=localStorage.getItem('pitchside_theme');if(savedTheme)document.documentElement.dataset.uiTheme=savedTheme;
 try{state=await window.api.load();lastPhase=state.live.phase;lastBidCount=state.live.bids.length;lastPlayerId=state.live.playerId||'';render();window.api.subscribe(s=>{if(s?.live&&s.version!==state.version){state=s;localRev++;checkAudioCues();render();}});}
 catch(err){
  if(remote&&err.status===401){
   app.innerHTML='<main class="remote-wrap"><div class="remote-card"><h2>Pair Phone Remote</h2><p style="margin:8px 0 14px;color:#94a3b8;font-size:.9rem">Enter the 6-digit PIN shown on the auction computer.</p><form id="pin-form" style="display:grid;gap:10px"><input id="pin-input" type="tel" inputmode="numeric" maxlength="6" placeholder="6-digit PIN" required style="padding:12px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#fff;font-size:1.4rem;text-align:center;letter-spacing:.2em"><button class="btn primary remote-big-btn" type="submit">Connect Remote</button></form></div></main>';
   app.querySelector('#pin-form').onsubmit=e=>{e.preventDefault();window.api.setPin(app.querySelector('#pin-input').value);boot();};
   return;
  }
  app.innerHTML='<main class="loading"><h1>Auction room unavailable</h1><p></p><button class="btn">Reconnect</button></main>';app.querySelector('p').textContent=err.message;app.querySelector('button').onclick=boot;
 }
}
boot();
