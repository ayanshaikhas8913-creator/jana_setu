import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openStore} from '../apps/api/store'
import {staffSessions} from '../apps/api/identity'
import {apply,decide,departmentQueue,member} from '../apps/api/team'
import {Denied} from '../apps/api/work'
import {help} from '../apps/api/desk-help'

test('staff approval, head uniqueness, departmental dispatch and revocation',async t=>{
 const {db,work,send}=await openStore()
 t.after(()=>db.close())
 const sessions=staffSessions(db)
 async function request(position:'Head'|'Officer',department:'Public Works'|'Parks'){
   const subject=randomUUID(),email=subject+'@indoreinstitute.com'
   const token=await sessions.issue('Viewer',subject,email)
   const details={name:'Staff test',position,department}
   await apply(db,subject,email,details)
   await assert.rejects(apply(db,subject,email,details))
   const {id,state}=(await member(db,subject))!
   assert.equal(state,'Pending')
   await assert.rejects(decide(db,subject,{id,state:'Approved'}))
   await decide(db,'supervisor',{id,state:'Approved'})
   assert.equal(await sessions.resolve(token),undefined)
   await assert.rejects(decide(db,'supervisor',{id,state:'Approved'}))
   return {subject,id}
 }
 const head=await request('Head','Public Works')
 await assert.rejects(request('Head','Public Works'),/Conflict/)
 const parks=await request('Head','Parks')
 const officer=await request('Officer','Public Works')
 const other=await request('Officer','Parks')
 const session=randomUUID()
 let version=0
 for(const input of ['Yes','pothole','Yes','Chandan Nagar','Yes'])await send({session,input,message:randomUUID(),version:version++})
 const queue=await departmentQueue(db,'Public Works')
 assert.equal(queue.people.length,1)
 assert.equal((await departmentQueue(db,'Parks')).cases.length,0)
 const [c]=await work.list('Dispatcher')
 const role=`Officer #${officer.id}` as const
 const assign={code:c.code,version:c.version,action:'assign',note:'',role:'Dispatcher',officer:role} as const
 await assert.rejects(work.change(assign),Denied)
 await assert.rejects(work.change(assign,parks.id),Denied)
 await assert.rejects(work.change({...assign,officer:`Officer #${other.id}`},head.id),Denied)
 await work.change(assign,head.id)
 const mine=await work.detail(role,c.code)
 assert.equal(mine.owner_name,role)
 await work.change({role,action:'start',code:c.code,version:mine.version,note:''})
 const token=await sessions.issue(role,officer.subject)
 await decide(db,'supervisor',{id:officer.id,state:'Revoked'})
 assert.equal(await sessions.resolve(token),undefined)
 assert.equal((await departmentQueue(db,'Public Works')).people.length,0)
})
test('desk help filters contact details and uses only workflow prompts',async t=>{
 assert.match((await help('assign work','')).answer,/heads/)
 const mock=t.mock.method(globalThis,'fetch',async (_url:string,init:RequestInit)=>{
   assert.equal(JSON.parse(String(init.body)).contents[0].parts[0].text,'How to assign?')
   return Response.json({candidates:[{content:{parts:[{text:'Ask the department head.'}]}}]})
 })
 await help('person@example.com','test')
 assert.equal(mock.mock.callCount(),0)
 assert.equal((await help('How to assign?','test')).ai,true)
 assert.equal(mock.mock.callCount(),1)
})
