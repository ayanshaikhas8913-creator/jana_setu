'use client'
import {useEffect,useState} from 'react'
import {date,post} from './client'

type Settings={enabled:boolean,publicKey?:string}
async function notifications(){
 if(!('serviceWorker' in navigator)||!('Notification' in window)||await Notification.requestPermission()!=='granted')
   throw Error('Browser notifications unavailable')
 await navigator.serviceWorker.register('/alerts.js')
 return navigator.serviceWorker.ready
}

export function PushSettings({session}:{session:string}){
 const [settings,set]=useState<Settings>()
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 async function update(action:'check'|'enable'|'disable'){
   setBusy(true);setError('')
   try{
     const device=localStorage.getItem('push-device')||crypto.randomUUID()
     localStorage.setItem('push-device',device)
     let subscription
     if(action==='disable')subscription=null
     if(action==='enable'){
       const registration=await notifications()
       const sub=await registration.pushManager.getSubscription()??await registration.pushManager.subscribe({
         userVisibleOnly:true,applicationServerKey:settings!.publicKey
       })
       subscription={endpoint:sub.endpoint,keys:sub.toJSON().keys}
     }
     set(await post<Settings>('citizen/push',{session,device,subscription}))
   }catch{setError('Could not update alerts. Check browser permissions and retry.')}
   finally{setBusy(false)}
 }
 return <details onToggle={e=>{if(e.currentTarget.open&&!busy)void update('check')}}>
   <summary>Browser alerts</summary>
   <p>Optional notifications for this report on this device. Your browser’s push service delivers a generic alert.</p>
   {settings&&(settings.enabled||settings.publicKey?
     <button className="sample" disabled={busy} onClick={()=>update(settings.enabled?'disable':'enable')}>{settings.enabled?'Turn off alerts':'Enable browser alerts'}</button>:
     <p>Browser push unavailable. Updates still appear here.</p>)}
   {busy&&<p role="status">Checking settings…</p>}
   {error&&<p role="alert">{error}</p>}
 </details>
}

type Alert={code:string,kind:string,seq:number,at:string}
type Pending={code:string,state:string,category:string,ward:string,due_at:string,overdue:boolean,extension:boolean}
type Inbox=Settings&{actor:string,scope:string,events:Alert[],pending:Pending[],applications:number[]}
export function StaffAlerts({role,open,review}:{role:string,open:(code:string)=>void,review?:()=>void}){
 const [data,set]=useState<Inbox>()
 const [error,notify]=useState('')
 const [deviceError,warn]=useState('')
 const [busy,wait]=useState(false)
 const [seen,mark]=useState(0)
 const [local,toggle]=useState(false)
 const [panel,show]=useState<'pending'|'recent'>('pending')
 useEffect(()=>{
   let active=true,timer:number,last=0
   async function load(){
     try{
       const result=await post<Inbox>('staff/alerts',{})
       if(!active)return
       if(result.actor!==role){window.dispatchEvent(new Event('staff-expired'));return}
       set(result);notify('')
       const latest=Date.parse(result.events[0]?.at||'')||0
       if(local&&last&&latest>last&&Notification.permission==='granted'){
         navigator.serviceWorker.ready.then(r=>{if(active)return r.showNotification('JanaSetu staff desk',{body:'New work updates are available.',tag:'janasetu-staff'})}).catch(()=>{})
       }
       last=latest
       try{mark(Number(localStorage.getItem('staff-read-'+result.scope))||0)}catch{}
     }catch{if(active)notify('Alerts unavailable. Retrying automatically.')}
     finally{if(active)timer=window.setTimeout(load,15000)}
   }
   void load()
   return ()=>{active=false;clearTimeout(timer)}
 },[role,local])
 async function update(){
   if(!data)return
   wait(true);warn('')
   try{
     if(!data.publicKey){
       if(!local)await notifications()
       toggle(!local);return
     }
     let subscription=null
     if(!data.enabled){
       const registration=await notifications()
       const sub=await registration.pushManager.getSubscription()??await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:data.publicKey})
       subscription={endpoint:sub.endpoint,keys:sub.toJSON().keys}
     }
     const {enabled}=await post<Settings>('staff/push',{subscription})
     set({...data,enabled})
   }catch{warn('Allow notifications in your browser. On iPhone, open JanaSetu from your Home Screen.')}
   finally{wait(false)}
 }
 const pending=data?.pending??[],events=data?.events??[],requests=data?.applications.length??0
 const unread=events.filter(e=>Date.parse(e.at)>seen).length
 const late=pending.filter(p=>p.overdue).length
 return <details className="alerts workInbox">
   <summary>Staff alerts <span aria-live="polite">{data&&<> · {unread} new · {pending.length} pending{late>0&&<strong> · {late} overdue</strong>}{requests>0&&' · '+requests+' access requests'}</>}</span></summary>
   {error&&<p role="alert">{error}</p>}
   {data&&<>
    <div className="workTabs">
      <button aria-pressed={panel==='pending'} onClick={()=>show('pending')}>Pending work</button>
      <button aria-pressed={panel==='recent'} onClick={()=>show('recent')}>Recent updates</button>
    </div>
    {requests>0&&review&&<button className="sample" onClick={review}>Review staff access ({requests})</button>}
    {panel==='pending'?<>
      {!pending.length&&<p>No pending cases for your role.</p>}
      {pending.map(p=><button className="sample" key={p.code} onClick={()=>open(p.code)}>
       {p.category} · {p.ward} · {p.code}<br/>{p.extension?'Extension requested':p.state} · {p.overdue?'Overdue since':'Due'} {date(p.due_at)}
      </button>)}
    </>:<>
      <p>Latest 40 updates · refreshes every 15 seconds</p>
      {unread>0&&<button onClick={()=>{
        const value=Date.parse(events[0].at)
        mark(value)
        try{localStorage.setItem('staff-read-'+data.scope,String(value))}catch{}
      }}>Mark updates as read</button>}
      {!events.length&&<p>No recent activity.</p>}
      {events.map(e=><button className="sample" key={e.code+e.seq} onClick={()=>open(e.code)}>{Date.parse(e.at)>seen&&<strong>New · </strong>}{e.kind} · {e.code} · {date(e.at)}</button>)}
    </>}
    <p>{data.publicKey?'Receive private alerts on this device until sign-out or session expiry.':'Desktop alerts work while this page is open.'}</p>
    <button disabled={busy} onClick={update}>{data.enabled||local?'Turn off notifications':'Enable notifications'}</button>
    {deviceError&&<p role="alert">{deviceError}</p>}
   </>}
 </details>
}
