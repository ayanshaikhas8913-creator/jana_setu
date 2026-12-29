import {useCapture,locationLabel} from './capture'
import {eligible} from './management'
import {urgency} from './intelligence'
import {modelsEnabled,visual} from './local-ai'
import {enqueue} from './jobs'
import {stage,readAsset,checksum} from './assets'
import {randomUUID} from 'node:crypto'
import {clip,validateClip} from './media'
import {departments,type Snapshot} from '../../packages/contracts/operations'
import {refreshScores,snapshot} from './operations'
import {image,cleanPhoto} from './photo'
import type {Database as PGlite,Query as Transaction} from './database'
import {z} from 'zod'
import {actions,officers,roles,factors,type Summary,type Detail,type Role,type Entry} from '../../packages/contracts/work'

const code=z.string().regex(/^JS-[A-F0-9]{8}$/)
const employee=z.string().regex(/^Officer #[1-9]\d{0,9}$/) as z.ZodType<`Officer #${number}`>
const actor=z.union([z.enum(roles),employee])
export const staff=z.object({role:actor,code:code.optional()}).strict()
export const change=z.object({
  role:actor,code,version:z.number().int().positive(),action:z.enum(actions),
  note:z.string().trim().max(600).default(''),officer:z.union([z.enum(officers),employee]).optional(),
  residentSummary:z.string().trim().min(10).max(400).optional(),
  severity:z.number().int().min(1).max(5).optional(),
  captureId:z.uuid().optional(),department:z.enum(departments).optional(),clip:clip.optional(),photo:image.optional()
}).strict()
export const feedback=z.object({code,session:z.uuid(),round:z.number().int().positive(),answer:z.boolean(),comment:z.string().trim().max(600).optional(),photo:image.optional()}).strict()
export const timeline=z.object({token:z.string().regex(/^[a-f0-9]{64}$/),session:z.uuid().optional()}).strict()
export class Stale extends Error {}
export class Denied extends Error {}
async function confirmations(tx:Transaction,code:string,round:number){
  return (await tx.query<{eligible:number,confirmed:number}>(`SELECT count(*)::int AS eligible,
    count(*) FILTER(WHERE v.answer)::int AS confirmed FROM memberships m
    LEFT JOIN votes v ON v.code=m.code AND v.report_id=m.report_id AND v.round=$2
    WHERE m.code=$1 AND NOT EXISTS(SELECT 1 FROM privacy_requests pr WHERE pr.report_id=m.report_id)`,[code,round])).rows[0]
}

// Call with the case locked so a withdrawal and the last vote see the same electorate.
export async function reconcileReview(tx:Transaction,code:string,round:number){
  const {eligible,confirmed}=await confirmations(tx,code,round)
  if(!eligible){
    await tx.query('UPDATE problems SET escalated=true WHERE code=$1',[code])
    await record(tx,code,'Supervisor review required','System')
  }else if(confirmed===eligible){
    await tx.query("UPDATE problems SET state='Resolved',closed_at=now(),extension_reason=null WHERE code=$1",[code])
    await record(tx,code,'Resolved','System')
  }
}
function requireRule(ok:unknown):asserts ok {if(!ok)throw new Denied()}
const manager=(actor:Role)=>actor==='Dispatcher'||actor==='Supervisor'
function ranked(c:Summary){
  return {...c,score:c.snapshot.score}
}
export async function record(tx:Transaction,id:string,kind:string,actor:string,note=''){
  await tx.query('UPDATE problems SET version=version+1 WHERE code=$1',[id])
  await tx.query('INSERT INTO problem_status_events(code,seq,kind,actor,note) SELECT $1,coalesce(max(seq),0)+1,$2,$3,$4 FROM problem_status_events WHERE code=$1',[id,kind,actor,note])
}
async function locked(tx:Transaction,id:string){
  // Lock the mutable row before reading the joined, read-only case view.
  await tx.query('SELECT code FROM problems WHERE code=$1 FOR UPDATE',[id])
  const c=(await tx.query<Summary>('SELECT * FROM cases WHERE code=$1',[id])).rows[0]
  requireRule(c)
  return c
}
const fields='code,category,location,description,registered_at,ward,department,state,due_at,version,owner_name,severity,round,extension_reason,escalated,previous_code,excluded,reporters,(SELECT to_jsonb(s) FROM snapshots s WHERE s.code=cases.code ORDER BY s.id DESC LIMIT 1) AS snapshot'

export function workflow(db:PGlite,spatial=false){
  return {
    async sweep(){
      return db.transaction(async tx=>{
        await tx.query('UPDATE channel_sessions SET pending_media=null WHERE pending_media IS NOT NULL AND pending_until<=now()')
        const pending=await tx.query<{code:string}>(`UPDATE reminders r SET sent_at=now() FROM problems p WHERE r.code=p.code AND r.round=p.round AND p.state='Awaiting citizen' AND r.sent_at IS NULL AND r.due_at<=now() RETURNING r.code`)
        for(const row of pending.rows)await record(tx,row.code,'Citizen response requested','System')
        await refreshScores(tx)
        const soon=await tx.query<{code:string}>(`UPDATE problems SET warned_due_at=due_at
          WHERE state<>'Resolved' AND due_at>now() AND due_at<=now()+interval '2 hours'
          AND warned_due_at IS DISTINCT FROM due_at RETURNING code`)
        for(const item of soon.rows)await record(tx,item.code,'Deadline approaching','System')
        const due=await tx.query<{code:string}>("UPDATE problems SET escalated=true WHERE due_at<=now() AND state<>'Resolved' AND NOT escalated RETURNING code")
        for(const item of due.rows) await record(tx,item.code,'Deadline exceeded','System')
      })
    },
    async media(role:Role,code:string,id:string){
      return db.transaction(async tx=>{
        const result=await tx.query<{mime:string,content:string}>(`SELECT a.mime,a.content FROM clips a LEFT JOIN memberships m ON m.report_id=a.report_id
          JOIN problems p ON p.code=coalesce(a.code,m.code) WHERE p.code=$1 AND a.id=$2 AND ($3::boolean OR p.owner_name=$4)`,[code,id,manager(role),role])
        requireRule(result.rows.length)
        await tx.query('INSERT INTO audit_reads(code,actor) VALUES ($1,$2)',[code,role])
        const clip=result.rows[0]
        return {mime:clip.mime,content:await readAsset(tx,clip.content)}
      })
    },
    async list(role:Role){
      const rows=await db.query<Summary>('SELECT '+fields+' FROM cases WHERE $1::boolean OR owner_name=$2 ORDER BY registered_at,code',[manager(role),role])
      return rows.rows.map(ranked).sort((a,b)=>b.score-a.score)
    },
    async detail(role:Role,id:string):Promise<Detail>{
      const result=await db.transaction(async tx=>{
        const c=(await tx.query<Summary>('SELECT '+fields+' FROM cases WHERE code=$1',[id])).rows[0]
        requireRule(c && (manager(role)||c.owner_name===role))
        const events=(await tx.query<Entry>('SELECT kind,at,actor,note FROM problem_status_events WHERE code=$1 ORDER BY seq',[id])).rows
        const proof=(await tx.query<Detail['proof'][number]>('SELECT e.round,e.notes,e.photo,e.captured_at,e.distance_m,ch.accuracy_m,a.id AS clip,s.verdict,s.reason FROM evidence e LEFT JOIN capture_challenges ch ON ch.id=e.capture_id LEFT JOIN assessments s ON s.code=e.code AND s.round=e.round LEFT JOIN clips a ON a.code=e.code AND e.round=a.round WHERE e.code=$1 ORDER BY e.round DESC',[id])).rows
        for(const p of proof)p.source=p.captured_at?'Camera · '+locationLabel(p.distance_m,p.accuracy_m):p.photo?'Gallery · location unverified':'Notes or recording'
        const reports=(await tx.query<Detail['reports'][number]>(`SELECT description,photo,pin_x,pin_y,match_reason,a.id AS clip,
          ${spatial?'ST_Y(point::geometry) AS latitude,ST_X(point::geometry) AS longitude':'NULL AS latitude,NULL AS longitude'}
          FROM memberships m JOIN reports ON reports.id=m.report_id LEFT JOIN clips a ON a.report_id=m.report_id WHERE m.code=$1 ORDER BY registered_at`,[id])).rows
        await tx.query('INSERT INTO audit_reads(code,actor) VALUES ($1,$2)',[id,role])
        const history=(await tx.query<Snapshot>('SELECT revision,weights,parts,score,at FROM snapshots WHERE code=$1 ORDER BY id DESC',[id])).rows
        const feedback=(await tx.query<Detail['feedback'][number]>(`SELECT round,comment,photo FROM votes WHERE code=$1 AND NOT answer
          UNION ALL SELECT round,comment,photo FROM repair_disputes WHERE code=$1 ORDER BY round DESC`,[id])).rows
        const original=reports[0]?.photo
        let similarCase:string|undefined
        if(original&&manager(role)){
          const digest=original.startsWith('asset:')?original.split(':')[2]:checksum(original)
          const nearby=spatial?'ST_DWithin(base.point,r.point,150)':
            '(base.pin_x-r.pin_x)^2+(base.pin_y-r.pin_y)^2<=22500'
          similarCase=(await tx.query<{code:string}>(`SELECT p.code FROM problems p JOIN reports r ON p.report_id=r.id
            JOIN problems current_case ON current_case.code=$1 JOIN reports base ON base.id=current_case.report_id
            WHERE p.code<>$1 AND r.category=base.category AND p.ward=current_case.ward
            AND p.state<>'Resolved' AND r.registered_at>now()-interval '21 days'
            AND (r.photo=$2 OR r.photo LIKE $3) AND ${nearby}
            ORDER BY r.registered_at DESC LIMIT 1`,[id,original,'asset:%:'+digest])).rows[0]?.code
        }
        for(const row of [...reports,...proof,...feedback]){
          if(row.photo)row.photo=await readAsset(tx,row.photo)
        }
        const choices=role==='Dispatcher'?(await eligible(tx,id,c.department,c.excluded)).filter(o=>o.name!==c.owner_name):[]
        const review=c.state==='Awaiting citizen'?await confirmations(tx,id,c.round):undefined
        const {extension_hours}=(await tx.query<{extension_hours:number}>('SELECT extension_hours FROM problems WHERE code=$1',[id])).rows[0]
        const urgencyHint=reports.map(r=>urgency(r.description)).sort().at(-1)
        return {...ranked(c),choices,extension_hours,events,proof,reports,history,feedback,urgencyHint,similarCase,review}
      })
      const photo=result.reports.find(r=>r.photo)?.photo
      if(photo&&modelsEnabled()){
        const photoHint=await visual(photo).catch(()=>undefined)
        return {...result,photoHint:photoHint&&photoHint!==result.category?
          'Possible mismatch · inspect manually':photoHint??'Unclear · inspect manually'}
      }
      return result
    },
    async change(input:z.infer<typeof change>,head?:number){
      if(input.photo||input.clip){
        requireRule(input.action==='proof'&&input.note.length>=10)
        requireRule((await db.query("SELECT 1 FROM cases WHERE code=$1 AND owner_name=$2 AND state='In progress' AND version=$3",[input.code,input.role,input.version])).rows.length)
      }
      const photo=await cleanPhoto(input.photo)
      const mime=await validateClip(input.clip)
      return db.transaction(async tx=>{
        const {code:id,role,action,officer,note,severity}=input
        const c=await locked(tx,id)
        if(c.version!==input.version)throw new Stale()
        requireRule(c.state!=='Resolved')
        const mine=c.owner_name===role
        const supervisor=role==='Supervisor'
        let kind:string
        switch(action){
          case 'route':
            requireRule(role==='Dispatcher'&&input.department&&input.department!==c.department&&c.state==='Registered'&&note)
            await tx.query('UPDATE problems SET department=$2 WHERE code=$1',[id,input.department])
            kind='Routed to '+input.department
            break
          case 'severity':
            requireRule(role==='Dispatcher'&&severity&&note)
            c.severity=severity
            kind='Severity updated'
            break
          case 'assign':
            requireRule(role==='Dispatcher'&&officer&&officer!==c.excluded&&officer!==c.owner_name&&['Registered','Reopened','Assigned','In progress'].includes(c.state)&&!c.extension_reason)
            if(head){
              requireRule((await tx.query(`SELECT id FROM staff_requests WHERE id=$1 AND department=$2 AND position='Head' AND state='Approved' FOR SHARE`,[head,c.department])).rows.length)
              requireRule((await tx.query(`SELECT id FROM staff_requests WHERE 'Officer #'||id=$1 AND department=$2 AND position='Officer' AND state='Approved' FOR SHARE`,[officer,c.department])).rows.length)
            }else requireRule(!officer.startsWith('Officer #')&&!(await tx.query("SELECT 1 FROM staff_requests WHERE department=$1 AND position='Head' AND state='Approved'",[c.department])).rows.length)
            if(c.owner_name)requireRule(note)
            await tx.query('SELECT name FROM roster WHERE name=$1 FOR UPDATE',[officer])
            requireRule((await eligible(tx,id,c.department,c.excluded)).some(item=>item.name===officer))
            kind=c.owner_name?'Reassigned':'Assigned'
            c.owner_name=officer
            c.state='Assigned'
            break
          case 'start':
            requireRule(mine&&['Assigned','Reopened'].includes(c.state))
            kind=c.state='In progress'
            break
          case 'proof':
            requireRule(mine&&c.state==='In progress'&&note.length>=10)
            if(c.extension_reason){
              c.extension_reason=null
              await record(tx,id,'Extension request superseded by evidence',role)
            }
            if(photo)requireRule(!(await tx.query("SELECT 1 FROM evidence WHERE code=$1 AND (photo=$2 OR photo LIKE $3)",[id,photo,'asset:%:'+checksum(photo)])).rows.length)
            c.round++
            if(input.captureId)requireRule(photo)
            const distance=input.captureId?await useCapture(tx,input.captureId,role,id,c.version):null
            await tx.query('INSERT INTO evidence(code,round,notes,photo,capture_id,distance_m,captured_at) VALUES ($1,$2,$3,$4,$5,$6,CASE WHEN $5::uuid IS NOT NULL THEN now() END)',[id,c.round,note,photo?await stage(tx,photo):null,input.captureId??null,distance])
            if(mime)await tx.query('INSERT INTO clips(id,code,round,mime,content) VALUES($1,$2,$3,$4,$5)',[randomUUID(),id,c.round,mime,await stage(tx,input.clip!,mime)])
            await enqueue(tx,'assess','proof:'+id+':'+c.round,{code:id,round:c.round})
            kind=c.state='Evidence review'
            break
          case 'accept':
          case 'reject':
            requireRule(supervisor&&c.state==='Evidence review'&&note)
            if(action==='accept')requireRule((input.residentSummary?.trim().length??0)>=10)
            c.extension_reason=null
            c.state=action==='accept'?'Awaiting citizen':'In progress'
            if(action==='accept')await tx.query("INSERT INTO reminders(code,round,due_at,resident_summary) VALUES($1,$2,now()+interval '24 hours',$3)",[id,c.round,input.residentSummary??null])
            kind=action==='accept'?'Awaiting citizen':'Further work required'
            break
          case 'reinspect':
            requireRule(supervisor&&c.state==='Awaiting citizen'&&note)
            c.state='Reopened'
            kind='Supervisor requested reinspection'
            break
          case 'extend':
            requireRule(mine&&c.state==='In progress'&&!c.extension_reason&&note)
            c.extension_reason=note
            kind='Extension requested'
            break
          case 'approve':
          case 'deny':
            requireRule(supervisor&&c.state==='In progress'&&c.extension_reason&&note)
            c.extension_reason=null
            if(action==='approve'){
              await tx.query("UPDATE problems SET due_at=due_at+make_interval(hours=>extension_hours), escalated=false WHERE code=$1",[id])
            }
            kind=action==='approve'?'Extension approved':'Extension declined'
            break
          case 'escalate':
            requireRule(manager(role)&&!c.escalated&&note)
            await tx.query('UPDATE problems SET escalated=true WHERE code=$1',[id])
            kind='Escalated'
        }
        await tx.query('UPDATE problems SET state=$2,owner_name=$3,severity=$4,round=$5,extension_reason=$6 WHERE code=$1',[id,c.state,c.owner_name,c.severity,c.round,c.extension_reason])
        await snapshot(tx,id)
        await record(tx,id,kind,head?'Department head #'+head:role,action==='assign'?[officer,note].filter(Boolean).join(' · '):action==='severity'?severity+' / 5 · '+note:note)
        if(action==='accept')await reconcileReview(tx,id,c.round)
      })
    },
    async timeline(digest:string,session?:string){
      return db.transaction(async tx=>{
        const c=(await tx.query<Summary>('SELECT code,state,round FROM problems WHERE token_digest=$1',[digest])).rows[0]
        requireRule(c)
        const events=(await tx.query<Entry>('SELECT kind,at FROM problem_status_events WHERE code=$1 ORDER BY seq',[c.code])).rows
        const member=session?(await tx.query<{answer:boolean|null,summary:string|null,reminder:string|null}>(`SELECT v.answer,rm.resident_summary AS summary,rm.due_at AS reminder
          FROM memberships m JOIN reports r ON r.id=m.report_id
          LEFT JOIN votes v ON v.code=m.code AND v.report_id=r.id AND v.round=$3
          LEFT JOIN reminders rm ON rm.code=m.code AND rm.round=$3
          WHERE m.code=$1 AND r.session_id=$2 AND NOT EXISTS(SELECT 1 FROM privacy_requests pr WHERE pr.report_id=r.id)`,[c.code,session,c.round])).rows[0]:undefined
        const waiting=c.state==='Awaiting citizen'
        return {events,round:c.round,canVote:member?.answer===null&&waiting,voted:member?.answer!=null,
          canDispute:member?.answer===true&&(waiting||c.state==='Resolved'),
          repair:member?.reminder&&(waiting||c.state==='Resolved')?{summary:member.summary,reminder:member.reminder}:undefined}
      })
    },
    async vote(v:z.infer<typeof feedback>){
      if(v.photo){
        requireRule(!v.answer)
        requireRule((await db.query(`SELECT 1 FROM memberships m JOIN reports r ON r.id=m.report_id JOIN problems p ON p.code=m.code
          WHERE m.code=$1 AND r.session_id=$2 AND p.round=$3 AND p.state IN ('Awaiting citizen','Resolved')
          AND NOT EXISTS(SELECT 1 FROM privacy_requests pr WHERE pr.report_id=r.id)`,[v.code,v.session,v.round])).rows.length)
      }
      const photo=await cleanPhoto(v.photo)
      return db.transaction(async tx=>{
        const c=await locked(tx,v.code)
        if(c.round!==v.round||!(c.state==='Awaiting citizen'||(c.state==='Resolved'&&!v.answer)))throw new Stale()
        const member=(await tx.query<{id:string,answer:boolean|null}>(`SELECT r.id,prior.answer FROM memberships m JOIN reports r ON r.id=m.report_id
          LEFT JOIN votes prior ON prior.code=m.code AND prior.report_id=r.id AND prior.round=$2
          WHERE m.code=$1 AND r.session_id=$3 AND NOT EXISTS(SELECT 1 FROM privacy_requests pr WHERE pr.report_id=r.id) FOR UPDATE OF r`,[v.code,v.round,v.session])).rows[0]
        requireRule(member)
        if(member.answer===true&&!v.answer){
          await tx.query('INSERT INTO repair_disputes(code,round,report_id,comment,photo) VALUES($1,$2,$3,$4,$5)',[v.code,v.round,member.id,v.comment??'',photo?await stage(tx,photo):null])
          await tx.query("UPDATE problems SET state='Reopened',closed_at=null,escalated=true WHERE code=$1",[v.code])
          await record(tx,v.code,'Repair disputed after confirmation','Citizen')
          return {state:'Reopened'}
        }
        requireRule(member.answer===null&&c.state==='Awaiting citizen')
        await tx.query('INSERT INTO votes(code,round,report_id,answer,comment,photo) VALUES($1,$2,$3,$4,$5,$6)',[v.code,v.round,member.id,v.answer,v.comment??'',photo?await stage(tx,photo):null])
        const {eligible,confirmed}=await confirmations(tx,v.code,v.round)
        const state=!v.answer?'Reopened':confirmed<eligible?'Awaiting citizen':'Resolved'
        await tx.query("UPDATE problems SET state=$2,closed_at=CASE WHEN $2='Resolved' THEN now() END,extension_reason=CASE WHEN $2='Resolved' THEN null ELSE extension_reason END WHERE code=$1",[v.code,state])
        await record(tx,v.code,state==='Awaiting citizen'?'Citizen confirmed':state,'Citizen')
        return {state}
      })
    }
  }
}
