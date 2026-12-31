const $=q=>document.querySelector(q),main=$('main'),dialog=$('dialog')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const pad=x=>String(x).padStart(2,'0')
const money=x=>x?'BHD '+(x/1000).toFixed(3).replace(/\.000$/,''):'Free'
const stamp=t=>new Date(t+10800000).toISOString().slice(0,16)
const when=(t,opts={weekday:'short',month:'short',day:'numeric',year:'numeric'})=>new Date(t).toLocaleString('en-GB',{timeZone:'Asia/Bahrain',...opts})
const hour=t=>when(t,{hour:'2-digit',minute:'2-digit',hour12:true})
const sum=(rows,fn)=>rows.reduce((s,x)=>s+fn(x),0)
const brand=`<a href="#home" class="logo"><svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true"><path fill="currentColor" d="M3 5Q3 2 6 2H32V11H13V15H28V24H13V34H3Z"/><path fill="#ff855d" d="M17 28H26L17 36Z"/></svg>fold</a>`
const icon=name=>`<svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="${({pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',date:'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 16l5 5',ticket:'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 5v3m0 3v2m0 3v3',arrow:'M4 12h16m-6-6 6 6-6 6'})[name]}"/></svg>`
const link=(hash,txt,cl='btn')=>`<a class="${cl}" href="#${esc(hash)}">${txt}</a>`
const btn=(act,txt,cl='soft')=>`<button type="button" class="${cl}" data-act="${esc(act)}">${txt}</button>`
const input=(name,label,value='',type='text',attrs='required')=>`<label>${label}<input name="${name}" value="${esc(value)}" type="${type}" ${attrs}></label>`
const opts=(list,v)=>list.map(x=>`<option value="${esc(x.id??x)}" ${String(x.id??x)===String(v)?'selected':''}>${esc(x.name??x)}</option>`).join('')
const select=(n,label,list,v)=>`<label>${label}<select name="${n}">${opts(list,v)}</select></label>`
const pair=(a,b)=>`<div class="pair">${a}${b}</div>`
const submit=label=>`<div role="alert"></div><button class="btn">${label}</button>`
const back=link('home','← All events','plain')
const names=e=>esc(e.venue)+' · '+esc(e.city)
const dayInfo=e=>`${when(e.starts)} · ${hour(e.starts)}`
const tag=text=>`<span class="tag">${esc(text)}</span>`
const available=e=>sum(e.tiers,t=>t.free)
const lowest=e=>Math.min(...e.tiers.map(t=>t.price))
const badge=e=>e.state!=='Published'?e.state:e.starts<=Date.now()?'Closed':!available(e)?'Waitlist':lowest(e)?'From '+money(lowest(e)):'Free'
const demoKeys=()=>S.demo?'fold-demo':'fold-live'
function saved(){
 try{return JSON.parse(localStorage.getItem(demoKeys())||'[]')}catch{return []}
}
function remember(key,remove=false){
 const keys=saved().filter(x=>x!==key)
 if(!remove)keys.unshift(key)
 try{localStorage.setItem(demoKeys(),JSON.stringify(keys.slice(0,50)))}catch{notify('Copy your booking link. Browser storage unavailable.')}
}
let S,R,secret,stream,scanFrame,timer,seq=0,activeEvent,quoteVersion=0,currentQuote,mode='All',term='',scanBusy=false
function notify(msg){
 clearTimeout(timer);$('#toast').textContent=msg
 timer=setTimeout(()=>$('#toast').textContent='',3800)
}
async function api(path,data={}){
 const res=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const result=await res.json()
 if(!res.ok)throw Error(result.error)
 return result
}
function download(file,data,type){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data],{type}));a.download=file;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function shell(){
 $('header').innerHTML=brand+`<nav>${link('home','Discover','plain')}${link('tickets',icon('ticket')+' My tickets','plain')}${link(S.role==='gate'?'gate':'admin',S.role==='gate'?'Check-in':'Organizer','dark')}</nav>`
 $('footer').innerHTML=`<span>Fold · Bahrain · Times in UTC+3</span>${S.demo?'Sample events · Session only':'Local workspace'}${link('account',S.demo?'Set up private workspace':'Account & demo','plain')}`
 const menu=[['categories','Categories'],['hosts','Organizers'],['about','About us'],['faq','FAQs'],['contact','Contact']]
 const links=menu.map(([key,label])=>link(key,label,'jump')).join('')
 $('nav').insertAdjacentHTML('beforeend',`<details class="explore"><summary aria-label="Explore">☰</summary><div>${links}</div></details>`)
 $('footer').insertAdjacentHTML('afterbegin',`<div class="actions directory">${links}</div>`)
}
function list(){
 const rows=S.events.filter(e=>e.state==='Published'&&e.starts>Date.now()&&(mode==='All'||e.category===mode)&&[e.title,e.city,e.venue,e.host,e.category].join(' ').toLowerCase().includes(term.toLowerCase()))
 $('#cards').innerHTML=eventCards(rows)
}
function eventCards(rows){
 return rows.map(e=>`<a class="card" href="#event/${e.id}"><div class="photo"><img src="/${e.cover}.webp" alt=""><div class="calendar"><b>${when(e.starts,{day:'2-digit'})}</b>${when(e.starts,{month:'short'})}</div></div>
 <div class="row"><small>${esc(e.category)}</small><strong>${badge(e)}</strong></div><h3>${esc(e.title)}</h3><p>${dayInfo(e)}</p><p>${names(e)}</p></a>`).join('')||'<p>No matching events. Try a different search or category.</p>'
}
function home(){
 const events=S.events.filter(e=>e.state==='Published'&&e.starts>Date.now())
 const e=events.find(x=>x.cover==='concert')||events[0]
 if(!e){main.innerHTML=`<div class="empty"><h1>No upcoming events</h1><p>Published events will appear here.</p>${link('admin','Organizer dashboard')}</div>`;return}
 mode='All';term=''
 main.innerHTML=`<section class="hero"><img class="heroImage" src="/${e.cover}.webp" alt=""><div class="eyebrow"><i></i> Featured event</div><h1>${esc(e.title)}</h1>
 <div class="meta"><span>${icon('date')}${dayInfo(e)}</span><span>${icon('pin')}${names(e)}</span></div>
 <div class="actions">${link('event/'+e.id,'View tickets '+icon('arrow'),'light')}<strong>${badge(e)}</strong></div></section>
 <div class="browse"><h2>Upcoming events</h2><label class="search">${icon('search')}<input type="search" aria-label="Search events" placeholder="Search events or places"></label></div>
 <div class="filters">${['All',...new Set(events.map(x=>x.category))].map(m=>btn('filter/'+m,m==='All'?'All events':m,m==='All'?'dark':'soft')).join('')}</div>
 <div id="cards"></div>`
 list()
 $('.search input').oninput=e=>{term=e.target.value.trim();list()}
}
function eventPage(id){
 const e=S.events.find(x=>x.id===id)
 if(!e)throw Error('This event is unavailable.')
 activeEvent=e
 const open=e.state==='Published'&&e.starts>Date.now()
 main.innerHTML=back+`<div class="split"><section><img class="cover" src="/${e.cover}.webp" alt="">${tag(e.category)}
 <h1>${esc(e.title)}</h1><p>Hosted by ${e.state==='Published'?link('host/'+encodeURIComponent(e.host),esc(e.host),'jump'):esc(e.host)} · ${link('category/'+e.category,'More in '+esc(e.category),'jump')}</p><hr>
 <h3>${icon('date')} ${when(e.starts)}</h3><p>${hour(e.starts)} – ${stamp(e.starts).slice(0,10)===stamp(e.ends).slice(0,10)?'':when(e.ends)+' ' }${hour(e.ends)} · Bahrain time</p>
 <h3>${icon('pin')} ${names(e)}</h3><p class="long">${esc(e.description)}</p>
 <h3>Before you arrive</h3><p class="long">${esc(e.policy)}</p>${btn('calendar','Add to calendar')}</section>
 <aside class="panel"><h2>Tickets</h2>${open?e.tiers.map(t=>`<article class="ticketType"><div class="row"><h3>${esc(t.label)}</h3><b>${money(t.price)}</b></div><p>${t.waiting||!t.free?'Waitlist open':t.free+' seats available'}</p>${btn('register/'+t.id,t.waiting||!t.free?'Join waitlist':'Select tickets','btn')}</article>`).join(''):'<p>Registration is closed.</p>'}
 <p class="note">No online charges. Paid tickets are settled with the organizer before check-in. Save your private booking link. No email is sent.</p></aside></div>`
}
function popup(title,html){
 dialog.innerHTML=`<div class="row"><h2>${esc(title)}</h2>${btn('close','Close ×','plain')}</div>${html}`
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
function register(id){
 const t=activeEvent.tiers.find(x=>x.id===id)
 popup('Reserve tickets',`<p>${esc(activeEvent.title)} · ${esc(t.label)} · ${money(t.price)}</p>
 <form id="register"><input type="hidden" name="request" value="${crypto.randomUUID()}"><input type="hidden" name="tier" value="${id}">
 ${pair(select('qty','Guests',Array.from({length:Math.min(t.capacity,10)},(_,i)=>i+1)),input('code','Promo code (optional)','','text','maxlength="20"'))}
 <div id="guests"></div>${input('email','Booking email','','email','required maxlength="200"')}
 <p class="note">${S.demo?'Demo only. Use sample details. Records expire with this session.':'Details are stored locally and visible to the organizer.'} No email is sent. You can cancel the group before the event starts.</p>
 <div id="total"></div>${submit('Continue')}</form>`)
 const fields=()=>{const el=$('#guests'),n=+$('#register [name=qty]').value
  while(el.children.length>n)el.lastElementChild.remove()
  while(el.children.length<n)el.insertAdjacentHTML('beforeend',input('guest','Guest '+(el.children.length+1)+' · full name','','text','required maxlength="80"'))
 }
 fields()
 $('#register [name=qty]').onchange=()=>{fields();estimate()}
 $('#register [name=code]').oninput=estimate
 estimate()
}
async function estimate(){
 const form=$('#register')
 const i=++quoteVersion
 currentQuote=null
 const b=form.querySelector('.btn')
 b.disabled=true
 try{
  const q=await api('quote',{tier:+form.elements.tier.value,qty:+form.elements.qty.value,code:form.elements.code.value})
  if(i!==quoteVersion||!form.isConnected)return
  currentQuote=q
  $('#total').textContent=(q.waiting?'If promoted · ':'Total · ')+money(q.amount)
  b.textContent=q.waiting?'Join group waitlist':'Confirm registration'
  b.disabled=false
 }catch(err){if(i===quoteVersion&&form.isConnected)$('#total').textContent=err.message}
}
async function tickets(){
 main.innerHTML=`<div class="narrow"><h1>My tickets</h1><p>Private references are saved in this browser. Keep them confidential. Anyone with the link can manage the group.</p>
 <form id="lookup">${input('secret','Private booking reference')}${submit('Open booking')}</form><h2>Saved here</h2><div id="saved">Loading…</div></div>`
 const node=$('#saved')
 const rows=await Promise.all(saved().map(async key=>{
  try{
   const r=await api('receipt',{secret:key})
   return `<article class="panel"><h3>${esc(r.event.title)} · #${r.id}</h3><p>${r.status} · ${r.qty} guest(s) · ${dayInfo(r.event)}</p><div class="actions">${link('pass/'+key,'Open tickets') }${btn('forget/'+key,'Forget here','plain')}</div></article>`
  }catch{return btn('forget/'+key,'Remove unavailable reference')}
 }))
 node.innerHTML=rows.join('')||'<p>No saved tickets yet.</p>'
}
async function pass(key,version){
 const r=await api('receipt',{secret:key})
 if(version!==seq)return
 remember(key);secret=key;activeEvent=r.event
 const e=r.event
 main.innerHTML=`<div class="narrow">${link('tickets','← My tickets','plain')}<h1>${r.status==='Waiting'?'On the waitlist':r.status==='Cancelled'?'Booking cancelled':'Your tickets'}</h1>
 <p>Booking #${r.id} · ${r.qty} guest(s) · ${money(r.amount)} · ${r.payment}</p>
 <div class="notice">Private reference <code>${key}</code><p>Keep this link private. No email is sent. ${S.demo?'Demo tickets expire with this session.':''}</p>${btn('copy','Copy private link')}</div>
 ${r.status==='Waiting'?'<p>Groups move up in registration order when enough seats open. Refresh this page to check your place.</p>':''}
 ${r.payment==='Due'?'<p>Payment must be recorded by the organizer before admission.</p>':''}
 ${r.tickets.map(k=>`<article class="pass"><div><small>${esc(r.tier.label)} · ${k.admitted?'Checked in':r.status}</small><h2>${esc(e.title)}</h2><h3>${esc(k.name)}</h3><p>${dayInfo(e)}<br>${names(e)}</p></div>${k.qr?`<div class="qr"><img src="${k.qr}" alt="Entry QR for ${esc(k.name)}"><code>${k.code}</code></div>`:''}</article>`).join('')}
 <div class="actions">${r.status==='Confirmed'?btn('print','Print / Save PDF','btn')+btn('calendar','Add to calendar'):''}${btn('refresh','Refresh')}
 ${r.status!=='Cancelled'&&e.starts>Date.now()&&!r.tickets.some(k=>k.admitted)?btn('guestCancel','Cancel booking','danger'):''}</div></div>`
}
function downloadCalendar(){
 const e=activeEvent
 const fmt=t=>new Date(t).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
 const clean=s=>s.replaceAll('\\','\\\\').replaceAll(',','\\,').replaceAll(';','\\;').replace(/[\r\n]+/g,' ')
 download('fold-event.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Fold//Events//EN','BEGIN:VEVENT','UID:fold-'+e.id+'-'+e.starts+'@localhost','DTSTAMP:'+fmt(Date.now()),'DTSTART:'+fmt(e.starts),'DTEND:'+fmt(e.ends),'SUMMARY:'+clean(e.title),'LOCATION:'+clean(e.venue+', '+e.city),'END:VEVENT','END:VCALENDAR',''].join('\r\n'),'text/calendar')
}
const password=input('password','Password','','password','required minlength="10" maxlength="128"')
function account(){
 main.innerHTML=`<div class="narrow"><h1>Workspace</h1>
 ${S.demo?'<p class="notice">You’re exploring temporary sample events. Switching workspaces clears this demo, including its bookings.</p>':''}
 ${S.setup?`<form id="setup" class="panel"><h2>Create private workspace</h2><p>Set the organizer password for this computer. Your event and ticket records will persist locally.</p>${password}${input('confirm','Repeat password','','password') }${submit('Create workspace')}</form>`:
 S.demo||S.role==='guest'?`<form id="login" class="panel"><h2>Staff sign-in</h2>${select('role','Access',[{id:'organizer',name:'Organizer'},{id:'gate',name:'Door staff'}])}${password}${submit('Sign in')}</form>`:
 `<p>Signed in as ${S.role}.</p>${S.role==='organizer'?`<form id="gatePassword" class="panel"><h3>Set door staff password</h3><p>Door staff can validate tickets without viewing attendee lists. Setting a new password ends existing door sessions.</p>${password}${submit('Set door password')}</form>`:''}`}
 <div class="actions">${S.role!=='guest'?btn('logout',S.demo?'Leave demo':'Sign out'):''}${!S.demo?btn('demo','Open temporary demo'):''}${link('home','Discover events','plain')}</div></div>`
}
const stats=rows=>`<div class="stats">${rows.map(([name,value])=>`<div><p>${name}</p><strong>${value}</strong></div>`).join('')}</div>`
const table=(headers,rows)=>`<div class="scroll"><table><thead><tr>${headers.map(t=>'<th>'+t+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')||`<tr><td colspan="${headers.length}">No records yet.</td></tr>`}</tbody></table></div>`
function admin(){
 const events=S.events
 main.innerHTML=`<div class="row"><h1>Organizer</h1><div class="actions">${link('inbox','Inbox','soft')}${link('account','Settings','soft') }${link('gate','Check-in','dark') }${link('edit','+ New event')}</div></div>
 ${S.demo?`<div class="notice">Try the organizer tools with sample records. ${link('account','Switch to a private workspace →','plain')}</div>`:''}
 ${stats([['Events',events.length],['Published',events.filter(e=>e.state==='Published').length],['Confirmed seats',sum(events,e=>sum(e.tiers,t=>t.capacity-t.free))],['Waitlisted seats',sum(events,e=>sum(e.tiers,t=>t.waiting))]])}
 ${events.map(e=>`<article class="eventRow"><img src="/${e.cover}.webp" alt=""><div><small>${e.state} · ${available(e)} seats left</small><h3>${esc(e.title)}</h3><p>${dayInfo(e)}</p></div><div class="actions">${link('event/'+e.id,'Preview','plain') }${link('manage/'+e.id,'Manage','soft')}</div></article>`).join('')||'<p>Create an event draft to get started.</p>'}`
}
function tierRow(t={}){
 return `<div class="tier" data-id="${t.id||0}">${input('label','Ticket type',t.label||'') }${input('price','Price · BHD',(t.price||0)/1000,'number','min="0" max="99999.999" step="0.001" required') }${input('capacity','Capacity',t.capacity||30,'number','min="1" max="100000" required') }${t.id?'':btn('remove','Remove','plain')}</div>`
}
function edit(id,copy=false){
 const e=S.events.find(x=>x.id===id)||{}
 const start=copy||!id?Date.now()+604800000:e.starts
 main.innerHTML=`<div class="narrow">${link('admin','← Organizer','plain')}<h1>${id&&!copy?'Edit event':'New event'}</h1>
 <form id="edit" class="panel"><input type="hidden" name="id" value="${copy?0:id||0}"><input type="hidden" name="revision" value="${e.revision||0}">
 ${input('title','Event title',copy?e.title+' copy':e.title)}${pair(input('host','Organizer',e.host),select('category','Category',S.categories,e.category))}
 ${pair(input('city','City',e.city),input('venue','Venue and address',e.venue))}
 ${pair(input('starts','Start · Bahrain',stamp(start),'datetime-local'),input('ends','End · Bahrain',stamp(!copy&&id?e.ends:start+7200000),'datetime-local'))}
 <label>Description<textarea name="description" rows="5" required maxlength="2400">${esc(e.description)}</textarea></label>
 <label>Entry and accessibility information<textarea name="policy" rows="3" required maxlength="700">${esc(e.policy)}</textarea></label>
 <fieldset><legend>Cover</legend><div class="covers">${[...new Set([...S.images,...(e.cover?[e.cover]:[])])].map((img,i)=>`<label><img src="/${img}.webp" alt="Cover option ${i+1}"><input type="radio" name="cover" value="${img}" ${e.cover===img||(!e.cover&&!i)?'checked':''}></label>`).join('')}</div>
 <label>Or choose your own photo (up to 8 MB)<input id="art" type="file" accept="image/png,image/jpeg,image/webp"></label><img hidden id="preview" alt="Custom cover preview"></fieldset>
 <h3>Ticket types</h3><p>Enter 0 for free admission. Paid tickets are collected offline. Existing bookings keep their original price.</p>
 <div id="tiers">${e.tiers?e.tiers.map(t=>tierRow({...t,id:copy?0:t.id})).join(''):tierRow({label:'General admission'})}</div>
 ${btn('addTier','+ Ticket type') }${submit(id&&!copy?'Save changes':'Save draft')}</form></div>`
 const file=$('#art'),preview=$('#preview')
 file.onchange=()=>{
  if(preview.src)URL.revokeObjectURL(preview.src)
  preview.hidden=!file.files.length
  if(file.files.length)preview.src=URL.createObjectURL(file.files[0])
 }
 $('.covers').onchange=()=>{file.value='';file.onchange()}
}
async function upload(file){
 ensureImage(file)
 const bitmap=await createImageBitmap(file)
 const canvas=document.createElement('canvas')
 const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height))
 canvas.width=Math.round(bitmap.width*scale)
 canvas.height=Math.round(bitmap.height*scale)
 canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
 bitmap.close()
 const data=canvas.toDataURL('image/webp',.85).split(',')[1]
 if(!data||data.length>2400000)throw Error('Choose a smaller photo.')
 return (await api('cover',{data})).id
}
function ensureImage(file){
 if(file.size>8388608||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP under 8 MB.')
}
function roster(){
 const term=$('#term').value.toLowerCase(),status=$('#status').value
 const rows=R.bookings.filter(b=>(status==='All'||[b.status,b.payment].includes(status))&&[b.id,b.email,b.label,...R.tickets.filter(k=>k.booking===b.id).map(k=>k.name)].join(' ').toLowerCase().includes(term))
 $('#roster').innerHTML=table(['Booking','Guests','Status','Payment',''],rows.map(b=>[
 `<b>#${b.id} · ${esc(b.label)}</b><p>${esc(b.email)}</p>`,
 R.tickets.filter(k=>k.booking===b.id).map(k=>esc(k.name)+(k.admitted?' ✓':'')).join('<br>'),tag(b.status),money(b.amount)+' · '+b.payment,btn('details/'+b.id,'Details')]))
}
async function manage(id,version){
 const r=await api('report',{id})
 if(version!==seq)return
 R=r
 const e=r.event,orders=r.bookings,paid=sum(orders.filter(b=>b.payment==='Paid'),b=>b.amount)
 const future=e.starts>Date.now(),editable=e.state!=='Cancelled'&&future
 const transitions=editable?(e.state==='Published'?btn('state/Paused','Pause sales'):btn('state/Published','Publish','btn'))+(e.state!=='Draft'?btn('state/Cancelled','Cancel event','danger'):''):''
 main.innerHTML=`${link('admin','← Organizer','plain')}<div class="row"><h1>${esc(e.title)}</h1>${tag(e.state)}</div><p>${dayInfo(e)} · ${names(e)}</p>
 <div class="actions">${transitions}${editable?link('edit/'+id,'Edit','soft'):''}${link('copy/'+id,'Duplicate','soft') }${link('gate/'+id,'Check-in','dark')}${btn('refresh','Refresh')}</div>
 ${stats([['Confirmed',sum(r.tiers,t=>t.capacity-t.free)],['Checked in',r.tickets.filter(k=>k.admitted).length],['Collected · BHD',(paid/1000).toFixed(3)],['Refund due · BHD',(sum(orders.filter(b=>b.payment==='Refund due'),b=>b.amount)/1000).toFixed(3)]])}
 ${table(['Ticket type','Price','Capacity','Available','Waiting'],r.tiers.map(t=>[esc(t.label),money(t.price),t.capacity,t.free,t.waiting]))}
 <div class="row"><h2>Registrations</h2>${btn('csv','Export guest CSV')}</div>
 <div class="actions"><input id="term" type="search" placeholder="Guest, email or booking number" aria-label="Search bookings"><select id="status" aria-label="Filter">${opts(['All','Confirmed','Waiting','Cancelled','Due','Paid','Refund due','Refunded'])}</select></div>
 <div id="roster"></div>
 <div class="row"><h2>Discount codes</h2>${editable?btn('coupon','+ Add code'):''}</div>
 ${table(['Code','Discount','Used','Status',''],r.coupons.map(c=>[esc(c.code),c.percent+'%',c.used+' / '+c.usageLimit,c.active?'Active':'Inactive',btn('toggle/'+c.id,c.active?'Disable':'Enable')]))}
 <h2>Activity</h2>${table(['Time','Actor','Action'],r.activity.map(a=>[when(a.at)+' · '+hour(a.at),a.actor,esc(a.detail)]))}`
 $('#term').oninput=roster;$('#status').onchange=roster;roster()
}
function details(id){
 const b=R.bookings.find(x=>x.id===id)
 popup('Booking #'+id,`<p>${esc(b.email)} · ${b.status} · ${money(b.amount)} · ${b.payment}</p>
 <div class="actions">${b.payment==='Due'?btn('paid/'+id,'Record payment','btn'):''}${b.payment==='Refund due'?btn('refund/'+id,'Record refund'):''}
 ${b.status!=='Cancelled'?btn('void/'+id,'Cancel group','danger'):''}${link('pass/'+b.secret,'Booking link','plain')}</div>
 ${R.tickets.filter(k=>k.booking===id).map(k=>`<article><h3>${esc(k.name)}</h3>
 ${b.status==='Confirmed'?`<code>${k.code}</code><div class="actions">${k.admitted?btn('undo/'+k.id,'Undo check-in'):btn('reissue/'+k.id,'Rename & reissue')}</div>`:''}</article>`).join('')}`)
}
function csv(){
 const rows=[['Booking','Guest','Email','Type','Status','Payment','Check-in (Bahrain)'],...R.tickets.map(k=>{
  const b=R.bookings.find(b=>b.id===k.booking)
  return [b.id,k.name,b.email,b.label,b.status,b.payment,k.admitted?stamp(k.admitted):'']
 })]
 const cell=x=>'"'+(/^[\s]*[=+@-]/.test(x)?"'":'')+String(x).replaceAll('"','""')+'"'
 download('fold-guests-'+R.event.id+'.csv','\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8')
}
function gate(id){
 const list=S.events.filter(e=>['Published','Paused'].includes(e.state))
 main.innerHTML=`<div class="narrow"><div class="row"><h1>Check-in</h1>${link('account','Account','plain')}</div>
 ${list.length?`<div class="panel">${select('event','Event',list.map(e=>({id:e.id,name:e.title+' · '+when(e.starts)})),id)}
 <div id="verdict" role="status">Ready to check a ticket.</div>
 <form id="scan">${input('code','Ticket code','','text','required autocomplete="off" maxlength="40"') }${submit('Check in guest')}</form>
 <hr><div class="actions">${btn('camera','Scan with camera')}<label class="soft">Read QR image<input id="file" type="file" accept="image/*" hidden></label></div>
 <video playsinline muted hidden></video><canvas hidden></canvas><p>Checking a valid code admits the guest immediately. Camera images are processed on this device.</p></div>`:'<p>No published events.</p>'}</div>`
 if(!list.length)return
 $('[name=event]').onchange=()=>{stopCamera();$('#verdict').textContent='Ready to check a ticket.'}
 $('#file').onchange=async event=>{
  const file=event.target.files[0]
  if(!file)return
  stopCamera()
  try{
   const img=await createImageBitmap(file)
   const code=readQR(img,img.width,img.height)
   img.close()
   if(!code)throw Error('No readable QR detected. Enter the code instead.')
   await admit(code)
  }catch(e){notify(e.message)}
  event.target.value=''
 }
}
function readQR(image,w,h){
 const canvas=$('canvas')
 const scale=Math.min(1,1100/Math.max(w,h))
 canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(image,0,0,canvas.width,canvas.height)
 return window.jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)?.data
}
async function admit(code){
 if(scanBusy)return
 scanBusy=true;stopCamera()
 const verdict=$('#verdict')
 try{
  const k=await api('checkin',{event:+$('[name=event]').value,code})
  verdict.className='ok';verdict.textContent='Admitted · '+k.name+' · '+k.label
 }catch(e){verdict.className='bad';verdict.textContent=e.message}
 finally{scanBusy=false;$('#scan')?.reset()}
}
function stopCamera(){
 cancelAnimationFrame(scanFrame)
 stream?.getTracks().forEach(t=>t.stop())
 stream=null
 if($('video')){$('video').hidden=true;$('video').srcObject=null;$('[data-act=camera]').textContent='Scan with camera'}
}
async function camera(){
 if(stream)return stopCamera()
 const video=$('video')
 if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera unavailable. Use the image reader or ticket code.')
 const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})
 if(!video.isConnected||stream)return media.getTracks().forEach(t=>t.stop())
 stream=media;video.srcObject=stream;video.hidden=false
 $('[data-act=camera]').textContent='Stop camera'
 await video.play()
 let last=0
 function scan(t){
  if(!stream)return
  if(t-last>220&&video.readyState>=2){
   last=t
   const value=readQR(video,video.videoWidth,video.videoHeight)
   if(value)return admit(value)
  }
  scanFrame=requestAnimationFrame(scan)
 }
 scanFrame=requestAnimationFrame(scan)
}
window.addEventListener('pagehide',stopCamera)
function go(path){
 if(location.hash==='#'+path)return route()
 location.hash=path
}
async function route(){
 const version=++seq
 stopCamera();dialog.close()
 const [path,arg]=location.hash.slice(1).split('/')
 const id=Number(arg)
 main.innerHTML='<p>Loading…</p>'
 try{
  const fresh=await api('state')
  if(version!==seq)return
  S=fresh;shell()
  window.scrollTo(0,0)
  document.title='Fold · '+(path||'Discover')
  if(path==='account')return account()
  if(['categories','category','hosts','host','about','faq','contact'].includes(path))return explore(path,decodeURIComponent(arg||''))
  if(path==='inbox'){
   if(S.role!=='organizer')return account()
   const rows=await api('inbox')
   if(version===seq)inbox(rows)
   return
  }
  if(path==='tickets')return await tickets()
  if(path==='event')return eventPage(id)
  if(path==='pass')return await pass(arg,version)
  if(path==='gate')return S.role==='guest'?account():gate(id)
  if(['admin','edit','manage','copy'].includes(path)){
   if(S.role!=='organizer')return account()
   if(path==='admin')return admin()
   if(path==='manage')return await manage(id,version)
   return edit(id,path==='copy')
  }
  home()
 }catch(e){if(version===seq)main.innerHTML='<p>'+esc(e.message)+'</p>'+back}
}
async function change(path,data={},next){
 const result=await api(path,data)
 dialog.close()
 if(next)return go(next)
 await route()
 return result
}
document.addEventListener('submit',async event=>{
 event.preventDefault()
 const f=event.target,button=f.querySelector('button.btn')
 if(button.disabled)return
 button.disabled=true
 const fd=new FormData(f),d=Object.fromEntries(fd),error=f.querySelector('[role=alert]')
 error.textContent=''
 try{
  switch(f.matches('.resolution')?'resolve':f.getAttribute('id')){
   case 'message':{
    const r=await api('message',d)
    if(f.isConnected)main.innerHTML=`<section class="narrow">${back}<h1>Message received</h1><p>Saved in the ${S.demo?'temporary demo':'organizer'} inbox. Reference <strong>${esc(r.ref)}</strong></p>${link('faq','Read FAQs')}</section>`
    break
   }
   case 'bio':case 'resolve':await api(f.id==='bio'?'bio':'resolve',d);await route();break
   case 'register':{
    if(!currentQuote)throw Error('Review the ticket selection.')
    const r=await api('book',{...d,names:fd.getAll('guest'),qty:+d.qty,tier:+d.tier,amount:currentQuote.amount,waiting:currentQuote.waiting})
    dialog.close();go('pass/'+r.secret);break
   }
   case 'lookup':{
    const code=d.secret.trim().split('/').at(-1)
    if(!/^[a-f0-9]{36}$/.test(code))throw Error('Enter a valid reference or private link.')
    go('pass/'+code);break
   }
   case 'setup':
    if(d.confirm!==d.password)throw Error('Passwords do not match.')
    await change('setup',{password:d.password},'admin');break
   case 'login':await change('login',d,d.role==='gate'?'gate':'admin');break
   case 'gatePassword':await change('gate',d);notify('Door password updated');break
   case 'edit':{
    const art=$('#art').files[0]
    if(art)d.cover=await upload(art)
    const tiers=[...document.querySelectorAll('.tier')].map(row=>({id:+row.dataset.id,label:row.querySelector('[name=label]').value,price:Math.round(+row.querySelector('[name=price]').value*1000),capacity:+row.querySelector('[name=capacity]').value}))
    const result=await api('save',{...d,tiers,id:+d.id,revision:+d.revision,starts:Date.parse(d.starts+':00+03:00'),ends:Date.parse(d.ends+':00+03:00')})
    go('manage/'+result.id);break
   }
   case 'coupon':await change('discount',{...d,event:R.event.id,limit:+d.limit,percent:+d.percent});break
   case 'reissue':await change('manage',{action:'reissue',id:+d.booking,ticket:+d.ticket,name:d.name});break
   case 'scan':await admit(d.code);break
  }
 }catch(e){
  error.textContent=e.message
  if(f.id==='register')await estimate()
 }finally{button.disabled=f.id==='register'&&!currentQuote}
})
document.addEventListener('click',async event=>{
 const b=event.target.closest('[data-act]')
 if(!b||b.disabled)return
 const [act,arg]=b.dataset.act.split('/'),id=Number(arg)
 try{
  switch(act){
   case 'close':dialog.close();break
   case 'refresh':await route();break
   case 'filter':
    mode=arg;document.querySelectorAll('.filters button').forEach(x=>x.className=x===b?'dark':'soft');list();break
   case 'register':register(id);break
   case 'print':window.print();break
   case 'calendar':downloadCalendar();break
   case 'copy':await navigator.clipboard.writeText(location.href);notify('Private link copied');break
   case 'forget':remember(arg,true);await tickets();break
   case 'guestCancel':if(confirm('Cancel all tickets in this booking?'))await change('cancel',{secret});break
   case 'state':
    if(arg!=='Cancelled'||confirm('Cancel this event and all bookings? Paid bookings will be marked for a manual refund.'))await change('transition',{id:R.event.id,state:arg,revision:R.event.revision})
    break
   case 'addTier':$('#tiers').insertAdjacentHTML('beforeend',tierRow());break
   case 'remove':if(document.querySelectorAll('.tier').length>1)b.closest('.tier').remove();break
   case 'coupon':popup('New discount',`<form id="coupon">${input('code','Code') }${input('percent','Percentage off',10,'number','min="1" max="100" required')}${input('limit','Maximum bookings',20,'number','min="1" required')}${submit('Create code')}</form>`);break
   case 'toggle':await change('discount',{event:R.event.id,id});break
   case 'details':details(id);break
   case 'csv':csv();break
   case 'reissue':{
    const t=R.tickets.find(k=>k.id===id)
    popup('Reissue ticket',`<form id="reissue"><p>The previous QR code will stop working immediately.</p><input type="hidden" name="ticket" value="${id}"><input type="hidden" name="booking" value="${t.booking}">${input('name','Guest name',t.name)}${submit('Replace code')}</form>`)
    break
   }
   case 'paid':case 'refund':case 'void':{
    const msg={paid:'Confirm you collected the full amount offline?',refund:'Confirm you issued the full refund offline?',void:'Cancel all tickets in this group?'}
    if(confirm(msg[act]))await change('manage',{id,action:act==='void'?'cancel':act})
    break
   }
   case 'undo':if(confirm('Undo admission and allow this ticket to be scanned again?'))await change('checkin',{event:R.event.id,code:R.tickets.find(k=>k.id===id).code,undo:true});break
   case 'camera':await camera();break
   case 'demo':case 'logout':
    if(!S.demo||confirm('Leave the temporary demo? All sample bookings will be cleared.'))await change(act,{},'home')
    break
  }
 }catch(e){
  if(dialog.open){let p=dialog.querySelector('[role=alert]');if(!p){p=document.createElement('p');p.setAttribute('role','alert');dialog.append(p)}p.textContent=e.message}
  else notify(e.message)
 }
})
window.addEventListener('hashchange',route)
route()

