import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openStore} from '../apps/api/store'
import {drain,type Job} from '../apps/api/jobs'
import {citizenAlerts,deliver,preference,pushRequest,staffAlerts} from '../apps/api/alerts'
import {ownData} from '../apps/api/privacy'
import {notices} from '../apps/api/operations'

const sub={endpoint:'https://fcm.googleapis.com/fcm/send/fixture',keys:{auth:'a'.repeat(22),p256dh:'b'.repeat(87)}}
const config={subject:'https://example.invalid',publicKey:'dummy',privateKey:'dummy'}

test('subscriptions only allow supported push providers',()=>{
 const body={session:randomUUID(),device:randomUUID(),subscription:sub}
 assert.ok(pushRequest.safeParse(body).success)
 for(const endpoint of ['https://localhost/push','https://fcm.googleapis.com.invalid/foo','https://user@fcm.googleapis.com/a','http://fcm.googleapis.com/foo']){
   assert.equal(pushRequest.safeParse({...body,subscription:{...sub,endpoint}}).success,false)
 }
})

test('private alert history, staff access, deadline deduplication, delivery retries and withdrawal',async t=>{
 const {db,send,work}=await openStore()
 t.after(()=>db.close())
 const session=randomUUID(), device=randomUUID()
 let version=0
 for(const input of ['Yes','pothole','Yes','Sirpur'])
   await send({session,input,version:version++,message:randomUUID()})
 const code=(await send({session,version,input:'Yes',message:randomUUID()})).code!
 const enable=()=>preference(db,{session,device,subscription:sub},config.publicKey)
 await assert.rejects(preference(db,{session:randomUUID(),device,subscription:sub},config.publicKey))
 assert.ok((await enable()).enabled)
 const role='Dispatcher'
 await work.change({code,role,action:'assign',officer:'Dev Shah',note:'Private internal note',version:(await work.detail(role,code)).version})
 const assigned=await staffAlerts(db,'Dev Shah')
 assert.equal(assigned[0].kind,'Assigned')
 assert.ok(!JSON.stringify(assigned).includes('Private internal note'))
 assert.deepEqual(await staffAlerts(db,'Ira Sen'),[])
 assert.equal((await citizenAlerts(db,[session]))[0].kind,'Assigned')
 assert.deepEqual(await citizenAlerts(db,[randomUUID()]),[])
 let sent=0
 const run=async(job:Job)=>{
   if(job.kind!=='push')return
   await deliver(db,job,config,async(_,message)=>{
     sent++
     assert.equal(message,'Open My reports to review a new update.')
     if(sent===1)throw Error('offline')
     return {statusCode:201,headers:{},body:''}
   })
 }
 await drain(db,run)
 assert.equal(sent,1)
 await db.exec("UPDATE jobs SET available_at=now() WHERE kind='push'")
 await drain(db,run)
 assert.equal(sent,2)
 await db.exec("UPDATE problems SET due_at=now()+interval '1 hour'")
 await work.sweep()
 await work.sweep()
 assert.equal((await staffAlerts(db,'Supervisor')).filter(e=>e.kind==='Deadline approaching').length,1)
 const inbox=await notices(db,{session})
 await notices(db,{session,readThrough:inbox.seq})
 await drain(db,run)
 assert.equal(sent,2)
 await db.exec("UPDATE problems SET due_at=now()-interval '1 hour'")
 await work.sweep()
 assert.equal((await staffAlerts(db,'Supervisor'))[0].kind,'Deadline exceeded')
 await drain(db,async job=>{
   if(job.kind==='push')await deliver(db,job,config,async()=>{throw {statusCode:410}})
 })
 assert.equal((await preference(db,{session,device},config.publicKey)).enabled,false)
 await enable()
 await work.change({role:'Dev Shah',action:'start',code,note:'',version:(await work.detail(role,code)).version})
 await preference(db,{session,device,subscription:null},config.publicKey)
 await enable()
 await drain(db,run)
 assert.equal(sent,2)
 await work.change({role:'Dev Shah',action:'proof',code,note:'Repairs completed',version:(await work.detail(role,code)).version})
 await ownData(db,{session,action:'withdraw'})
 await drain(db,run)
 assert.equal(sent,2)
 assert.equal((await enable()).enabled,false)
 assert.equal((await db.query('SELECT subscription FROM push_devices')).rows[0].subscription,null)
})
