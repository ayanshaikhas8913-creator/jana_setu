'use client'
import {Wards} from '../wards'
import {Privacy} from './privacy'
import {Management} from './management'
import {useEffect,useState} from 'react'
import {departments,baseline,type Weights,type Policy} from '../../../../packages/contracts/operations'
import {officers,type Role,type Summary} from '../../../../packages/contracts/work'
import {post,date} from '../client'

export function Operations({rows,role,refresh}:{rows:Summary[],role:Role,refresh:()=>void}){
 const [jobs,setJobs]=useState<{id:string,kind:string,status:string,attempt:number}[]>()
 async function loadJobs(retry?:string){
   try{setJobs(await post('staff/jobs',{retry}))}
   catch{setMessage('Could not load or retry jobs.')}
 }
 const [audit,setAudit]=useState<{actor:string,code:string,at:string}[]>()
 const [history,setHistory]=useState<Policy[]>([])
 const [department,setDepartment]=useState<string>(departments[0])
 const [weights,setWeights]=useState<Weights>(baseline)
 const [reason,setReason]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 useEffect(()=>{
   post<Policy[]>('staff/policies',{action:'list'}).then(setHistory).catch(()=>setMessage('Could not load policy history.'))
 },[])
 const relevant=history.filter(p=>p.department===department)
 const current=relevant.find(p=>p.state==='Approved')
 const pending=relevant.find(p=>p.state==='Pending')
 const total=Object.values(weights).reduce((a,b)=>a+b,0)
 const open=rows.filter(r=>r.state!=='Resolved')
 async function update(action:string){
   setBusy(true)
   try{
     setHistory(await post<Policy[]>('staff/policies',action==='propose'?{action,department,reason,weights}:{action,revision:pending?.revision}))
     setReason('')
     setMessage('Decision recorded.')
     refresh()
   }catch{setMessage('Could not save. Refresh and check the current revision.')}
   finally{setBusy(false)}
 }
 return <div className="panel">
   <small>STAFF INSIGHTS</small>
   <Wards count={name=>open.filter(c=>c.ward===name).length}/>
   <h2>Department workload</h2>
   <div className="tiles">{departments.filter(d=>rows.some(r=>r.department===d)).map(d=>{
     const cases=rows.filter(r=>r.department===d)
     const done=cases.filter(r=>r.state==='Resolved').length
     return <div className="tile" key={d}><strong>{d}</strong><p>{cases.length-done} open · {done} resolved</p>
       <progress value={done} max={cases.length} aria-label={d+' resolution progress'}/>
       <p>{cases.filter(r=>r.state!=='Resolved'&&Date.parse(r.due_at)<Date.now()).length} overdue · {cases.filter(r=>r.previous_code).length} repeats</p></div>
   })}</div>
   {role==='Supervisor'&&<><Management/><Privacy/></>}
   <h3>Officer workload</h3>
   {Array.from(new Set([...officers,...open.flatMap(r=>r.owner_name?[r.owner_name]:[])])).map(o=><p key={o}>{o} · {open.filter(r=>r.owner_name===o).length} active assignments</p>)}
   {role==='Supervisor'&&<details><summary>Access log · Last 100 case and media reads</summary>
     <button onClick={async()=>{try{setAudit(await post('staff/audit',{}))}catch{setMessage('Access log unavailable.')}}}>Load access log</button>
     {audit?.map((row,i)=><p key={i}>{date(row.at)} · {row.actor} · {row.code}</p>)}
   </details>}
   {role==='Supervisor'&&<details><summary>Background processing</summary>
     <button onClick={()=>loadJobs()}>Check pending jobs</button>
     {jobs?.length===0&&<p>No pending jobs.</p>}
     {jobs?.map(j=><div key={j.id}>{j.kind} · {j.status} · {j.attempt} attempts
      {j.status==='dead'&&<button onClick={()=>loadJobs(j.id)}>Retry job</button>}</div>)}
   </details>}
   <h3>Department priority policy</h3>
   <label>Department<select value={department} onChange={e=>{setDepartment(e.target.value);setReason('');setMessage('')}}>{departments.map(d=><option key={d}>{d}</option>)}</select></label>
   <p>Current revision {current?.revision??0} · {describe(current?.weights??baseline)}</p>
   {pending?<div className="tile"><strong>Proposal {pending.revision}</strong><p>{describe(pending.weights)}</p><p>{pending.reason}</p>
     {role==='Supervisor'&&<><button disabled={busy} onClick={()=>update('approve')}>Approve revision</button><button className="sample" disabled={busy} onClick={()=>update('reject')}>Reject</button></>}</div>:
     role==='Dispatcher'&&<>
       <p>Propose percentage weights totalling 100. A supervisor must approve each revision.</p>
       <div className="tiles">{(Object.keys(weights) as (keyof Weights)[]).map(k=><label key={k}>{k}<input type="number" min={0} max={100} value={weights[k]} onChange={e=>setWeights({...weights,[k]:Number(e.target.value)})}/></label>)}</div>
       <textarea value={reason} placeholder="Why should the priority weights change?" aria-label="Policy reason" maxLength={400} onChange={e=>setReason(e.target.value)}/>
       <button disabled={busy||total!==100||reason.trim().length<5} onClick={()=>update('propose')}>Submit for review · {total}%</button>
     </>}
   <p role="status">{message}</p>
   {history.length>0&&<><h3>Policy history · All departments</h3>{history.map(p=><p key={p.revision}><strong>#{p.revision} · {p.department} · {p.state}</strong>{date(p.proposed_at)} · {describe(p.weights)} · {p.reason}</p>)}</>}
 </div>
}
export function describe(w:Weights){
 return 'Severity '+w.severity+' · Reports '+w.reports+' · Age '+w.age+' · Impact '+w.impact
}
