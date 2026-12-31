import {randomUUID} from 'node:crypto'
import {store} from './store.js'
export function sample(){
 const s=store(':memory:')
 const events=[
 ['Afterglow Live','Music','concert','Harbour Stage','Manama',8,19,'A night of electronic music under the open sky. Catch three live sets as the sun goes down, then stay for the closing DJ set by the waterfront.','Harbour Sessions','Doors open at 6 pm. Ages 18+. Bring your ticket and photo ID. Step-free entry is available at the east gate.',[['General admission',12,120],['Front row',25,24]]],
 ['Clay & Coffee','Workshops','clay','Palm Ceramics','Saar',3,10,'Spin a bowl on the wheel with a studio potter, then finish it with a glaze of your choice. Includes clay, firing and coffee. No prior experience needed.','Palm Studio','Arrive ten minutes early. Aprons provided. Your piece can be collected two weeks after firing.',[['Studio seat',18,12]]],
 ['Souq After Dark','Food','market','Old Town Courtyard','Muharraq',5,18,'An evening of street food, small-batch makers and open-air music in a lantern-lit courtyard. Entry is free. Food is purchased separately at the stalls.','Courtyard Collective','Family friendly. Reserve a ticket for each visitor. Accessible seating is available.',[['Entry',0,100]]],
 ['Bahrain Bay 5K','Sports','run','Waterfront promenade','Manama',12,6,'Join a relaxed five-kilometre community run along the waterfront. Pick up your number at the start, meet your pace group and enjoy breakfast after the finish.','Bay Run Club','Check-in opens at 5:15 am. Bring your own water bottle. Walkers are welcome.',[['Runner',5,60],['Community walk',0,40]]]
 ]
 for(const [title,category,cover,venue,city,days,hour,description,host,policy,types] of events){
  const starts=Date.parse(new Date(Date.now()+days*86400000+10800000).toISOString().slice(0,10)+'T'+String(hour).padStart(2,'0')+':00:00+03:00')
  const {id}=s.save({title,category,cover,venue,city,starts,ends:starts+10800000,description,host,policy,tiers:types.map(([label,price,capacity])=>({label,price:price*1000,capacity}))})
  s.transition({id,state:'Published',revision:0})
  const tier=s.report(id).tiers[0]
  if(id===1)s.discount({event:id,code:'FOLD20',percent:20,limit:30})
  for(const [i,name] of ['Ali','Lina','Noor','Maya','Sam','Amal'].entries()){
   const qty=id===2?2:1+i%3
   const b=s.book({tier:tier.id,qty,amount:tier.price*qty,waiting:false,names:Array.from({length:qty},(_,j)=>name+' Guest '+(j+1)),email:name.toLowerCase()+'@example.com',request:randomUUID()})
   const receipt=s.receipt(b.secret)
   if(tier.price&&i<4)s.manage({id:receipt.id,action:'paid'},true)
  }
 }
 return s
}
