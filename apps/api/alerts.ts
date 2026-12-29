import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {ForbiddenException,ServiceUnavailableException} from '@nestjs/common'
import webpush from 'web-push'
import {z} from 'zod'
import type {Database} from './database'
import type {Job} from './jobs'
import type {Role} from '../../packages/contracts/work'

const origins=new Set(['https://fcm.googleapis.com','https://updates.push.services.mozilla.com','https://web.push.apple.com'])
const subscription=z.object({
 endpoint:z.url().max(2048).refine(value=>{
   const url=URL.parse(value)
   return !!url&&origins.has(url.origin)&&!url.username&&!url.password&&!url.hash&&url.pathname.length>1
 }),
 keys:z.object({auth:z.string().regex(/^[\w-]{22}$/),p256dh:z.string().regex(/^[\w-]{87}$/)}).strict()
}).strict()
export const pushRequest=z.object({session:z.uuid(),device:z.uuid(),subscription:subscription.nullable().optional()}).strict()
export const alertRequest=z.object({sessions:z.array(z.uuid()).min(1).max(100)}).strict()

export function pushConfig(){
 const {VAPID_PUBLIC_KEY:publicKey,VAPID_PRIVATE_KEY:privateKey,VAPID_SUBJECT:subject}=process.env
 if(publicKey&&privateKey&&subject)return {publicKey,privateKey,subject}
 if(process.env.JANASETU_MODE==='hosted')return
 const path='.local/push-keys.json'
 if(!existsSync(path))writeFileSync(path,JSON.stringify(webpush.generateVAPIDKeys()),{flag:'wx',mode:0o600})
 return {...z.object({publicKey:z.string(),privateKey:z.string()}).parse(JSON.parse(readFileSync(path,'utf8'))),subject:'https://janasetu-preview.onrender.com'}
}

export async function preference(db:Database,input:z.infer<typeof pushRequest>,publicKey?:string){
 return db.transaction(async tx=>{
   const {session,device,subscription}=input
   const report=(await tx.query<{id:string}>(`SELECT r.id FROM reports r WHERE session_id=$1 FOR UPDATE`,[session])).rows[0]
   if(!report)throw new ForbiddenException()
   const id=report.id
   if((await tx.query('SELECT 1 FROM privacy_requests WHERE report_id=$1',[id])).rows.length)return {enabled:false}
   if(subscription){
     if(!publicKey)throw new ServiceUnavailableException()
     const limit=await tx.query('SELECT count(*)::int AS total FROM push_devices WHERE report_id=$1 AND device<>$2 AND subscription IS NOT NULL',[id,device])
     if(Number(limit.rows[0].total)>=5)throw new ForbiddenException()
     await tx.query(`INSERT INTO push_devices(report_id,device,subscription) VALUES($1,$2,$3)
       ON CONFLICT(report_id,device) DO UPDATE SET subscription=excluded.subscription,revision=push_devices.revision+1`,[id,device,JSON.stringify(subscription)])
   }else if(subscription===null){
     await tx.query('UPDATE push_devices SET subscription=null,revision=revision+1 WHERE report_id=$1 AND device=$2',[id,device])
   }
   const enabled=!!(await tx.query('SELECT 1 FROM push_devices WHERE report_id=$1 AND device=$2 AND subscription IS NOT NULL',[id,device])).rows.length
   return {enabled,publicKey}
 })
}

export async function deliver(db:Database,job:Job,config:ReturnType<typeof pushConfig>,send=webpush.sendNotification){
 if(job.payload.staff){
   const device=(await db.query<{subscription:webpush.PushSubscription}>(`SELECT subscription FROM access_sessions s
     WHERE push_id=$1 AND staff_recipient(s,$2) AND $3::timestamptz>now()-interval '4 hours'`,
     [job.payload.staff,job.payload.code,job.payload.at])).rows[0]
   if(!device||!config)return
   try{await send(subscription.parse(device.subscription),'staff',{vapidDetails:config,TTL:900,timeout:10000})}
   catch(error){
     if(![404,410].includes((error as {statusCode:number}).statusCode))throw error
     await db.query('UPDATE access_sessions SET subscription=null,push_id=null WHERE push_id=$1',[job.payload.staff])
   }
   return
 }
 const {id,revision,seq}=job.payload
 const row=(await db.query<{subscription:webpush.PushSubscription,kind:string}>(`SELECT d.subscription,e.kind
   FROM push_devices d JOIN memberships m ON m.report_id=d.report_id
   JOIN problem_status_events e ON e.code=m.code AND e.seq=$3
   JOIN problems p ON p.code=m.code
   WHERE d.id=$1 AND d.revision=$2 AND d.subscription IS NOT NULL
   AND NOT EXISTS(SELECT 1 FROM privacy_requests pr WHERE pr.report_id=d.report_id)
   AND NOT EXISTS(SELECT 1 FROM notice_reads n WHERE n.report_id=d.report_id AND n.seq>=e.seq)
   AND e.at>now()-interval '24 hours'
   AND NOT EXISTS(SELECT 1 FROM problem_status_events newer WHERE newer.code=e.code AND newer.seq>e.seq)
   AND (e.kind NOT IN ('Citizen response requested','Awaiting citizen') OR
     (p.state='Awaiting citizen' AND NOT EXISTS(SELECT 1 FROM votes v WHERE v.report_id=d.report_id AND v.round=p.round AND v.code=m.code)))`,[id,revision,seq])).rows[0]
 if(!row)return
 if(!config)throw Error('Push unavailable')
 try{
   await send(subscription.parse(row.subscription),'Open My reports to review a new update.',{vapidDetails:config,TTL:900,timeout:10000})
 }catch(error){
   if(![404,410].includes((error as {statusCode:number}).statusCode))throw error
   await db.query('UPDATE push_devices SET subscription=null,revision=revision+1 WHERE id=$1 AND revision=$2',[id,revision])
 }
}

