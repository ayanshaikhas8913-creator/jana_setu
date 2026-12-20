import {z} from 'zod'
import type {Database,Query} from './database'
import type {Role} from '../../packages/contracts/work'
import {ForbiddenException,ConflictException} from '@nestjs/common'
export const captureInput=z.object({
 code:z.string().regex(/^JS-[A-F0-9]{8}$/),version:z.number().int().positive(),
 location:z.object({lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),
 accuracy:z.number().min(0).max(100000),timestamp:z.number().int()}).strict().optional()
}).strict()

export async function issueCapture(db:Database,role:Role,input:z.infer<typeof captureInput>,spatial:boolean){
 const {code,version,location}=input
 if(spatial&&(!location||Math.abs(Date.now()-location.timestamp)>60000))throw new ConflictException('Fresh location required')
 return db.transaction(async tx=>{
   const authorized=await tx.query("SELECT 1 FROM problems WHERE code=$1 AND version=$2 AND owner_name=$3 AND state='In progress' FOR UPDATE",[code,version,role])
   if(!authorized.rows.length)throw new ForbiddenException()
   let distance:number|null=null
   if(spatial&&location){
     const row=(await tx.query<{distance:number|null}>(`SELECT round(ST_Distance(r.point,ST_SetSRID(ST_Point($2,$3),4326)::geography))::int AS distance
       FROM problems p JOIN reports r ON r.id=p.report_id WHERE p.code=$1`,[code,location.lng,location.lat])).rows[0]
     distance=row.distance
   }
   const accuracy=location?Math.ceil(location.accuracy):null
   const result=await tx.query<{id:string}>(`INSERT INTO capture_challenges(code,actor,version,distance_m,accuracy_m)
     VALUES($1,$2,$3,$4,$5) RETURNING id`,[code,role,version,distance,accuracy])
   return {id:result.rows[0].id,location:locationLabel(distance,accuracy)}
 })
}
export function locationLabel(distance:number|null,accuracy:number|null){
 if(distance===null||accuracy===null)return 'Location unavailable'
 if(accuracy>50)return 'Low GPS accuracy'
 return distance<=150?'Within 150 m':'Outside 150 m'
}
export async function useCapture(tx:Query,id:string,actor:string,code:string,version:number){
 const result=await tx.query<{distance_m:number|null}>(`UPDATE capture_challenges SET used_at=clock_timestamp()
   WHERE id=$1 AND actor=$2 AND code=$3 AND version=$4 AND used_at IS NULL
   AND issued>clock_timestamp()-interval '5 minutes' RETURNING distance_m`,[id,actor,code,version])
 if(!result.rows.length)throw new ConflictException('Capture expired. Retake the photo.')
 return result.rows[0].distance_m
}
