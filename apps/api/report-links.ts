import {randomBytes} from 'node:crypto'
import {ForbiddenException} from '@nestjs/common'
import {z} from 'zod'
import type {Database} from './database'
import {hash} from './store'

export const linkRequest=z.discriminatedUnion('action',[
 z.object({action:z.literal('issue'),session:z.uuid()}).strict(),
 z.object({action:z.literal('cancel'),session:z.uuid()}).strict(),
 z.object({action:z.literal('redeem'),code:z.string().regex(/^[a-f0-9]{20}$/)}).strict()
])

export function linkReport(db:Database,input:z.infer<typeof linkRequest>){
 return db.transaction(async tx=>{
   if(input.action==='redeem'){
     // Consume and look up the original reporter in a single transaction, even on concurrent requests.
     const member=(await tx.query<{report_id:string}>(`UPDATE report_links SET digest=null
       WHERE digest=$1 AND expires_at>now() RETURNING report_id`,[hash(input.code)])).rows[0]
     if(!member)throw new ForbiddenException()
     const report=(await tx.query<{session:string,primary_session:string}>(`SELECT r.session_id AS session,base.session_id AS primary_session
       FROM reports r JOIN memberships m ON m.report_id=r.id JOIN problems p ON p.code=m.code
       JOIN reports base ON base.id=p.report_id WHERE r.id=$1
       AND NOT EXISTS(SELECT 1 FROM privacy_requests WHERE report_id=r.id)`,[member.report_id])).rows[0]
     if(!report)throw new ForbiddenException()
     return {session:report.session,token:hash('tracking:'+report.primary_session)}
   }
   const report=(await tx.query<{id:string}>('SELECT id FROM reports WHERE session_id=$1 FOR UPDATE',[input.session])).rows[0]
   if(!report)throw new ForbiddenException()
   if(input.action==='cancel'){
     await tx.query('UPDATE report_links SET digest=null WHERE report_id=$1',[report.id])
     return {cancelled:true}
   }
   if((await tx.query('SELECT 1 FROM privacy_requests WHERE report_id=$1',[report.id])).rows.length)throw new ForbiddenException()
   const code=randomBytes(10).toString('hex')
   await tx.query(`INSERT INTO report_links(report_id,digest,expires_at) VALUES($1,$2,now()+interval '10 minutes')
     ON CONFLICT(report_id) DO UPDATE SET digest=excluded.digest,expires_at=excluded.expires_at`,[report.id,hash(code)])
   return {code}
 })
}
