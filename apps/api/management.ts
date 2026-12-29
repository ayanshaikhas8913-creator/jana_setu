import {z} from 'zod'
import {ConflictException,ForbiddenException} from '@nestjs/common'
import {departments} from '../../packages/contracts/operations'
import {officers,type Role} from '../../packages/contracts/work'
import type {Database,Query} from './database'
const revision=z.number().int().nonnegative()
export const settings=z.discriminatedUnion('action',[
 z.object({action:z.literal('list')}).strict(),
 z.object({action:z.literal('officer'),name:z.union([z.enum(officers),z.string().regex(/^Officer #[1-9]\d{0,9}$/)]),available:z.boolean(),capacity:z.number().int().min(1).max(200),
  specialty:z.enum(departments),resources:z.string().trim().max(200),revision}).strict(),
 z.object({action:z.literal('deadline'),department:z.enum(departments),hours:z.number().int().min(1).max(336),extension:z.number().int().min(1).max(168),revision}).strict()
])
export async function manage(db:Database,actor:Role,input:z.infer<typeof settings>){
 if(actor!=='Supervisor'&&(actor!=='Dispatcher'||input.action!=='list'))throw new ForbiddenException()
 return db.transaction(async tx=>{
   if(input.action!=='list'){
     const result=input.action==='officer'?
       await tx.query(`UPDATE roster SET available=$1,capacity=$2,specialty=$3,resources=$4,revision=revision+1 WHERE name=$5 AND revision=$6 AND (name NOT LIKE 'Officer #%'
       OR EXISTS(SELECT 1 FROM staff_requests WHERE 'Officer #'||id=$5 AND state='Approved' AND department=$3)) RETURNING name`,[input.available,input.capacity,input.specialty,input.resources,input.name,input.revision]):
       await tx.query(`INSERT INTO service_rules(department,hours,extension) SELECT $1,$2,$3 WHERE $4::int=0 OR EXISTS(SELECT 1 FROM service_rules WHERE department=$1)
         ON CONFLICT(department) DO UPDATE SET hours=$2,extension=$3,revision=service_rules.revision+1 WHERE service_rules.revision=$4 RETURNING department`,[input.department,input.hours,input.extension,input.revision])
     if(!result.rows.length)throw new ConflictException()
     await tx.query('INSERT INTO management_log(actor,details) VALUES($1,$2)',[actor,JSON.stringify(input)])
   }
   return {people:(await tx.query('SELECT * FROM roster ORDER BY name')).rows,
     rules:(await tx.query('SELECT * FROM service_rules ORDER BY department')).rows}
 })
}
export async function serviceRule(tx:Query,department:string){
 return (await tx.query<{hours:number,extension:number}>('SELECT hours,extension FROM service_rules WHERE department=$1',[department])).rows[0]??{hours:48,extension:24}
}
export async function eligible(tx:Query,code:string,department:string,excluded:string|null){
 return (await tx.query<{name:string,count:number,capacity:number,resources:string,specialty:string}>(`SELECT * FROM (
   SELECT name,capacity,resources,specialty,(SELECT count(*)::int FROM problems WHERE owner_name=name AND state<>'Resolved' AND problems.code<>$1) AS count
   FROM roster WHERE available AND name IS DISTINCT FROM $2) r WHERE count<capacity
   ORDER BY (specialty=$3) DESC,count::float/capacity,name`,[code,excluded,department])).rows
}
