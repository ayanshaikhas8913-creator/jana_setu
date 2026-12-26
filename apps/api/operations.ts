import {z} from 'zod'
import type {Database as PGlite,Query as Transaction} from './database'
import {departments,baseline,calculate,type Policy,type Snapshot,type Notice} from '../../packages/contracts/operations'
import type {Role,Summary} from '../../packages/contracts/work'
import {ForbiddenException,ConflictException} from '@nestjs/common'
const weight=z.number().int().min(0).max(100)
export const policyInput=z.discriminatedUnion('action',[
 z.object({action:z.literal('list')}).strict(),
 z.object({action:z.literal('propose'),department:z.enum(departments),reason:z.string().trim().min(5).max(400),
 weights:z.object({severity:weight,reports:weight,age:weight,impact:weight}).strict().refine(w=>Object.values(w).reduce((a,b)=>a+b,0)===100)}).strict(),
 z.object({action:z.enum(['approve','reject']),revision:z.number().int().positive()}).strict()
])
export const notification=z.object({session:z.uuid(),readThrough:z.number().int().positive().optional()}).strict()

export async function snapshot(tx:Transaction,id:string){
 const c=(await tx.query<Summary>('SELECT severity,reporters,registered_at,ward,department,state FROM cases WHERE code=$1',[id])).rows[0]
 const prev=(await tx.query<Snapshot>('SELECT * FROM snapshots WHERE code=$1 ORDER BY id DESC LIMIT 1',[id])).rows[0]
 if(c.state==='Resolved'&&prev)return prev
 const policy=(await tx.query<Policy>("SELECT weights,revision FROM policies WHERE department=$1 AND state='Approved' ORDER BY revision DESC LIMIT 1",[c.department])).rows[0]
 const weights=policy?.weights??baseline
 const revision=policy?.revision??0
 const {parts,score}=calculate(c,weights,Date.now())
 if(prev&&prev.revision===revision&&Object.keys(parts).every(k=>prev.parts[k as keyof typeof parts]===parts[k as keyof typeof parts]))return prev
 return (await tx.query<Snapshot>('INSERT INTO snapshots(code,revision,weights,parts,score) VALUES($1,$2,$3,$4,$5) RETURNING *',[id,revision,JSON.stringify(weights),JSON.stringify(parts),score])).rows[0]
}
export async function refreshScores(tx:Transaction,department?:string){
 const ids=await tx.query<{code:string}>("SELECT code FROM problems WHERE state<>'Resolved' AND ($1::text IS NULL OR department=$1)",[department??null])
 for(const {code} of ids.rows)await snapshot(tx,code)
}
export async function policies(db:PGlite,actor:Role,c:z.infer<typeof policyInput>){
 if(actor!=='Supervisor'&&actor!=='Dispatcher')throw new ForbiddenException()
 return db.transaction(async tx=>{
   if(c.action==='propose'){
     if(actor!=='Dispatcher')throw new ForbiddenException()
     const created=await tx.query("INSERT INTO policies(department,weights,reason,state) VALUES($1,$2,$3,'Pending') ON CONFLICT DO NOTHING RETURNING revision",[c.department,JSON.stringify(c.weights),c.reason])
     if(!created.rows.length)throw new ConflictException()
   }else if(c.action!=='list'){
     if(actor!=='Supervisor')throw new ForbiddenException()
     const updated=await tx.query<{department:string}>("UPDATE policies SET state=$1,decided_at=now() WHERE revision=$2 AND state='Pending' RETURNING department",[c.action==='approve'?'Approved':'Rejected',c.revision])
     if(!updated.rows.length)throw new ConflictException()
     if(c.action==='approve')await refreshScores(tx,updated.rows[0].department)
   }
   return (await tx.query<Policy>('SELECT * FROM policies ORDER BY revision DESC')).rows
 })
}
export async function notices(db:PGlite,c:z.infer<typeof notification>){
 return db.transaction(async tx=>{
   const member=(await tx.query<{id:string,code:string}>('SELECT r.id,m.code FROM reports r JOIN memberships m ON m.report_id=r.id WHERE r.session_id=$1',[c.session])).rows[0]
   if(!member)throw new ForbiddenException()
   if(c.readThrough)await tx.query(`INSERT INTO notice_reads SELECT $1,seq FROM problem_status_events WHERE code=$2 AND seq=$3
     ON CONFLICT(report_id) DO UPDATE SET seq=greatest(notice_reads.seq,excluded.seq)`,[member.id,member.code,c.readThrough])
   return (await tx.query<Notice>(`SELECT c.code,c.category,c.state,c.ward,c.due_at,e.kind,e.at,e.seq,
      e.seq-coalesce(n.seq,0) AS unread, c.state='Awaiting citizen' AND v.report_id IS NULL AND NOT EXISTS(SELECT 1 FROM privacy_requests pr WHERE pr.report_id=$1) AS needs_vote
      FROM cases c JOIN problem_status_events e ON e.code=c.code LEFT JOIN notice_reads n ON n.report_id=$1
      LEFT JOIN votes v ON v.code=c.code AND v.round=c.round AND v.report_id=$1
      WHERE c.code=$2 ORDER BY e.seq DESC LIMIT 1`,[member.id,member.code])).rows[0]
 })
}
