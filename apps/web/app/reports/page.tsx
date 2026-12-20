'use client'
import {useEffect,useState} from 'react'
import {post,date} from '../client'
import type {Notice} from '../../../../packages/contracts/operations'

type Item=Notice & {token:string,session:string}
export default function Reports(){
 const [items,setItems]=useState<Item[]>([])
 const [ready,setReady]=useState(false)
 const [error,setError]=useState(false)
 const [filter,setFilter]=useState('All')
 const [refresh,reload]=useState(0)
 useEffect(()=>{
   let active=true
   async function load(){
     const ids=Object.keys(localStorage).filter(k=>/^reporters:[a-f0-9]{64}$/.test(k)).flatMap(key=>{
       const values:string[]=JSON.parse(localStorage.getItem(key)||'[]')
       return values.map(session=>({session,token:key.slice(10)}))
     })
     const results=await Promise.allSettled(ids.map(async item=>({...item,...await post<Notice>('citizen/inbox',{session:item.session})})))
     if(!active)return
     setItems(results.flatMap(r=>r.status==='fulfilled'?[r.value]:[]).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)))
     setReady(true)
     setError(results.some(r=>r.status==='rejected'))
   }
   load().catch(()=>{if(active)setError(true)})
   return ()=>{active=false}
 },[refresh])
 const visible=items.filter(i=>filter==='All'||(filter==='Unread'?i.unread>0:i.needs_vote))
 return <div className="hub">
   <small>PRIVATE INBOX · THIS BROWSER</small><h1>My reports<span>.</span></h1>
   <p>Each report saved in this browser has its own updates. Keep your original browser profile to respond to a repair.</p>
   <div className="tabs">{['All','Unread','Needs feedback'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}<button onClick={()=>reload(n=>n+1)}>Refresh</button></div>
   {error&&<p role="alert">Some reports could not be loaded. Check the local API and refresh.</p>}
   {!ready&&!error&&<p>Checking updates…</p>}
   {ready&&!visible.length&&<div className="tile"><h2>{items.length?'Nothing here yet':'No saved reports'}</h2><a href="/">Report a local issue →</a></div>}
   <div className="tiles">{visible.map(r=><div key={r.session} className="tile">
     <small>{r.code} · {r.ward}</small>
     <h2>{r.category}</h2><strong>{r.state}</strong>
     <p>{r.kind} · {date(r.at)}</p>
     <p>{r.unread?r.unread+' new updates':'Up to date'}</p>
     <Rights session={r.session}/>
     <a className="button" href={'/track#'+r.token} onClick={()=>sessionStorage.setItem('activeReporter',r.session)}>{r.needs_vote?'Review repair':'View timeline'} →</a>
   </div>)}</div>
 </div>
}
function Rights({session}:{session:string}){
 const [message,set]=useState('')
 async function request(action:string){
   try{
     const result=await post<{state:string}>('citizen/privacy',{session,action})
     if(action==='export'){
       const link=document.createElement('a')
       link.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}))
       link.download='my-report.json'
       link.click()
       setTimeout(()=>URL.revokeObjectURL(link.href),1000)
     }else set(result.state)
   }catch{set('Unable to process request.')}
 }
 return <details><summary>Privacy options</summary>
   <button className="sample" onClick={()=>request('export')}>Download my report details</button>
   <p>Withdrawal requests stop future channel updates and send a redaction request to a supervisor.</p>
   <button onClick={()=>request('withdraw')}>Request withdrawal</button>
   <button className="sample" onClick={()=>request('status')}>Check request status</button>
   <p role="status">{message}</p>
 </details>
}