export const staffPush=z.object({subscription:subscription.nullable()}).strict()
export async function staffPreference(db:Database,digest:string,input:z.infer<typeof staffPush>,publicKey?:string){
 const sub=input.subscription
 if(sub&&!publicKey)throw new ServiceUnavailableException()
 return db.transaction(async tx=>{
   if(sub)await tx.query("UPDATE access_sessions SET subscription=null,push_id=null WHERE subscription->>'endpoint'=$1",[sub.endpoint])
   const row=await tx.query(`UPDATE access_sessions SET subscription=$2,push_id=CASE WHEN $2::jsonb IS NULL THEN null ELSE gen_random_uuid() END
     WHERE digest=$1 AND staff_active(access_sessions) RETURNING actor`,[digest,sub?JSON.stringify(sub):null])
   if(!row.rows.length)throw new ForbiddenException()
   return {enabled:!!sub}
 })
}

export async function pendingWork(db:Database,role:Role|'Head',department?:string){
 return (await db.query(`SELECT code,category,state,due_at,ward,extension_reason IS NOT NULL AS extension,
   due_at<now() AS overdue FROM cases WHERE CASE
   WHEN $1='Head' THEN department=$2 AND state IN ('Registered','Reopened') AND extension_reason IS NULL
   WHEN $1='Supervisor' THEN state<>'Resolved' AND (escalated OR state='Evidence review' OR extension_reason IS NOT NULL)
   WHEN $1='Dispatcher' THEN state IN ('Registered','Reopened')
   ELSE owner_name=$1 AND state IN ('Assigned','In progress','Reopened') AND extension_reason IS NULL END
   ORDER BY due_at,code`,[role,department??null])).rows
}

export async function staffAlerts(db:Database,role:Role|'Head',department?:string){
 return (await db.query(`SELECT e.code,e.kind,e.seq,e.at FROM problem_status_events e JOIN problems p ON p.code=e.code
   WHERE ($1 IN ('Dispatcher','Supervisor') OR p.owner_name=$1 OR ($1='Head' AND p.department=$2))
   AND (e.kind LIKE 'Routed to %' OR e.kind IN ('Registered','Assigned','Reassigned','Reopened','Repair disputed after confirmation','Supervisor requested reinspection',
     'Evidence review','Further work required','Extension requested','Extension approved','Extension declined','Deadline approaching',
     'Deadline exceeded','Escalated','Supervisor review required','Resolved','Awaiting citizen'))
   ORDER BY e.at DESC,e.code,e.seq DESC LIMIT 40`,[role,department??null])).rows
}

export async function citizenAlerts(db:Database,sessions:string[]){
 return (await db.query(`SELECT r.session_id AS session,c.code,c.category,c.state,c.ward,c.due_at,e.kind,e.at,e.seq,
    e.seq-coalesce(n.seq,0) AS unread, c.state='Awaiting citizen' AND v.report_id IS NULL AND NOT EXISTS(SELECT 1 FROM privacy_requests pr WHERE pr.report_id=r.id) AS needs_vote
    FROM reports r JOIN memberships m ON m.report_id=r.id JOIN cases c ON c.code=m.code
    JOIN LATERAL (SELECT kind,at,seq FROM problem_status_events WHERE code=c.code ORDER BY seq DESC LIMIT 1) e ON true
    LEFT JOIN notice_reads n ON n.report_id=r.id LEFT JOIN votes v ON v.code=c.code AND v.round=c.round AND v.report_id=r.id
    WHERE r.session_id=ANY($1::uuid[]) ORDER BY e.at DESC`,[sessions])).rows
}
