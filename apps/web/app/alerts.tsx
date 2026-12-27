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
export function StaffAlerts({role,open}:{role:string,open:(code:string)=>void}){
 const [items,setItems]=useState<Alert[]>([])
 const [error,setError]=useState('')
 const [enabled,setEnabled]=useState(false)
 const [unread,setUnread]=useState(0)
 useEffect(()=>{
   let active=true,timer:number
   let previous=new Set<string>()
   let first=true
   async function load(){
     try{
       const result=await post<{actor:string,events:Alert[]}>('staff/alerts',{})
       if(!active)return
       if(result.actor!==role){window.dispatchEvent(new Event('staff-expired'));return}
       const events=result.events
       const key=(e:Alert)=>e.code+'-'+e.seq
       const count=events.filter(e=>!previous.has(key(e))).length
       setItems(events);setError('')
       if(!first&&count>0){
         setUnread(n=>n+count)
         if(enabled&&Notification.permission==='granted'){
           navigator.serviceWorker.ready.then(r=>{if(active)return r.showNotification('JanaSetu staff desk',{body:'New work updates are available.',tag:'janasetu-staff'})}).catch(()=>{})
         }
       }
       previous=new Set(events.map(key))
       first=false
     }catch{if(active)setError('Alerts unavailable. Retrying automatically.')}
     finally{if(active)timer=window.setTimeout(load,15000)}
   }
   void load()
   return ()=>{active=false;clearTimeout(timer)}
 },[role,enabled])
 return <details className="alerts" onToggle={e=>{if(e.currentTarget.open)setUnread(0)}}>
   <summary>Staff alerts · {unread?unread+' new':'Recent activity'}</summary>
   <p>Latest 40 updates · checks every 15 seconds while signed in.</p>
   <button className="sample" onClick={async()=>{
     if(enabled){setEnabled(false);return}
     try{await notifications();setEnabled(true)}catch{setError('Check browser notification permissions.')}
   }}>{enabled?'Mute desktop alerts':'Enable desktop alerts for this session'}</button>
   {error&&<p role="alert">{error}</p>}
   {items.map(e=><button className="sample" key={e.code+e.seq} onClick={()=>{setUnread(0);open(e.code)}}>{e.kind} · {e.code} · {date(e.at)}</button>)}
   {!items.length&&!error&&<p>No recent activity.</p>}
 </details>
}
