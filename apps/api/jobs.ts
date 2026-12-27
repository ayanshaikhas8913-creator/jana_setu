import {randomUUID} from 'node:crypto'
import type {Database,Query} from './database'
export type Job={id:string,kind:string,dedup:string,payload:Record<string,unknown>,attempt:number}
export async function enqueue(tx:Query,kind:string,key:string,payload:unknown){
 await tx.query('INSERT INTO jobs(kind,dedup,payload) VALUES($1,$2,$3) ON CONFLICT(dedup) DO NOTHING',[kind,key,JSON.stringify(payload)])
}
export async function drain(db:Database,handle:(job:Job)=>Promise<void>,limit=20){
 for(let i=0;i<limit;i++){
   const lease=randomUUID()
   const job=(await db.query<Job>(`UPDATE jobs SET status='running',attempt=attempt+1,lease=$1,leased_until=now()+interval '2 minutes'
      WHERE id=(SELECT id FROM jobs j WHERE ((status='queued' AND available_at<=now()) OR (status='running' AND leased_until<now()))
      AND (j.kind<>'inbound' OR NOT EXISTS(SELECT 1 FROM jobs earlier WHERE earlier.kind='inbound'
        AND earlier.payload->>'sender'=j.payload->>'sender' AND earlier.status NOT IN ('done','dead') AND earlier.sequence<j.sequence))
      ORDER BY sequence FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,[lease])).rows[0]
   if(!job)break
   try{
     await handle(job)
     await db.query("UPDATE jobs SET status='done',finished_at=now(),payload='{}',fault=null WHERE id=$1 AND lease=$2",[job.id,lease])
   }catch(e){
     const fault=e instanceof Error?e.name:'Failure'
     await db.query(`UPDATE jobs SET status=CASE WHEN attempt>=6 THEN 'dead' ELSE 'queued' END, fault=$3,
       available_at=now()+make_interval(secs=>least(900,power(3,attempt)::int))+random()*interval '5 seconds' WHERE id=$1 AND lease=$2`,[job.id,lease,fault])
   }
 }
}
export function startWorker(db:Database,handle:(job:Job)=>Promise<void>,heartbeat=()=>{}){
 let busy=false
 const timer=setInterval(async()=>{
   if(busy)return
   busy=true
   try{await drain(db,async job=>{heartbeat();await handle(job)});heartbeat()}catch{console.error('Job pump unavailable')}
   finally{busy=false}
 },1500)
 timer.unref()
 return timer
}
