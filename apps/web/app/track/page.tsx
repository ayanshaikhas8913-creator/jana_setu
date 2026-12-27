'use client'
import {useState,useEffect} from 'react'
import type {Tracking} from '../../../../packages/contracts/intake'
import type {Timeline} from '../../../../packages/contracts/work'
import {MediaNotice,useMediaMode} from '../clip'
import {preview} from '../photo'
import {CircleCheck,Clock3,Share2,ArrowLeft,ThumbsUp,MessageSquareWarning} from 'lucide-react'
import {useEnglish} from '../shell'
import {date,post} from '../client'

export default function Track(){
 const english=useEnglish()
 const media=useMediaMode()
 const [data,setData]=useState<Tracking>()
 const [historyData,setTimeline]=useState<Timeline>()
 const [error,setError]=useState('')
 const [link,setLink]=useState('')
 const [sessions,setSessions]=useState<string[]>([])
 const [index,setIndex]=useState<number|null>(null)
 const [comment,setComment]=useState('')
 const [photo,setPhoto]=useState<string>()
 const [disputing,setDisputing]=useState(false)
 const [busy,setBusy]=useState(false)
 const [refresh,reload]=useState(0)
 const [copy,setCopy]=useState('Copy tracking link')
 useEffect(()=>{
   let token=location.hash.slice(1)
   if(!token)try{token=sessionStorage.getItem('tracking')||''}catch{}
   if(!token){setError('Open a tracking link from your receipt.');return}
   let active=true
   let ids:string[]=[]
   try{
     const saved=JSON.parse(localStorage.getItem('reporters:'+token)||'[]')
     if(Array.isArray(saved))ids=saved.filter(id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id))
   }catch{}
   if(index===null){
     let selected=''
     try{
       selected=sessionStorage.getItem('activeReporter')||''
       sessionStorage.removeItem('activeReporter')
     }catch{}
     setIndex(Math.max(0,ids.indexOf(selected)))
     return
   }
   setTimeline(undefined)
   setError('')
   Promise.all([post<Tracking>('tracking/resolve',{token}),post<Timeline>('tracking/timeline',{token,session:ids[index]})])
    .then(([result,timeline])=>{
      if(!active)return
      try{
        sessionStorage.setItem('tracking',token)
        history.replaceState(null,'',location.pathname)
      }catch{}
      setLink(location.origin+location.pathname+'#'+token)
      if(ids[index])post('citizen/inbox',{session:ids[index],readThrough:timeline.events.length}).catch(()=>setError('Unable to mark updates as read.'))
      setData(result)
      setSessions(ids)
      setTimeline(timeline)
    }).catch(()=>{if(active)setError('Unable to load this complaint. Reopen your original link.')})
   return ()=>{active=false}
 },[index,refresh])
 async function vote(answer:boolean){
   setBusy(true)
   try{
     await post('demo/votes',{code:data?.code,session:sessions[index??0],round:historyData?.round,answer,comment:answer?undefined:comment,photo:answer?undefined:photo},!answer&&photo?media:undefined)
     setTimeline(undefined);setDisputing(false);setPhoto(undefined);setComment('');reload(x=>x+1)
   }catch(e){setError(photo?(e as Error).message:'Unable to confirm. Refresh to check the latest status.')}
   finally{setBusy(false)}
 }
 return <div className="tracking"><section><a className="backLink" href="/reports"><ArrowLeft size={16}/> {english?'My reports':'मेरी रिपोर्ट'}</a><small>{english?'PUBLIC TRACKING':'सार्वजनिक स्थिति'}</small><h1>{english?'Report status':'शिकायत की स्थिति'}<span>.</span></h1>
   <p>{english?'Anyone with the link can see the status. Review repairs from the original browser or a linked device.':'लिंक वाला कोई भी व्यक्ति स्थिति देख सकता है। मरम्मत की समीक्षा मूल ब्राउज़र या लिंक किए डिवाइस से करें।'}</p>
   {data&&<div className="surface detailBox">
     <h2>{data.category}</h2><strong className="statePill">{data.state}</strong>
     <dl>{[[english?'Ward':'वार्ड',data.ward],[english?'Department':'विभाग',data.department],[english?'Reported':'दर्ज',date(data.registered_at)],[english?'Due':'समय सीमा',date(data.due_at)]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
   </div>}
   {sessions.length>1&&<label>Saved report <select disabled={busy} value={index??0} onChange={e=>{setDisputing(false);setPhoto(undefined);setComment('');setTimeline(undefined);setIndex(Number(e.target.value))}}>{sessions.map((_,i)=><option key={i} value={i}>Reporter {i+1}</option>)}</select></label>}
   {historyData?.repair&&<div className="tile">
     <small>REPAIR · ATTEMPT {historyData.round}</small>
     <p>{historyData.repair.summary||'A supervisor reviewed the repair.'}</p>
     {historyData.canVote&&<p>Reminder scheduled for {date(historyData.repair.reminder)}. The case stays open without a response.</p>}
   </div>}
   {historyData?.canVote&&!disputing&&<><h2>Has the issue been fixed?</h2><button disabled={busy} onClick={()=>vote(true)}><ThumbsUp size={17}/>{english?'Yes, fixed':'हाँ, ठीक हो गया'}</button></>}
   {(historyData?.canVote||historyData?.canDispute)&&(!disputing?<button className="secondary" disabled={busy} onClick={()=>setDisputing(true)}><MessageSquareWarning size={17}/>{historyData.canDispute?'Report a problem after confirmation':'No, report a problem'}</button>:<>
      <label>What still needs work? (optional)<textarea maxLength={600} value={comment} onChange={e=>setComment(e.target.value)}/></label>
      {media!=='disabled'&&<><MediaNotice mode={media}/><label>Optional sample photo<input type="file" accept="image/png,image/jpeg" disabled={busy} onChange={async e=>{
        const file=e.target.files?.[0]
        setPhoto(undefined)
        if(!file)return
        setBusy(true)
        try{setPhoto(await preview(file))}catch{setError('Choose another image or continue without it.')}finally{setBusy(false)}
      }}/></label>{photo&&<button className="sample" disabled={busy} onClick={()=>setPhoto(undefined)}>Remove photo</button>}</>}
      <button disabled={busy} onClick={()=>vote(false)}>Reopen case</button>
      <button className="sample" disabled={busy} onClick={()=>{setDisputing(false);setComment('');setPhoto(undefined)}}>Cancel</button></>)}
   {historyData?.voted&&<p>Feedback recorded for this repair attempt.{data?.state==='Awaiting citizen'&&' Other reporters still need to respond.'}</p>}
   {data?.state==='Awaiting citizen'&&historyData&&!historyData.repair&&<p>Feedback requires an active report saved in this browser.</p>}
 </section>
 <article><div className="bar">{data?.code||'Tracking'}</div><div className="body">
   {error&&<p role="alert">{error}</p>}
   {data?<><h2>{english?'Progress timeline':'प्रगति का क्रम'}</h2>
     <ol className="timeline">{historyData?.events.map((event,i)=><li key={i}>{i===historyData.events.length-1&&data.state!=='Resolved'?<Clock3 size={20}/>:<CircleCheck size={20}/>}<strong>{event.kind}</strong><time dateTime={event.at}>{date(event.at)}</time></li>)}</ol>
     <button onClick={async()=>{try{await navigator.clipboard.writeText(link);setCopy('Copied')}catch{setCopy('Copy unavailable')}}}><Share2 size={16}/>{copy}</button>
   </>:!error&&<p>Checking link…</p>}
   <button className="sample" onClick={()=>reload(x=>x+1)}>{english?'Refresh status':'स्थिति अपडेट करें'}</button>
   <a className="reset" href="/report">{english?'New report':'नई शिकायत'}</a>
 </div></article></div>
}
