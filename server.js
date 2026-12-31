import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'
import QRCode from 'qrcode'
import {store,token,ensure,categories,images,text} from './store.js'
import {sample} from './sample.js'
const real=store(process.env.DB_PATH||new URL('fold.sqlite',import.meta.url))
const files=new Map(['index.html','style.css','app.js','node_modules/jsqr/dist/jsQR.js',...images.map(x=>x+'.webp')].map(name=>['/'+name.split('/').at(-1),readFileSync(new URL(name,import.meta.url))]))
const sessions=new Map(),attempts=[]
function drop(key){
 const old=sessions.get(key)
 if(old?.demo)old.s.db.close()
 sessions.delete(key)
}
setInterval(()=>{for(const [key,v] of sessions)if(v.expires<Date.now())drop(key)},60000).unref()
function hash(pass,salt=randomBytes(16).toString('hex')){
 ensure(typeof pass==='string'&&pass.length>=10&&pass.length<=128,'Use a password of 10–128 characters.')
 return salt+':'+scryptSync(pass,salt,64).toString('hex')
}
const setting=name=>real.one('SELECT value FROM settings WHERE name=?',name)?.value
const server=createServer(async(req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','same-origin')
 res.setHeader('X-Content-Type-Options','nosniff')
 const send=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 try{
  const origin='http://127.0.0.1:'+server.address().port
  ensure('http://'+req.headers.host===origin,'Use the local link.',403)
  const path=req.url==='/'?'/index.html':req.url
  if(req.method==='GET'&&files.has(path)){
   res.writeHead(200,{'Content-Type':path.endsWith('webp')?'image/webp':path.endsWith('css')?'text/css':path.endsWith('js')?'text/javascript':'text/html; charset=utf-8'})
   return res.end(files.get(path))
  }
  const key=req.headers.cookie?.match(/(?:^|; )fold=([a-f0-9]{36})/)?.[1]
  if(sessions.get(key)?.expires<Date.now())drop(key)
  let current=sessions.get(key)
  if(req.method==='GET'&&/^\/[0-9a-f]{36}\.webp$/.test(path)){
   const cover=(current?.s||real).one('SELECT data FROM covers WHERE id=?',path.slice(1,-5))
   ensure(cover,'Image unavailable.',404)
   res.writeHead(200,{'Content-Type':'image/webp'})
   return res.end(cover.data)
  }
  ensure(req.method==='POST'&&req.headers.origin===origin&&req.headers['content-type']==='application/json','Request denied.',403)
  let raw=''
  req.setEncoding('utf8')
  for await(const chunk of req){raw+=chunk;ensure(raw.length<=(path==='/cover'?2500000:30000),'Request too large.',413)}
  const d=JSON.parse(raw)
  ensure(d&&typeof d==='object','Invalid input.')
  function enter(role,demo=false){
   const sid=token()
   const s=demo?sample():real
   drop(key)
   current={s,role,demo,expires:Date.now()+28800000}
   sessions.set(sid,current)
   res.setHeader('Set-Cookie','fold='+sid+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800')
  }
  if(path==='/demo'){enter('organizer',true);return send({ok:true})}
  if(path==='/logout'){enter('guest');return send({ok:true})}
  if(path==='/setup'){
   ensure(!setting('organizer'),'Organizer already configured.',409)
   real.run('INSERT INTO settings VALUES(?,?)','organizer',hash(d.password))
   enter('organizer');return send({ok:true})
  }
  if(path==='/login'){
   while(attempts.length&&attempts[0]<Date.now()-60000)attempts.shift()
   ensure(attempts.length<10,'Too many attempts. Try again in one minute.',429)
   const role=d.role==='gate'?'gate':'organizer'
   const stored=setting(role)
   if(!stored||!timingSafeEqual(Buffer.from(stored),Buffer.from(hash(d.password,stored.split(':')[0])))){
    attempts.push(Date.now());return send({error:'Invalid credentials or inactive account.'},401)
   }
   enter(role);return send({ok:true})
  }
  if(!current&&path==='/state'&&!setting('organizer'))enter('organizer',true)
  const {s,role,demo}=current||{s:real,role:'guest',demo:false}
  const admin=role==='organizer'
  if(path==='/state'){
   const profiles=s.all("SELECT DISTINCT host, value AS bio FROM events LEFT JOIN settings ON settings.name='bio:'||events.host WHERE state='Published'")
   return send({events:s.catalog(admin),profiles,role,demo,setup:!setting('organizer'),categories,images})
  }
  if(path==='/message'||path==='/bio'){
   if(path==='/bio')ensure(admin,'Organizer access required.',403)
   const host=text(d.host,200,'host',path==='/message')
   if(host)ensure(s.one("SELECT id FROM events WHERE host=? AND state='Published'",host),'Choose a listed host.')
   if(path==='/bio'){
    s.run('INSERT OR REPLACE INTO settings(name,value) VALUES(?,?)','bio:'+host,text(d.bio,600,'biography'))
    return send({ok:true})
   }
   const email=text(d.email,254,'email').toLowerCase()
   ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter a valid email.')
   ensure(s.one('SELECT count(*) AS n FROM enquiries WHERE email=? AND created>?',email,Date.now()-60000).n<4,'Please wait a minute before sending again.',429)
   const ref=token().slice(0,12)
   s.run('INSERT INTO enquiries(ref,created,name,email,host,message) VALUES(?,?,?,?,?,?)',ref,Date.now(),text(d.name,90,'name'),email,host,text(d.message,2000,'message'))
   return send({ref})
  }
  if(path==='/quote')return send(s.quote(d))
  if(path==='/book')return send(s.book(d))
  if(path==='/receipt'){
   const r=s.receipt(d.secret)
   for(const ticket of r.tickets)if(ticket.code)ticket.qr=await QRCode.toDataURL(ticket.code,{margin:4,width:256,errorCorrectionLevel:'M'})
   return send(r)
  }
  if(path==='/cancel')return send(s.manage({secret:d.secret,action:'cancel'},false))
  if(path==='/checkin'){
   ensure(admin||role==='gate','Staff access required.',403)
   return send(s.checkin(d,admin))
  }
  ensure(admin,'Organizer access required.',403)
  if(path==='/inbox')return send(s.all('SELECT * FROM enquiries ORDER BY closed,created DESC'))
  if(path==='/resolve'){
   s.run('UPDATE enquiries SET closed=? WHERE ref=?',d.closed==='1'?1:0,text(d.ref,12,'reference'))
   return send({ok:true})
  }
  if(path==='/cover'){
   const bytes=Buffer.from(d.data,'base64')
   ensure(bytes.length>=24&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP','Choose a valid cover image.')
   const id=token()
   s.run('INSERT INTO covers VALUES(?,?)',id,bytes)
   return send({id})
  }
  if(path==='/gate'){
   ensure(!demo,'Use your private workspace to set a gate password.')
   real.run("INSERT OR REPLACE INTO settings VALUES('gate',?)",hash(d.password))
   for(const [k,v] of sessions)if(v.role==='gate')drop(k)
   return send({ok:true})
  }
  if(path==='/save')return send(s.save(d))
  if(path==='/transition')return send(s.transition(d))
  if(path==='/discount')return send(s.discount(d))
  if(path==='/report')return send(s.report(d.id))
  if(path==='/manage')return send(s.manage(d,true))
  send({error:'Unknown action.'},404)
 }catch(e){
  if(e.status)return send({error:e.message},e.status)
  if(e instanceof TypeError||e instanceof SyntaxError||e.message.includes('UNIQUE constraint'))return send({error:'Check your entries and avoid duplicate codes.'},400)
  console.error(e.message);send({error:'Server error. Review your request before retrying.'},500)
 }
})
server.listen(Number(process.env.PORT??3250),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
