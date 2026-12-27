import {z} from 'zod'
import {withdrawMedia} from './assets'
import {reconcileReview} from './work'
import {ForbiddenException,ConflictException} from '@nestjs/common'
import type {Database} from './database'

export const ownRequest=z.object({session:z.uuid(),action:z.enum(['export','withdraw','status'])}).strict()
export const reviewRequest=z.discriminatedUnion('action',[
 z.object({action:z.literal('list')}).strict(),
 z.object({action:z.enum(['hold','redact']),id:z.uuid(),reason:z.string().trim().min(5).max(300)}).strict()
])
export function ownData(db:Database,c:z.infer<typeof ownRequest>){
 return db.transaction(async tx=>{
   const r=(await tx.query<{id:string}>(`SELECT id,description,category,location,registered_at,consent_version FROM reports WHERE session_id=$1`,[c.session])).rows[0]
   if(!r)throw new ForbiddenException()
   if(c.action==='export')return r
   if(c.action==='withdraw'){
     const current=(await tx.query<{code:string,state:string,round:number}>(`SELECT p.code,p.state,p.round
       FROM problems p JOIN memberships m ON p.code=m.code WHERE m.report_id=$1 FOR UPDATE OF p`,[r.id])).rows[0]
     await tx.query('SELECT id FROM reports WHERE id=$1 FOR UPDATE',[r.id])
     await tx.query('UPDATE report_links SET digest=null WHERE report_id=$1',[r.id])
     await tx.query('UPDATE push_devices SET subscription=null,revision=revision+1 WHERE report_id=$1 AND subscription IS NOT NULL',[r.id])
     const created=await tx.query("INSERT INTO privacy_requests(report_id,kind) SELECT $1,'withdraw' WHERE NOT EXISTS(SELECT 1 FROM privacy_requests WHERE report_id=$1) ON CONFLICT DO NOTHING RETURNING id",[r.id])
     await tx.query("UPDATE subscribers SET destination='' WHERE session_id=$1",[c.session])
     if(created.rows.length&&current?.state==='Awaiting citizen')await reconcileReview(tx,current.code,current.round)
   }
   return (await tx.query('SELECT state,created FROM privacy_requests WHERE report_id=$1 ORDER BY created DESC LIMIT 1',[r.id])).rows[0]??{state:'No request'}
 })
}
export function reviewPrivacy(db:Database,c:z.infer<typeof reviewRequest>){
 return db.transaction(async tx=>{
   if(c.action!=='list'){
     const req=(await tx.query<{report_id:string}>("UPDATE privacy_requests SET state=$1,reason=$2,closed=now() WHERE id=$3 AND state IN ('Pending','On hold') RETURNING report_id",[c.action==='hold'?'On hold':'Redacted',c.reason,c.id])).rows[0]
     if(!req)throw new ConflictException()
     if(c.action==='redact'){
       await withdrawMedia(tx,req.report_id)
       await tx.query("UPDATE reports SET description='[withdrawn]',photo=null,pin_x=null,pin_y=null WHERE id=$1",[req.report_id])
       if(process.env.DATABASE_URL)await tx.query('UPDATE reports SET point=null WHERE id=$1',[req.report_id])
       await tx.query("UPDATE search_features SET normalized='',embedding=null WHERE report_id=$1",[req.report_id])
       await tx.query('DELETE FROM clips WHERE report_id=$1',[req.report_id])
       await tx.query('UPDATE votes SET comment=null,photo=null WHERE report_id=$1',[req.report_id])
       await tx.query('UPDATE repair_disputes SET comment=null,photo=null WHERE report_id=$1',[req.report_id])
     }
   }
   return (await tx.query(`SELECT q.id,q.state,q.created,m.code FROM privacy_requests q JOIN memberships m ON q.report_id=m.report_id WHERE q.state IN ('Pending','On hold') ORDER BY q.created`)).rows
 })
}
