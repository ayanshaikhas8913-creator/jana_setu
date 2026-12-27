'use client'
import {useEffect,useState} from 'react'
import {Methods} from '../methods'
import {Inbox,RefreshCw,Search} from 'lucide-react'
import {useEnglish} from '../shell'
import {PushSettings} from '../alerts'
import {ReportLink} from './link'
import {post,date} from '../client'
import type {Notice} from '../../../../packages/contracts/operations'

type Item=Notice & {token:string,session:string}
export default function Reports(){
 const en=useEnglish()
 const [items,setItems]=useState<Item[]>([])
 const [ready,setReady]=useState(false)
 const [error,setError]=useState(false)
 const [search,setSearch]=useState('')
 const [filter,setFilter]=useState('All')
 const [refresh,reload]=useState(0)
 useEffect(()=>{
   let active=true,timer:number
   async function load(){
     const ids=Object.keys(localStorage).filter(k=>/^reporters:[a-f0-9]{64}$/.test(k)).flatMap(key=>{
       try{
         const values=JSON.parse(localStorage.getItem(key)||'[]')
         return Array.isArray(values)?values.filter(id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)).map((session:string)=>({session,token:key.slice(10)})):[]
       }catch{return []}
     })
     const results:Item[]=[]
     for(let i=0;i<ids.length;i+=100){
       const batch=ids.slice(i,i+100)
       const tokens=new Map(batch.map(item=>[item.session,item.token]))
       const rows=await post<(Notice & {session:string})[]>('citizen/alerts',{sessions:[...tokens.keys()]})
       results.push(...rows.map(row=>({...row,token:tokens.get(row.session)!})))
     }
     if(!active)return
     setItems(results.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)))
     setReady(true)
     setError(results.length!==ids.length)
   }
   async function check(){
     try{await load()}catch{if(active)setError(true)}
     finally{if(active)timer=window.setTimeout(check,15000)}
   }
   void check()
   return ()=>{active=false;clearTimeout(timer)}
 },[refresh])
 const visible=items.filter(i=>(filter==='All'||(filter==='Unread'?i.unread>0:i.needs_vote))&&[i.category,i.code,i.ward,i.state].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
 return <div className="hub inbox">
   <small>{en?'PRIVATE INBOX · THIS BROWSER':'निजी इनबॉक्स · यह ब्राउज़र'}</small><h1>{en?'My reports':'मेरी रिपोर्ट'}<span>.</span></h1>
   <p>{en?'Updates refresh every 15 seconds. Use a private code to link a report from another device.':'हर 15 सेकंड में अपडेट देखें। दूसरे डिवाइस से रिपोर्ट जोड़ने के लिए निजी कोड का उपयोग करें।'}</p>
   <div className="inboxTop">
     <section className="surface"><h2>{en?'Quick report':'नई शिकायत'}</h2><Methods/></section>
     <section className="surface"><h2>{en?'This browser':'यह ब्राउज़र'}</h2>
     <div className="counters"><div>{en?'Saved':'सहेजी गई'}<strong>{ready?items.length:'—'}</strong></div><div>{en?'Unread':'अपठित'}<strong>{ready?items.filter(i=>i.unread>0).length:'—'}</strong></div><div>{en?'Feedback due':'प्रतिक्रिया'}<strong>{ready?items.filter(i=>i.needs_vote).length:'—'}</strong></div></div>
     <ReportLink/></section>
   </div>
   <div className="rowTitle"><h2>{en?'Report history':'रिपोर्ट का इतिहास'}</h2><label className="findReport"><Search size={17}/><input type="search" aria-label={en?'Search reports':'रिपोर्ट खोजें'} placeholder={en?'Search ID, issue or ward':'नंबर, समस्या या वार्ड खोजें'} value={search} onChange={e=>setSearch(e.target.value)}/></label></div>
   <div className="tabs">{['All','Unread','Needs feedback'].map((f,i)=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{en?f:['सभी','अपठित','प्रतिक्रिया'][i]}</button>)}<button onClick={()=>reload(n=>n+1)}><RefreshCw size={16}/>{en?'Refresh':'अपडेट करें'}</button></div>
   {error&&<p role="alert">Some reports could not be loaded. Check your connection and refresh.</p>}
   {!ready&&!error&&<p className="skeleton">Checking updates…</p>}
   {ready&&!visible.length&&<div className="tile blank"><Inbox size={32}/><h2>{en?(items.length?'No matching reports':'No saved reports'):'कोई रिपोर्ट नहीं मिली'}</h2><a href="/report">{en?'Report a local issue':'समस्या दर्ज करें'} →</a></div>}
   <div className="tiles">{visible.map(r=><div key={r.session} className="tile">
     <small>{r.code} · {r.ward}</small>
     <h2>{r.category}</h2><strong>{r.state}</strong>
     <p>{r.kind} · {date(r.at)}</p>
     <p>{r.unread?r.unread+' new updates':'Up to date'}</p>
     <PushSettings session={r.session}/>
     <ReportLink session={r.session}/>
     <Rights session={r.session}/>
     <a className="button" href={'/track#'+r.token} onClick={()=>sessionStorage.setItem('activeReporter',r.session)}>{r.needs_vote?(en?'Review repair':'मरम्मत की समीक्षा करें'):(en?'View timeline':'प्रगति देखें')} →</a>
   </div>)}</div>
 </div>
}
function Rights({session}:{session:string}){
 const en=useEnglish()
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
 return <details><summary>{en?'Privacy options':'गोपनीयता विकल्प'}</summary>
   <button className="sample" onClick={()=>request('export')}>{en?'Download my report details':'रिपोर्ट डाउनलोड करें'}</button>
   <p>Withdrawal requests stop future channel updates and send a redaction request to a supervisor.</p>
   <button onClick={()=>request('withdraw')}>{en?'Request withdrawal':'वापसी का अनुरोध करें'}</button>
   <button className="sample" onClick={()=>request('status')}>{en?'Check request status':'अनुरोध की स्थिति देखें'}</button>
   <p role="status">{message}</p>
 </details>
}
