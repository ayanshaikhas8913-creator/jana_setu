import {ConflictException,ForbiddenException} from '@nestjs/common'
import {z} from 'zod'
import {departments} from '../../packages/contracts/operations'
import type {Database,Query} from './database'

export const application=z.object({
 name:z.string().trim().min(2).max(70),department:z.enum(departments),
 position:z.enum(['Officer','Head','Viewer'])
}).strict()
export const decision=z.object({id:z.number().int().positive(),state:z.enum(['Approved','Rejected','Revoked'])}).strict()
type Member=z.infer<typeof application>&{id:number,email:string,state:string,subject:string}

export async function member(db:Query,subject:string){
 return (await db.query<Member>('SELECT * FROM staff_requests WHERE subject=$1 ORDER BY id DESC LIMIT 1',[subject])).rows[0]
}
export async function apply(db:Database,subject:string,email:string,input:z.infer<typeof application>){
 const result=await db.query(`INSERT INTO staff_requests(subject,email,name,department,position)
   VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id`,[subject,email,input.name,input.department,input.position])
 if(!result.rows.length)throw new ConflictException()
 return {ok:true}
}
export async function decide(db:Database,admin:string,input:z.infer<typeof decision>){
 return db.transaction(async tx=>{
   const {id,state}=input
   const row=(await tx.query<Member>(`SELECT * FROM staff_requests WHERE id=$1 FOR UPDATE`,[id])).rows[0]
   if(!row||row.state!==(state==='Revoked'?'Approved':'Pending'))throw new ConflictException()
   if(admin===row.subject)throw new ForbiddenException()
   const officer='Officer #'+id
   if(state==='Revoked'&&row.position==='Officer'){
     await tx.query('UPDATE roster SET available=false,revision=revision+1 WHERE name=$1',[officer])
   }
   await tx.query('UPDATE staff_requests SET state=$1,decided_by=$2,decided_at=now() WHERE id=$3',[state,admin,id])
   if(state==='Approved'&&row.position==='Officer'){
     await tx.query('INSERT INTO roster(name,specialty) VALUES($1,$2)',[officer,row.department])
   }
   await tx.query("UPDATE access_sessions SET revoked=true,subscription=null,push_id=null WHERE subject=$1 AND (actor='Viewer' OR actor=$2)",[row.subject,officer])
   return {ok:true}
 }).catch(e=>{if(e.code==='23505')throw new ConflictException();throw e})
}
export async function departmentQueue(db:Database,department:string){
 const cases=(await db.query(`SELECT code,version,category,ward,state,owner_name,excluded,due_at,description FROM cases
   WHERE department=$1 AND state IN ('Registered','Reopened','Assigned','In progress') AND extension_reason IS NULL
   ORDER BY due_at,code`,[department])).rows
 const people=(await db.query(`SELECT r.name AS officer,s.name,r.capacity,
   (SELECT count(*)::int FROM problems WHERE owner_name=r.name AND state<>'Resolved') AS load
   FROM staff_requests s JOIN roster r ON r.name='Officer #'||s.id
   WHERE s.department=$1 AND s.position='Officer' AND s.state='Approved' AND r.available ORDER BY s.name`,[department])).rows
 return {cases,people}
}
