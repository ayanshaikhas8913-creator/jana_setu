import type {Summary,PreviewCase} from '../../../../packages/contracts/work'
import {ArrowUpRight,ChartPie,ClipboardList,Clock3,TriangleAlert,CircleCheck,Download,Printer} from 'lucide-react'
import {Wards} from '../wards'
import {date} from '../client'
const palette=['#00834a','#3d82d9','#e89725','#7c59ce','#12a6a0','#ba5250','#49627d','#986230','#c65a96','#91a325']
type Props={rows:PreviewCase[],open:(code:string)=>void}
export function CaseTable({rows,open}:Props){
 return <div className="tableScroll"><table><thead><tr>{['Report ID','Issue','Ward','Priority score','Status','Reported'].map(label=><th key={label}>{label}</th>)}</tr></thead>
 <tbody>{rows.map(c=><tr key={c.code}>
   <td><button onClick={()=>open(c.code)}>{c.code} <ArrowUpRight size={15}/></button></td>
   <td>{c.category}</td><td>{c.ward}</td><td>{c.score} / 100</td>
   <td><span className={'tag '+(c.state==='Resolved'?'good':c.escalated?'urgent':'ongoing')}>{c.state}</span></td><td>{date(c.registered_at)}</td>
 </tr>)}</tbody></table>{!rows.length&&<p>No cases in this selection.</p>}</div>
}
export function Export({rows}:{rows:Summary[]}){
 function save(){
   const lines=[['Case ID','Category','Ward','Department','Priority score','Status','Registered','Deadline'],
     ...rows.map(r=>[r.code,r.category,r.ward,r.department,r.score,r.state,r.registered_at,r.due_at])]
   const csv=lines.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
   a.download='indore-cases-'+new Date().toISOString().slice(0,10)+'.csv'
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 return <div className="downloads"><button disabled={!rows.length} onClick={save}><Download size={16}/>Export CSV</button><button className="secondary" onClick={()=>window.print()}><Printer size={16}/>Print</button></div>
}
export function Dashboard({rows,open,filter,all,ward,choose}:{filter:(name:string)=>void,all:PreviewCase[],ward:string,choose:(name:string)=>void}&Props){
 const pending=rows.filter(r=>r.state!=='Resolved')
 const byCategory=Array.from(new Set(rows.map(r=>r.category))).map(name=>({name,n:rows.filter(r=>r.category===name).length})).sort((a,b)=>b.n-a.n)
 let percent=0
 const slices=byCategory.map(({n},i)=>{
   const start=percent
   percent+=100*n/rows.length
   return palette[i%palette.length]+' '+start+'% '+percent+'%'
 })
 const metrics=[
   [ClipboardList,'All cases',rows.length,'All'],[Clock3,'Open',pending.length,'Open'],
   [TriangleAlert,'Escalated',pending.filter(r=>r.escalated).length,'Escalated'],
   [CircleCheck,'Resolved',rows.length-pending.length,'Resolved']
 ] as const
 return <>
   <div className="workStats">{metrics.map(([Icon,label,n,scope])=><button key={label} onClick={()=>filter(scope)}><Icon size={20}/><span>{label}<strong>{n}</strong></span></button>)}</div>
   <div className="dashGrid">
     <section className="officeCard"><Wards count={name=>all.filter(c=>c.ward===name&&c.state!=='Resolved').length} selected={ward} choose={choose}/></section>
     <section className="officeCard"><h2><ChartPie size={19}/> Cases by category</h2>
     <div className="splitChart"><div className="ring" style={{background:slices.length?'conic-gradient('+slices.join(',')+')':'var(--line)'}}><b>{rows.length}</b></div>
     <div>{byCategory.map(({name,n},i)=><div key={name} className="keyRow"><i style={{background:palette[i%palette.length]}}/>{name}<strong>{n}</strong></div>)}{!rows.length&&<p>No cases yet.</p>}</div></div></section>
   </div>
   <section className="officeCard"><div className="rowTitle"><h2>Highest priority open cases</h2><button onClick={()=>filter('Open')}>View queue →</button></div>
     <CaseTable rows={[...pending].sort((a,b)=>b.score-a.score).slice(0,5)} open={open}/>
   </section>
 </>
}
