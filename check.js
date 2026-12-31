import {chromium} from 'playwright-core'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'fold-'))
let server,url,browser
async function launch(){
 server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0',DB_PATH:join(dir,'testing.sqlite')}})
 server.stderr.pipe(process.stderr)
 url=(await once(server.stdout,'data'))[0].toString().trim()
}
async function stop(){const done=once(server,'exit');server.kill();await done}
async function call(path,data={},cookie=''){
 const res=await fetch(url+'/'+path,{method:'POST',headers:{Origin:url,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(data)})
 return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]}
}
async function ok(...args){
 const r=await call(...args)
 assert.equal(r.status,200,r.data.error)
 return r.data
}
const password=randomUUID(),gatePass=randomUUID()
try{
 await launch()
 browser=await chromium.launch({channel:'chrome',headless:true})
 const p=await browser.newPage({viewport:{width:1440,height:1100}})
 p.setDefaultTimeout(5500)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('dialog',m=>m.accept())
 const act=x=>p.click('[data-act="'+x+'"]')
 const shot=async name=>{
  await p.mouse.move(1,1)
  await p.evaluate(()=>Promise.all([...document.images].map(img=>img.decode())))
  await p.screenshot({path:name+'.png',style:'#toast{display:none!important}'})
 }
 const fit=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),p.url())
 await p.goto(url)
 await p.waitForSelector('.hero')
 await p.waitForLoadState('networkidle')
 await shot('home')
 assert.equal((await call('inbox')).status,403)
 assert.equal((await call('bio')).status,403)
 await p.click('.explore summary')
 await p.click('.explore a[href="#categories"]')
 await p.click('.tile[href="#category/Music"]')
 await p.click('#cards a')
 await p.click('a[href^="#host/"]')
 await p.click('.intro summary')
 await p.fill('#bio textarea','Live music by the harbour.')
 await p.click('#bio button')
 await p.waitForSelector('.copy:text("Live music")')
 await p.click('.intro a[href^="#contact/"]')
 await p.fill('#message input[name=name]','Sample Guest')
 await p.fill('#message input[name=email]','guest@example.com')
 await p.fill('#message textarea','Is there step-free access?')
 await p.click('#message button')
 await p.waitForSelector('h1:text("Message received")')
 await p.goto(url+'/#inbox')
 await p.waitForSelector('article:has-text("step-free")')
 await p.click('.resolution button')
 await p.waitForSelector('button:text("Reopen")')
 await p.goto(url+'/#home')
 await p.waitForSelector('.hero')
 await act('filter/Music')
 assert.equal(await p.locator('.card').count(),1)
 await p.click('.hero a')
 await p.waitForSelector('.ticketType')
 await shot('event')
 await act('register/1')
 await p.selectOption('[name=qty]','2')
 await p.fill('[name=code]','FOLD20')
 await p.getByText('Total · BHD 19.200').waitFor()
 await p.locator('[name=guest]').first().fill('Test guest One')
 await p.locator('[name=guest]').last().fill('Test guest Two')
 await p.fill('[name=email]','guest@example.com')
 await shot('registration')
 await p.click('#register .btn')
 await p.waitForSelector('.qr')
 await p.locator('.pass').first().screenshot({path:'ticket.png'})
 assert.equal(await p.locator('.qr').count(),2)
 const source=await p.locator('.qr img').first().getAttribute('src')
 const code=await p.locator('.qr code').first().textContent()
 const qr={name:'test.png',mimeType:'image/png',buffer:Buffer.from(source.split(',')[1],'base64')}
 await p.goto(url+'/#gate/1')
 await p.setInputFiles('#file',qr)
 await p.getByText(/Payment due/).waitFor()
 await p.goto(url+'/#manage/1')
 await p.waitForSelector('#roster')
 await shot('organizer')
 await p.locator('#roster button').first().click()
 await p.click('dialog [data-act^="paid/"]')
 await p.waitForSelector('dialog',{state:'hidden'})
 await p.waitForSelector('#roster')
 const csv=p.waitForEvent('download')
 await act('csv')
 assert.match((await csv).suggestedFilename(),/csv$/)
 await p.goto(url+'/#gate/1')
 await p.setInputFiles('#file',qr)
 await p.getByText(/Admitted · Test guest One/).waitFor()
 await shot('checkin')
 await p.fill('#scan input',code)
 await p.click('#scan .btn')
 await p.getByText(/Already checked in/).waitFor()
 await p.setViewportSize({width:390,height:844})
 for(const [key,selector] of [['about','.portrait'],['faq','.narrow details'],['hosts','.tiles'],['categories','.tiles'],['category/Music','.intro'],['contact','#message']]){
  await p.goto(url+'/#'+key)
  await p.waitForSelector(selector);await fit()
 }
 await p.goto(url+'/#home');await p.waitForSelector('.hero');await fit();await shot('mobile')
 for(const [route,selector] of [['event/2','.ticketType'],['admin','.eventRow'],['manage/2','#roster'],['gate/1','#scan'],['edit','#tiers'],['tickets','#saved .panel']]){
  await p.goto(url+'/#'+route);await p.waitForSelector(selector);await fit()
 }
 await p.click('#saved a');await p.waitForSelector('.pass');await fit()
 await p.goto(url+'/#account')
 await p.fill('[name=password]',password)
 await p.fill('[name=confirm]',password)
 await p.click('#setup button')
 await p.getByText('Create an event draft to get started.').waitFor()
 await p.click('a[href="#edit"]')
 for(const [name,v] of Object.entries({title:'Local event',host:'Studio',city:'Manama',venue:'Gallery',description:'An exhibition',policy:'Doors at 6pm',capacity:'1'}))await p.fill('[name='+name+']',v)
 await p.setInputFiles('#art','clay.webp')
 await p.waitForSelector('#preview')
 await p.click('#edit .btn')
 try{await act('state/Published')}catch(error){
  console.log(errors,await p.locator('main').innerText(),await p.locator(':invalid').evaluateAll(nodes=>nodes.map(n=>[n.name,n.validationMessage])))
  throw error
 }
 await p.waitForSelector('[data-act="state/Paused"]')
 await p.goto(url+'/#home')
 await p.waitForSelector('.heroImage')
 assert.ok(await p.locator('.heroImage').evaluate(async img=>{await img.decode();return img.naturalWidth>0&&img.src.split('/').at(-1).length===41}))
 assert.deepEqual(errors,[])
 console.log('PASS Chrome: browse, filters, group registration, promo pricing, QR image, offline payment, duplicate scan, guest CSV, mobile, owner setup, event creation and publication')
 const admin=(await call('login',{role:'organizer',password})).cookie
 await ok('gate',{password:gatePass},admin)
 const gate=(await call('login',{role:'gate',password:gatePass})).cookie
 assert.equal((await call('report',{id:1},gate)).status,403)
 assert.equal((await call('report',{id:1})).status,403)
 const request=()=>({tier:1,email:'test@example.com',names:['Guest'],qty:1,amount:0,waiting:false,request:randomUUID()})
 const d1=request(),d2=request()
 const results=await Promise.all([call('book',d1),call('book',d2)])
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
 const first=results.find(r=>r.status===200).data
 assert.deepEqual(await ok('book',results[0].status===200?d1:d2),first)
 const waiting=await ok('book',{...request(),waiting:true})
 const receipt=async r=>ok('receipt',r)
 assert.equal((await receipt(waiting)).status,'Waiting')
 assert.equal((await receipt(waiting)).tickets[0].code,undefined)
 const old=(await receipt(first)).tickets[0].code
 await ok('cancel',first)
 assert.equal((await call('checkin',{event:1,code:old},gate)).status,409)
 const promoted=await receipt(waiting)
 assert.equal(promoted.status,'Confirmed')
 const ticket=(await ok('report',{id:1},admin)).tickets.find(t=>t.booking===promoted.id)
 await ok('manage',{action:'reissue',id:promoted.id,ticket:ticket.id,name:'New Guest'},admin)
 assert.equal((await call('checkin',{event:1,code:ticket.code},gate)).status,404)
 const scan={event:1,code:(await receipt(waiting)).tickets[0].code}
 assert.equal((await call('checkin',{...scan,event:2},gate)).status,404)
 const scans=await Promise.all([call('checkin',scan,gate),call('checkin',scan,gate)])
 assert.deepEqual(scans.map(r=>r.status).sort(),[200,409])
 assert.equal((await call('checkin',{...scan,undo:true},gate)).status,403)
 await ok('checkin',{...scan,undo:true},admin)
 await stop();await launch()
 assert.equal((await receipt(waiting)).tickets[0].name,'New Guest')
 assert.equal((await call('report',{id:1},admin)).status,403)
 const again=(await call('login',{role:'organizer',password})).cookie
 const event=(await ok('report',{id:1},again)).event
 await ok('transition',{id:1,state:'Cancelled',revision:event.revision},again)
 assert.equal((await receipt(waiting)).status,'Cancelled')
 const paidEvent=await ok('save',{...event,id:0,title:'Paid event',tiers:[{label:'Standard',price:5250,capacity:12}]},again)
 await ok('transition',{id:paidEvent.id,state:'Published',revision:0},again)
 const paidTier=(await ok('report',paidEvent,again)).tiers[0].id
 await ok('discount',{event:paidEvent.id,code:'SAVE',percent:20,limit:1},again)
 const paidOrder={...request(),code:'SAVE',tier:paidTier,amount:4200}
 const paidTicket=await ok('book',paidOrder)
 assert.equal((await call('book',{...paidOrder,request:randomUUID()})).status,400)
 const paidId=(await receipt(paidTicket)).id
 await ok('manage',{id:paidId,action:'paid'},again)
 await ok('cancel',paidTicket)
 assert.equal((await receipt(paidTicket)).payment,'Refund due')
 await ok('manage',{id:paidId,action:'refund'},again)
 assert.equal((await receipt(paidTicket)).payment,'Refunded')
 await ok('transition',{id:paidEvent.id,state:'Paused',revision:1},again)
 assert.equal((await call('book',{...paidOrder,request:randomUUID()})).status,409)
 console.log('PASS custom cover, coupon usage limit, paid cancellation, refund ledger and paused sales')
 console.log('PASS roles, competition for last seat, retries, waitlist promotion, reissue, cancelled and wrong-event codes, simultaneous check-in, undo, restart, event cancellation')
}finally{
 await browser?.close()
 if(server?.exitCode===null&&server.signalCode===null)await stop()
 rmSync(dir,{recursive:true})
}