function explore(path,key){
 const published=S.events.filter(e=>e.state==='Published')
 const upcoming=published.filter(e=>e.starts>Date.now()).sort((a,b)=>a.starts-b.starts)
 const hosts=S.profiles.map(p=>p.host).sort()
 const target=encodeURIComponent(key)
 const field=(name,label,max,value='')=>`<label>${label}<textarea name="${name}" rows="5" maxlength="${max}" required>${esc(value)}</textarea></label>`
 if(path==='about'){
  main.innerHTML=back+`<div class="split"><section>${tag('About Fold')}<h1>Meet Bahrain through its events.</h1><p>Fold brings local hosts and guests together. Find a pottery class, plan a night of live music or join a community run. Every listing puts the venue, local time, ticket price and cancellation terms in one place.</p>
  <h2>For guests</h2><p>Choose your tickets, register your group and keep each guest’s QR pass ready for the door.</p>
  <h2>For organizers</h2><p>Publish events, set ticket limits, manage waiting lists and check guests in from the same workspace.</p>
  <div class="actions">${link('categories','Browse categories')}${link('hosts','Meet the hosts','soft')}</div></section>
  <img class="portrait" src="/clay.webp" alt="Pottery workshop"></div>`
  return
 }
 if(path==='faq'){
  const answers=[
   ['What time zone do listings use?','All event dates and times are local to Bahrain (UTC+3).'],
   ['Where can I find my QR passes?','Open My tickets on the browser used to register. Save your private booking link to access your passes on another device. Keep it private because it controls your booking.'],
   ['What happens if an event is full?','Join the waitlist for your ticket type. Your group stays together. Check your booking for confirmation before travelling to the event.'],
   ['How do I pay?','Fold records registrations and payment status. No card is charged here. Check with your host for payment instructions.'],
   ['Can I cancel or get a refund?','Check the policy on the event page and open your booking for available actions. Contact the host about refunds. Never include card details or QR codes.'],
   ['How do I list an event?','Open Organizer, choose New event and add your venue, schedule and ticket tiers. Publish when ready. Demo changes only last for your session.']
  ]
  main.innerHTML=`<div class="narrow">${back}<h1>Frequently asked questions</h1>${answers.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}<div class="actions">${link('tickets','My tickets')}${link('contact','Contact us','soft')}</div></div>`
  return
 }
 if(path==='contact'){
  main.innerHTML=back+`<div class="split"><section>${tag('Support')}<h1>Contact us</h1><p>For event questions, select the host and include the event name and date. For help using Fold, choose General enquiries.</p><p>Messages go to the workspace organizer. Leave out booking links, QR codes and payment details.</p>
  ${S.demo?'<p class="notice">Demo inbox only. Use sample details. Messages disappear when your session ends.</p>':''}${link('faq','Frequently asked questions →','plain')}</section>
  <form class="panel" id="message">${input('name','Your name','','text','required maxlength="90"')}${input('email','Reply email','','email','required maxlength="254"')}${select('host','Regarding',[{id:'',name:'General enquiries'},...hosts],key)}${field('message','Message',2000)}${submit('Send message')}</form></div>`
  return
 }
 const byHost=path.startsWith('host')
 const group=byHost?'host':'category'
 const directory=byHost?'hosts':'categories'
 const labels=byHost?hosts:S.categories
 const title=byHost?'Event organizers':'Event categories'
 const rowsFor=k=>upcoming.filter(e=>e[group]===k)
 if(path===directory||!labels.includes(key)){
  main.innerHTML=back+`<h1>${title}</h1><div class="tiles">${labels.map(k=>{
   const rows=rowsFor(k),cover=rows[0]||published.find(e=>e[group]===k)
   return link(group+'/'+encodeURIComponent(k),`${cover?`<img src="/${cover.cover}.webp" alt="">`:`<span>${esc(k[0])}</span>`}<div><strong>${esc(k)}</strong><br>${rows.length} upcoming · View →</div>`,'tile')
  }).join('')||'<p>Organizers appear here when they publish their first event.</p>'}</div>`
  return
 }
 const rows=rowsFor(key)
 const all=published.filter(e=>e[group]===key)
 const profile=S.profiles.find(p=>p.host===key)
 const unique=prop=>esc([...new Set(all.map(e=>e[prop]))].join(' · '))
 const editor=byHost&&S.role==='organizer'?`<details><summary>Edit organizer bio</summary><form id="bio"><input type="hidden" name="host" value="${esc(key)}">${field('bio','Public biography',600,profile.bio)}${submit('Save biography')}</form></details>`:''
 main.innerHTML=link(directory,'← '+title,'plain')+`<section class="intro">${tag(byHost?'Organizer':'Category')}<h1>${esc(key)}</h1>
 ${byHost?`<p>${unique('category')} · ${unique('city')}</p><p class="copy">${esc(profile.bio)}</p>${link('contact/'+target,'Contact organizer')}${editor}`:link('hosts','Explore organizers →','plain')}</section>
 <h2>Upcoming events</h2>${rows.length?`<div id="cards">${eventCards(rows)}</div>`:`<p>No upcoming dates yet.</p>${link('categories','Browse other categories','soft')}`}`
}
function inbox(rows){
 main.innerHTML=`<section class="narrow">${link('admin','← Organizer','plain')}<h1>Inbox</h1>${rows.map(r=>`<article>${tag(r.closed?'Resolved':'Open')} <strong>${esc(r.host||'General enquiries')}</strong><h3>${esc(r.name)}</h3>${esc(r.email)}<p class="copy">${esc(r.message)}</p><small>${dayInfo({starts:r.created})} · ${esc(r.ref)}</small>
 <form id="resolve-${r.ref}" class="resolution"><input type="hidden" name="ref" value="${r.ref}"><input type="hidden" name="closed" value="${1-r.closed}">${submit(r.closed?'Reopen':'Mark resolved')}</form></article>`).join('')||'<p>No messages yet.</p>'}</section>`
}


