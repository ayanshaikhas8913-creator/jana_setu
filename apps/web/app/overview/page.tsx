'use client'
import {useEffect,useState} from 'react'
import {Wards} from '../wards'
import {useEnglish} from '../shell'
import {ClipboardList,Clock3,CircleCheck,AlarmClock,RefreshCw} from 'lucide-react'
import {post} from '../client'
type Group={department:string,ward:string,total:number,resolved:number,overdue:number,repeat:number,reports:number}
export default function Overview(){
 const en=useEnglish()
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
   <small>{en?'INDORE PILOT · SAMPLE DATA':'इंदौर पायलट · नमूना डेटा'}</small>
   <h1>{en?'City overview':'शहर का अवलोकन'}<span>.</span></h1>
   <p>{en?'See how local services are responding. Reports about the same issue count as one case.':'स्थानीय सेवाओं की प्रगति देखें। एक समस्या की कई रिपोर्ट एक मामला मानी जाती हैं।'}</p>
   <div className="tabs"><button aria-pressed={!ward} onClick={()=>setWard('')}>{en?'All wards':'सभी वार्ड'}</button>
   {ward&&<button aria-pressed onClick={()=>setWard('')}>{ward} ×</button>}
   <button onClick={()=>reload(n=>n+1)}><RefreshCw size={16}/>{en?'Refresh':'अपडेट करें'}</button></div>
   {error?<p role="alert">Could not load statistics. Try refreshing.</p>:!data?<p className="skeleton">Loading…</p>:<>
     <div className="tiles stats">{[[en?'Reports':'रिपोर्ट',sum('reports')],[en?'Open cases':'खुले मामले',total-resolved],[en?'Resolved':'हल हुए',resolved],[en?'Overdue':'विलंबित',sum('overdue')]].map(([name,value],i)=>{
       const Icon=[ClipboardList,Clock3,CircleCheck,AlarmClock][i]
       return <div key={name} className="tile"><Icon size={23}/><small>{name}</small><h2>{value}</h2></div>
     })}</div>
     <div className="overviewGrid">
     <div className="tile"><Wards selected={ward} choose={setWard} count={w=>data.filter(r=>r.ward===w).reduce((a,r)=>a+r.total-r.resolved,0)}/></div>
     <div className="tile"><h3>{en?'Resolution by department':'विभाग के अनुसार समाधान'}</h3>
       {!total&&<p>{en?'No reports in this area yet.':'इस क्षेत्र में अभी कोई रिपोर्ट नहीं है।'}</p>}
       {Array.from(new Set(rows.map(r=>r.department))).map(d=><div className="breakdown" key={d}>
         <strong>{d}</strong>
         <progress aria-label={d} value={sum('resolved',d)} max={sum('total',d)}/>
         <span>{sum('resolved',d)} / {sum('total',d)} {en?'resolved':'हल हुए'}</span>
       </div>)}
     </div>
     </div><p>{sum('repeat')} {en?'repeat cases flagged':'दोहराए गए मामले'} · {sum('reports')-total} {en?'additional reports linked':'अन्य रिपोर्ट जुड़ीं'}</p>
   </>}
 </div>
}
