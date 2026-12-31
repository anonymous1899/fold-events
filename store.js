import {DatabaseSync} from 'node:sqlite'
import {randomBytes} from 'node:crypto'

export const token=()=>randomBytes(18).toString('hex')
export function ensure(condition,message,status=400){
 if(!condition)throw Object.assign(new Error(message),{status})
}
export function text(v,max,label,optional=false){
 const s=typeof v==='string'?v.trim():''
 ensure((optional||s)&&s.length<=max,`Check ${label} (maximum ${max} characters).`)
 return s
}
function integer(n,min,max){
 ensure(Number.isSafeInteger(n)&&n>=min&&n<=max,`Enter a whole number between ${min} and ${max}.`)
 return n
}
export const images=['concert','clay','market','run']
export const categories=['Music','Workshops','Food','Sports','Business','Arts','Community']
export function store(path){
 const db=new DatabaseSync(path)
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY,value TEXT);
 CREATE TABLE IF NOT EXISTS enquiries(ref TEXT PRIMARY KEY,created INTEGER,name TEXT,email TEXT,host TEXT,message TEXT,closed INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS covers(id TEXT PRIMARY KEY,data BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,title TEXT,category TEXT,cover TEXT,venue TEXT,city TEXT,starts INTEGER,ends INTEGER,description TEXT,host TEXT,policy TEXT,state TEXT,revision INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS tiers(id INTEGER PRIMARY KEY,event INTEGER REFERENCES events,label TEXT,price INTEGER,capacity INTEGER);
 CREATE TABLE IF NOT EXISTS discounts(id INTEGER PRIMARY KEY,event INTEGER REFERENCES events,code TEXT,percent INTEGER,usageLimit INTEGER,active INTEGER DEFAULT 1,UNIQUE(event,code));
 CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY,secret TEXT UNIQUE,request TEXT UNIQUE,tier INTEGER REFERENCES tiers,email TEXT,qty INTEGER,amount INTEGER,discount INTEGER REFERENCES discounts,status TEXT,payment TEXT,created INTEGER);
 CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY,booking INTEGER REFERENCES bookings,name TEXT,code TEXT UNIQUE,admitted INTEGER);
 CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY,event INTEGER REFERENCES events,at INTEGER,actor TEXT,detail TEXT);
 CREATE INDEX IF NOT EXISTS by_event ON tiers(event);
 CREATE INDEX IF NOT EXISTS by_tier ON bookings(tier,status);
 CREATE INDEX IF NOT EXISTS by_booking ON tickets(booking);
 CREATE INDEX IF NOT EXISTS by_time ON activity(event,at);`)
 const all=(sql,...a)=>db.prepare(sql).all(...a)
 const one=(sql,...a)=>db.prepare(sql).get(...a)
 const run=(sql,...a)=>db.prepare(sql).run(...a).lastInsertRowid
 function tx(fn){
  db.exec('BEGIN IMMEDIATE')
  try{const result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}
 }
 function log(event,actor,detail){run('INSERT INTO activity(event,at,actor,detail) VALUES(?,?,?,?)',event,Date.now(),actor,detail)}
 function get(id){
  const event=one('SELECT * FROM events WHERE id=?',id)
  ensure(event,'Event not found.',404)
  return event
 }
 function tiers(id){
  return all(`SELECT t.*,capacity-COALESCE(SUM(CASE WHEN b.status='Confirmed' THEN b.qty ELSE 0 END),0) AS free,
  COALESCE(SUM(CASE WHEN b.status='Waiting' THEN b.qty ELSE 0 END),0) AS waiting
  FROM tiers t LEFT JOIN bookings b ON b.tier=t.id WHERE t.event=? GROUP BY t.id ORDER BY t.id`,id)
 }
 function catalog(admin=false){
  return all('SELECT * FROM events '+(admin?'':"WHERE state!='Draft'")+' ORDER BY starts').map(e=>({...e,tiers:tiers(e.id)}))
 }
 function save(d){
  return tx(()=>{
   const values=[text(d.title,75,'title'),d.category,d.cover,text(d.venue,100,'venue'),text(d.city,60,'city'),d.starts,d.ends,text(d.description,2400,'description'),text(d.host,100,'organizer'),text(d.policy,700,'entry information')]
   ensure((images.includes(d.cover)||one('SELECT id FROM covers WHERE id=?',d.cover))&&categories.includes(d.category),'Select a category and cover.')
   ensure(Number.isSafeInteger(d.starts)&&Number.isSafeInteger(d.ends)&&d.ends>d.starts&&d.ends<4102444800000&&d.starts>Date.now(),'Choose a future date with an end after the start.')
   ensure(Array.isArray(d.tiers)&&d.tiers.length>0&&d.tiers.length<=10,'Add 1–10 ticket types.')
   let id=d.id
   if(id){
    const current=get(id)
    ensure(current.revision===d.revision&&current.state!=='Cancelled'&&current.starts>Date.now(),'Event changed or closed. Refresh before editing.',409)
    run('UPDATE events SET title=?,category=?,cover=?,venue=?,city=?,starts=?,ends=?,description=?,host=?,policy=?,revision=revision+1 WHERE id=?',...values,id)
   }else id=run("INSERT INTO events(title,category,cover,venue,city,starts,ends,description,host,policy,state) VALUES(?,?,?,?,?,?,?,?,?,?, 'Draft')",...values)
   const existing=tiers(id),labels=new Set()
   for(const t of d.tiers){
    const label=text(t.label,42,'ticket name')
    ensure(!labels.has(label.toLowerCase()),'Ticket types need distinct names.')
    labels.add(label.toLowerCase())
    integer(t.capacity,1,100000);integer(t.price,0,99999999)
    if(t.id){
     const index=existing.findIndex(x=>x.id===t.id)
     ensure(index!==-1,'Invalid ticket type.')
     const [old]=existing.splice(index,1)
     ensure(t.capacity>=old.capacity-old.free,'Capacity cannot be less than confirmed seats.')
     ensure(!one("SELECT id FROM bookings WHERE tier=? AND status='Waiting' AND qty>?",t.id,t.capacity),'Capacity must fit the largest waitlisted group.')
     run('UPDATE tiers SET label=?,price=?,capacity=? WHERE id=?',label,t.price,t.capacity,t.id)
    }else run('INSERT INTO tiers(event,label,price,capacity) VALUES(?,?,?,?)',id,label,t.price,t.capacity)
   }
   ensure(!existing.length,'Existing ticket types cannot be removed.')
   log(id,'Organizer',d.id?'Updated event':'Created draft')
   promote(id)
   return {id}
  })
 }
 function promote(id){
  const event=get(id)
  if(event.state!=='Published'||event.starts<=Date.now())return
  for(const t of tiers(id)){
   let free=t.free
   for(const b of all("SELECT * FROM bookings WHERE tier=? AND status='Waiting' ORDER BY id",t.id)){
    if(b.qty>free)break
    run("UPDATE bookings SET status='Confirmed',payment=? WHERE id=?",b.amount?'Due':'Free',b.id)
    free-=b.qty
    log(id,'System','Promoted waitlist booking #'+b.id)
   }
  }
 }
 function transition(d){
  return tx(()=>{
   const e=get(d.id)
   ensure(e.revision===d.revision,'Event changed. Refresh before continuing.',409)
   ensure(({Draft:['Published'],Published:['Paused','Cancelled'],Paused:['Published','Cancelled']}[e.state]||[]).includes(d.state),'Invalid event status.')
   ensure(e.ends>Date.now()&&(d.state!=='Published'||e.starts>Date.now()),'Event is closed.')
   if(d.state==='Cancelled'){
    ensure(!one('SELECT k.id FROM tickets k JOIN bookings b ON k.booking=b.id JOIN tiers t ON b.tier=t.id WHERE t.event=? AND k.admitted IS NOT NULL',e.id),'An event with checked-in guests cannot be cancelled.')
    run(`UPDATE bookings SET status='Cancelled',payment=CASE WHEN payment='Paid' THEN 'Refund due' ELSE 'Void' END WHERE status!='Cancelled' AND tier IN (SELECT id FROM tiers WHERE event=?)`,e.id)
   }
   run('UPDATE events SET state=?,revision=revision+1 WHERE id=?',d.state,e.id)
   log(e.id,'Organizer',d.state+' event')
   promote(e.id)
   return {id:e.id}
  })
 }
 function discount(d){
  return tx(()=>{
   const e=get(d.event)
   if(d.id){
    const c=one('SELECT * FROM discounts WHERE id=? AND event=?',d.id,e.id)
    ensure(c,'Discount not found.')
    run('UPDATE discounts SET active=1-active WHERE id=?',c.id)
    log(e.id,'Organizer','Changed coupon '+c.code)
   }else{
    const code=text(d.code,20,'discount code').toUpperCase()
    ensure(/^[A-Z0-9-]{3,20}$/.test(code),'Use 3–20 letters, numbers or hyphens.')
    run('INSERT INTO discounts(event,code,percent,usageLimit) VALUES(?,?,?,?)',e.id,code,integer(d.percent,1,100),integer(d.limit,1,100000))
    log(e.id,'Organizer','Created coupon '+code)
   }
   return {id:e.id}
  })
 }
 const coupons=id=>all(`SELECT c.*, (SELECT count(*) FROM bookings WHERE discount=c.id AND status!='Cancelled') AS used FROM discounts c WHERE event=?`,id)
 function quote(d){
  const t=one('SELECT * FROM tiers WHERE id=?',d.tier)
  ensure(t,'Ticket type not found.')
  const event=get(t.event)
  ensure(event.state==='Published'&&event.starts>Date.now(),'Registration is closed.',409)
  const qty=integer(d.qty,1,Math.min(t.capacity,10))
  const code=text(d.code,20,'discount code',true).toUpperCase()
  const coupon=code?coupons(event.id).find(c=>c.code===code&&c.active&&c.used<c.usageLimit):null
  ensure(!code||coupon,'That code is invalid or exhausted.')
  const availability=tiers(t.event).find(x=>x.id===t.id)
  const waiting=availability.free<qty||availability.waiting>0
  return {amount:Math.round(t.price*qty*(100-(coupon?.percent||0))/100),coupon:coupon?.id||null,waiting,event:t.event,qty}
 }
 function book(d){
  return tx(()=>{
   ensure(/^[a-f0-9-]{36}$/.test(d.request),'Invalid booking request.')
   const existing=one('SELECT secret FROM bookings WHERE request=?',d.request)
   if(existing)return existing
   const q=quote(d)
   ensure(d.amount===q.amount&&q.waiting===d.waiting,'Availability or price changed. Review and submit again.',409)
   const email=text(d.email,200,'email').toLowerCase()
   ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter a valid email.')
   ensure(Array.isArray(d.names)&&d.names.length===q.qty,'Enter each guest name.')
   const secret=token()
   const id=run('INSERT INTO bookings(secret,request,tier,email,qty,amount,discount,status,payment,created) VALUES(?,?,?,?,?,?,?,?,?,?)',secret,d.request,d.tier,email,q.qty,q.amount,q.coupon,q.waiting?'Waiting':'Confirmed',q.waiting?'Pending':q.amount?'Due':'Free',Date.now())
   for(const name of d.names)run('INSERT INTO tickets(booking,name,code) VALUES(?,?,?)',id,text(name,80,'guest name'),randomBytes(10).toString('hex').toUpperCase())
   log(q.event,'Guest',(q.waiting?'Waitlisted':'Registered')+' #'+id+' · '+q.qty+' seats')
   return {secret}
  })
 }
 function receipt(secret){
  const b=one('SELECT id,tier,email,qty,amount,status,payment,created FROM bookings WHERE secret=?',secret)
  ensure(b,'Booking not found. Check the private reference.',404)
  const tier=one('SELECT * FROM tiers WHERE id=?',b.tier)
  const tickets=all('SELECT name,code,admitted FROM tickets WHERE booking=?',b.id)
  if(b.status!=='Confirmed')tickets.forEach(k=>delete k.code)
  return {...b,tier,event:get(tier.event),tickets}
 }
 function manage(d,admin){
  return tx(()=>{
   const b=admin?one('SELECT * FROM bookings WHERE id=?',d.id):one('SELECT * FROM bookings WHERE secret=?',d.secret)
   ensure(b,'Unknown booking.',404)
   const e=get(one('SELECT event FROM tiers WHERE id=?',b.tier).event)
   if(d.action==='cancel'){
    ensure(b.status!=='Cancelled'&&(admin||Date.now()<e.starts),'This booking cannot be cancelled.',409)
    ensure(!one('SELECT id FROM tickets WHERE booking=? AND admitted IS NOT NULL',b.id),'Cannot cancel a checked-in booking.',409)
    run("UPDATE bookings SET status='Cancelled', payment=? WHERE id=?",b.payment==='Paid'?'Refund due':'Void',b.id)
    promote(e.id)
   }else{
    ensure(admin,'Organizer required.',403)
    if(d.action==='reissue'){
     ensure(b.status==='Confirmed','Booking is not confirmed.')
     const k=one('SELECT * FROM tickets WHERE booking=? AND id=?',b.id,d.ticket)
     ensure(k&&!k.admitted,'Ticket already used or missing.')
     run('UPDATE tickets SET name=?,code=? WHERE id=?',text(d.name,80,'guest name'),randomBytes(10).toString('hex').toUpperCase(),k.id)
    }else{
     ensure((d.action==='paid'&&b.payment==='Due')||(d.action==='refund'&&b.payment==='Refund due'),'Payment state changed.',409)
     run('UPDATE bookings SET payment=? WHERE id=?',d.action==='paid'?'Paid':'Refunded',b.id)
    }
   }
   log(e.id,admin?'Organizer':'Guest',d.action+' · booking #'+b.id)
   return {id:e.id}
  })
 }
 function checkin(d,admin){
  return tx(()=>{
   const k=one('SELECT k.*,b.status,b.payment,t.event,t.label FROM tickets k JOIN bookings b ON k.booking=b.id JOIN tiers t ON t.id=b.tier WHERE k.code=?',text(d.code,40,'ticket code').toUpperCase())
   ensure(k&&k.event===d.event,'Invalid ticket for this event.',404)
   const event=get(k.event)
   ensure(k.status==='Confirmed'&&event.state!=='Cancelled','Ticket is not active.',409)
   ensure(['Paid','Free'].includes(k.payment),'Payment due. Ask the organizer to record collection.',409)
   if(d.undo)ensure(admin&&k.admitted,'Only an organizer can undo a check-in.',403)
   else{
    ensure(!k.admitted,'Already checked in · '+k.name,409)
    ensure(event.ends>Date.now(),'Event has ended.',409)
   }
   run('UPDATE tickets SET admitted=? WHERE id=?',d.undo?null:Date.now(),k.id)
   log(k.event,admin?'Organizer':'Gate',(d.undo?'Undid check-in':'Checked in')+' · ticket #'+k.id)
   return {name:k.name,label:k.label}
  })
 }
 function report(id){
  const event=get(id)
  const bookings=all('SELECT b.*,t.label FROM bookings b JOIN tiers t ON b.tier=t.id WHERE t.event=? ORDER BY b.id DESC',id)
  const tickets=all('SELECT k.* FROM tickets k JOIN bookings b ON k.booking=b.id JOIN tiers t ON t.id=b.tier WHERE t.event=?',id)
  return {event,tiers:tiers(id),bookings,tickets,coupons:coupons(id),activity:all('SELECT * FROM activity WHERE event=? ORDER BY id DESC',id)}
 }
 return {db,run,one,all,save,transition,discount,quote,book,receipt,manage,checkin,report,catalog}
}
