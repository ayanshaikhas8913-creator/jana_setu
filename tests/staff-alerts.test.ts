import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openStore} from '../apps/api/store'
import {digest,staffSessions} from '../apps/api/identity'
import {deliver,pendingWork,staffAlerts,staffPreference} from '../apps/api/alerts'
import type {Job} from '../apps/api/jobs'
import {apply,decide} from '../apps/api/team'

test('trusted device idle and absolute expiry, department scope and delayed push after logout',async t=>{
 const {db,send,work}=await openStore()
 t.after(()=>db.close())
 const auth=staffSessions(db)
 const normal=await auth.issue('Dispatcher','normal')
 const remembered=await auth.issue('Dispatcher','trusted',undefined,true)
 const admin=await auth.issue('Supervisor','admin',undefined,true)
 await db.query("UPDATE access_sessions SET seen=now()-interval '2 hours',issued=now()-interval '3 hours'")
 assert.equal(await auth.resolve(normal),undefined)
 assert.equal(await auth.resolve(admin),undefined)
 assert.equal(await auth.resolve(remembered),'Dispatcher')
 await db.query("UPDATE access_sessions SET issued=now()-interval '8 days'")
 assert.equal(await auth.resolve(remembered),undefined)
 await apply(db,'head','dummy@example.org',{name:'Test head',position:'Head',department:'Public Works'})
 await decide(db,'admin',{id:1,state:'Approved'})
 const head=await auth.issue('Viewer','head')
 await apply(db,'officer','testing@example.org',{name:'Test worker',position:'Officer',department:'Public Works'})
 await decide(db,'admin',{id:2,state:'Approved'})
 const officer=await auth.issue('Officer #2','officer')
 const config={subject:'https://example.org',publicKey:'test',privateKey:'test'}
 for(const token of [head,officer]){
   const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/'+randomUUID(),keys:{auth:'a'.repeat(22),p256dh:'b'.repeat(87)}}
   await staffPreference(db,digest(token),{subscription},config.publicKey)
 }
 const session=randomUUID()
 let version=0
 for(const input of ['Yes','pothole','Yes','Sirpur','Yes'])await send({session,input,version:version++,message:randomUUID()})
 assert.equal((await pendingWork(db,'Head','Public Works')).length,1)
 assert.equal((await staffAlerts(db,'Head','Parks')).length,0)
 const [row]=await work.list('Dispatcher')
 const jobs=async()=>(await db.query<Job>("SELECT * FROM jobs WHERE kind='push'")).rows
 assert.equal((await jobs()).length,1)
 let sent=0
 const mock=async()=>{sent++;return {statusCode:201,headers:{},body:''}}
 const [job]=await jobs()
 await deliver(db,job,config,mock)
 assert.equal(sent,1)
 await auth.logout(head)
 await deliver(db,job,config,mock)
 assert.equal(sent,1)
 await work.change({code:row.code,version:row.version,action:'assign',role:'Dispatcher',officer:'Officer #2',note:''},1)
 assert.equal((await jobs()).length,2)
 assert.equal((await pendingWork(db,'Officer #2')).length,1)
 assert.equal((await pendingWork(db,'Dev Shah')).length,0)
})
