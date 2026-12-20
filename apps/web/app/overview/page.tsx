'use client'
import {useEffect,useState} from 'react'
import {post} from '../client'
type Group={department:string,ward:string,total:number,resolved:number,overdue:number,repeat:number,reports:number}
export default function Overview(){
 const [data,setData]=useState<Group[]>()
 const [ward,setWard]=useState('')
 const [error,setError]=useState(false)
 const [refresh,reload]=useState(0)
 useEffect(()=>{
   let active=true
   setError(false)
   post<Group[]>('overview',{}).then(rows=>{if(active)setData(rows)}).catch(()=>{if(active)setError(true)})
   return ()=>{active=false}
 },[refresh])
 const rows=(data||[]).filter(r=>!ward||r.ward===ward)
 function sum(key:keyof Omit<Group,'ward'|'department'>,department?:string){
   return rows.reduce((n,r)=>n+(!department||r.department===department?r[key]:0),0)
 }
 const total=sum('total')
 const resolved=sum('resolved')
 return <div className="hub">
   <small>PUBLIC OVERVIEW · SYNTHETIC DATA</small>
   <h1>City services<span>.</span></h1>
   <p>Follow local work across departments. Multiple reports of the same issue count as one case.</p>
   <div className="tabs">{['',...new Set(data?.map(r=>r.ward))].map(w=><button key={w} aria-pressed={ward===w} onClick={()=>setWard(w)}>{w||'All wards'}</button>)}<button onClick={()=>reload(n=>n+1)}>Refresh</button></div>
   {error?<p role="alert">Could not load statistics. Try refreshing.</p>:!data?<p>Loading…</p>:!total?<p>No reports in this area yet.</p>:<>
     <div className="tiles">{[['Reports',sum('reports')],['Open cases',total-resolved],['Resolved',resolved],['Overdue',sum('overdue')]].map(([name,value])=><div key={name} className="tile"><small>{name}</small><h2>{value}</h2></div>)}</div>
     <div className="tile"><small>RESOLUTION BY DEPARTMENT</small>
       {Array.from(new Set(rows.map(r=>r.department))).map(d=><div className="breakdown" key={d}>
         <strong>{d}</strong>
         <progress aria-label={d} value={sum('resolved',d)} max={sum('total',d)}/>
         <span>{sum('resolved',d)} of {sum('total',d)} resolved</span>
       </div>)}
     </div>
     <p>{sum('repeat')} repeat cases flagged · {sum('reports')-total} additional reports linked</p>
   </>}
 </div>
}
