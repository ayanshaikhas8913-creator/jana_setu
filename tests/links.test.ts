import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openStore} from '../apps/api/store'
import {ownData} from '../apps/api/privacy'
import {linkReport} from '../apps/api/report-links'
import {ForbiddenException} from '@nestjs/common'

test('one-use codes preserve individual access on merged reports',async t=>{
 const {db,send}=await openStore()
 t.after(()=>db.close())
 async function file(){
   const session=randomUUID()
   let version=0
   for(const input of ['Yes','pothole','Yes','Chandan Nagar'])
     await send({session,input,message:randomUUID(),version:version++})
   const request={session,input:'Yes',message:randomUUID(),version}
   const [first,retry]=await Promise.all([send(request),send(request)])
   assert.ok(first.token)
   assert.equal(first.token,retry.token)
   return {session,token:first.token}
 }
 const a=await file(),b=await file()
 assert.equal(a.token,b.token)
 const issue=async()=> (await linkReport(db,{action:'issue',session:b.session})).code!
 const redeem=(code:string)=>linkReport(db,{action:'redeem',code})
 await assert.rejects(linkReport(db,{action:'issue',session:randomUUID()}),ForbiddenException)
 const old=await issue(),code=await issue()
 await assert.rejects(redeem(old),ForbiddenException)
 const attempts=await Promise.allSettled([redeem(code),redeem(code)])
 assert.deepEqual(attempts.filter(r=>r.status==='fulfilled').map(r=>r.value),[b])
 assert.ok(attempts.some(r=>r.status==='rejected'&&r.reason instanceof ForbiddenException))
 const cancelled=await issue()
 await linkReport(db,{action:'cancel',session:b.session})
 await assert.rejects(redeem(cancelled),ForbiddenException)
 const expired=await issue()
 await db.query("UPDATE report_links SET expires_at=now()-interval '1 minute'")
 await assert.rejects(redeem(expired),ForbiddenException)
 const pending=await issue()
 await ownData(db,{action:'withdraw',session:b.session})
 await assert.rejects(redeem(pending),ForbiddenException)
 await assert.rejects(issue(),ForbiddenException)
})
