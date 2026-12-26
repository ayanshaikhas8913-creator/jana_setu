import {issueCapture,useCapture,locationLabel} from '../apps/api/capture'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {hash,openStore} from '../apps/api/store'
import {Denied,Stale} from '../apps/api/work'
import type {Action,Role} from '../packages/contracts/work'

test('shared case, role checks, extensions, review, dissent, repeat and escalation',async t=>{
 const {db,send,work}=await openStore()
 t.after(()=>db.close())
 async function file(){
   const session=randomUUID()
   let version=0
   for(const input of ['Yes','pothole','Yes','Chandan Nagar'])
     await send({session,input,message:randomUUID(),version:version++})
   return {session,...await send({session,input:'Yes',message:randomUUID(),version})}
 }
 const a=await file(),b=await file()
 assert.equal(a.token,b.token)
 const code=a.code!
 const detail=()=>work.detail('Dispatcher',code)
 const officer='Asha Rao'
 const doAction=async(role:Role,action:Action)=>work.change({code,role,action,version:(await detail()).version,note:'Surface has been repaired',officer})
 assert.equal((await detail()).reporters,2)
 await assert.rejects(doAction(officer,'assign'),Denied)
 await doAction('Dispatcher','assign')
 await assert.rejects(work.detail('Dev Shah',code),Denied)
 await assert.rejects(work.change({code,role:officer,action:'start',version:1,note:''}),Stale)
 await doAction(officer,'start')
 const data={code,version:(await detail()).version}
 await assert.rejects(issueCapture(db,'Dev Shah',data,false))
 const challenge=await issueCapture(db,officer,data,false)
 await assert.rejects(db.transaction(tx=>useCapture(tx,challenge.id,'Dev Shah',code,data.version)))
 await db.transaction(tx=>useCapture(tx,challenge.id,officer,code,data.version))
 await assert.rejects(db.transaction(tx=>useCapture(tx,challenge.id,officer,code,data.version)))
 const expired=await issueCapture(db,officer,data,false)
 await db.query("UPDATE capture_challenges SET issued=now()-interval '6 minutes' WHERE id=$1",[expired.id])
 await assert.rejects(db.transaction(tx=>useCapture(tx,expired.id,officer,code,data.version)))
 assert.equal(locationLabel(150,10),'Within 150 m')
 assert.equal(locationLabel(151,10),'Outside 150 m')
 assert.equal(locationLabel(50,100),'Low GPS accuracy')
 await doAction(officer,'extend')
 await doAction('Supervisor','approve')
 const c=await detail()
 assert.equal(Date.parse(c.due_at)-Date.parse(c.registered_at),72*3600000)
 await doAction(officer,'proof')
 await doAction('Supervisor','reject')
 await doAction(officer,'proof')
 await doAction('Supervisor','accept')
 assert.equal((await work.timeline(hash(a.token!))).canVote,false)
 const vote=(session:string,answer:boolean,round=2)=>work.vote({session,answer,round,code})
 await assert.rejects(vote(randomUUID(),true),Denied)
 await vote(a.session,true)
 await assert.rejects(vote(a.session,true),Denied)
 assert.equal((await detail()).state,'Awaiting citizen')
 await vote(b.session,false)
 assert.equal((await detail()).state,'Reopened')
 await doAction(officer,'start')
 await doAction(officer,'proof')
 await doAction('Supervisor','accept')
 await assert.rejects(vote(a.session,true),Stale)
 await vote(a.session,true,3)
 await vote(b.session,true,3)
 assert.equal((await detail()).state,'Resolved')
 const next=await file()
 assert.notEqual(next.code,code)
 const repeat=await work.detail('Dispatcher',next.code!)
 assert.equal(repeat.excluded,officer)
 await assert.rejects(work.change({code:next.code!,role:'Dispatcher',action:'assign',officer,note:'',version:repeat.version}),Denied)
 await db.exec("UPDATE problems SET due_at=now()-interval '1 hour'")
 await work.sweep()
 await work.sweep()
 assert.equal((await work.detail('Supervisor',next.code!)).events.filter(e=>e.kind==='Deadline exceeded').length,1)
})
