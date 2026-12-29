import {useEffect,useState,type ReactNode} from 'react'
import {MessageCircle, X} from 'lucide-react'
import {departments} from '../../../../packages/contracts/operations'
import {StaffAlerts} from '../alerts'
import {post,date} from '../client'

type Profile={email:string,state?:string,position?:string,department?:string}
type Employee=Profile&{id:number,name:string}
type TeamQueue={
 people:{officer:string,name:string,capacity:number,load:number}[]
 cases:{code:string,category:string,ward:string,state:string,version:number,owner_name:string|null,excluded:string|null,due_at:string,description:string}[]
}
export function Access({logout,children}:{logout:()=>void,children:ReactNode}){
 const [profile,set]=useState<Profile>()
 const [message,notify]=useState('')
 const [busy,wait]=useState(false)
 async function refresh(){
   try{set(await post<Profile>('staff/profile',{}))}
   catch{notify('Please sign out and sign in again to check your access.')}
 }
 useEffect(()=>{void refresh()},[])
 if(profile?.state==='Approved'){
   if(profile.position==='Viewer')return children
   if(profile.position==='Head')return <Department department={profile.department!} logout={logout}/>
 }
 return <article className="desk staffForm"><div className="bar">Staff access</div><div className="body">
   {profile&&<><p>{profile.email}</p>
    {profile.state==='Pending'?<><h2>Waiting for approval</h2><p>{profile.position} · {profile.department}</p><p>Your supervisor will check your details. Sign in again after approval.</p></>
    :profile.state==='Approved'?<p>Sign in again to open your queue.</p>
    :<form onSubmit={async e=>{
      e.preventDefault();wait(true);notify('')
      try{await post('staff/apply',Object.fromEntries(new FormData(e.currentTarget)));await refresh()}
      catch{notify('Could not send your request. Refresh to check its status.')}
      finally{wait(false)}
    }}>
     {profile.state&&<p>Previous request · {profile.state}</p>}
     <h2>Join your team</h2><p>A supervisor must confirm your role before you can access the desk.</p>
     <label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={70} required/></label>
     <label>Department<select name="department" required defaultValue=""><option value="" disabled>Choose department</option>{departments.map(d=><option key={d}>{d}</option>)}</select></label>
     <label>Requested role<select name="position"><option value="Officer">Field officer</option><option value="Head">Department head</option><option value="Viewer">Viewer · samples only</option></select></label>
     <button disabled={busy}>Request approval</button>
    </form>}</>}
   <p role="status">{message}</p><button className="deskLink" onClick={logout}>Sign out</button>
 </div></article>
}

export function Directory({refresh}:{refresh:number}){
 const [rows,set]=useState<Employee[]>()
 const [message,notify]=useState('')
 const [busy,wait]=useState(false)
 async function load(){
   try{set(await post<Employee[]>('staff/team',{}))}
   catch{notify('Unable to load staff. Please refresh.')}
 }
 useEffect(()=>{void load()},[refresh])
 async function review(row:Employee,state:string){
   if(!window.confirm(state+' · '+row.name+' · '+row.position+' · '+row.department+'?'))return
   wait(true)
   try{await post('staff/decision',{state,id:row.id});notify(row.name+' · '+state+'. Ask them to sign in again.')}
   catch{notify('Check the current request status. Only one head can be active per department.')}
   finally{await load();wait(false)}
 }
 const pending=rows?.filter(r=>r.state==='Pending')
 return <section className="officeCard directory"><h2>Access requests {pending&&'· '+pending.length}</h2>
   <p>Check the email, role and department against the employee register before approving.</p>
   <p role="status">{message}</p>
   {pending?.map(r=><div className="heading teamRow" key={r.id}><div><strong>{r.name} · {r.position}</strong><p>{r.department} · {r.email}</p></div>
    <button disabled={busy} onClick={()=>review(r,'Approved')}>Approve</button><button className="deskLink" disabled={busy} onClick={()=>review(r,'Rejected')}>Reject</button></div>)}
   {rows&&<><h2>Department coverage</h2><p>Reassign open work when removing an officer. Revoke an existing head before appointing a replacement.</p>
   {departments.map(d=>{
     const team=rows.filter(r=>r.department===d&&r.state==='Approved')
     const head=team.find(r=>r.position==='Head')
     return <details key={d} className="teamRow"><summary>{d} · {head?'Head — '+head.name:'Head needed'} · {team.filter(r=>r.position==='Officer').length} officers</summary>
     {!team.length&&<p>No approved staff.</p>}
     {team.map(r=><div className="heading" key={r.id}><div><strong>{r.name} · {r.position} #{r.id}</strong><p>{r.email}</p></div><button className="deskLink" disabled={busy} onClick={()=>review(r,'Revoked')}>Revoke access</button></div>)}</details>
   })}</>}
 </section>
}

function Department({department,logout}:{department:string,logout:()=>void}){
 const [data,set]=useState<TeamQueue>()
 const [message,notify]=useState('')
 const [busy,wait]=useState(false)
 async function load(){
   try{set(await post<TeamQueue>('staff/department',{}))}
   catch{set(undefined);notify('Unable to refresh. Check your access and sign in again.')}
 }
 useEffect(()=>{void load()},[])
 return <div className="desk"><div className="office previewOffice"><div className="heading"><div><small>DEPARTMENT HEAD · INDORE</small><h1>{department}</h1></div><button onClick={load}>Refresh</button><button onClick={logout}>Sign out</button></div>
 <StaffAlerts role="Head" open={async code=>{
   await load()
   requestAnimationFrame(()=>{
     const form=document.getElementById('dispatch-'+code)
     if(form)form.scrollIntoView({block:'center'})
     notify(form?'Selected '+code:code+' is no longer in the dispatch queue.')
   })
 }}/>
 <p role="status">{message}</p>
 {data&&<><h2>Dispatch queue · {data.cases.length}</h2>
 {!data.people.length&&<p>No available officers. Ask your supervisor to approve a team member.</p>}
 {!data.cases.length&&<p>No cases need assignment or handover.</p>}
 {data.cases.map(c=><form className="officeCard" id={'dispatch-'+c.code} key={c.code+c.version} onSubmit={async e=>{
   e.preventDefault();wait(true)
   try{await post('staff/assign',{code:c.code,version:c.version,...Object.fromEntries(new FormData(e.currentTarget))});notify(c.code+' assigned.')}
   catch{notify('Assignment failed. Check capacity and eligibility, then try again.')}
   finally{await load();wait(false)}
 }}>
   <small>{c.code} · {c.ward} · Due {date(c.due_at)}</small><h2>{c.category} · {c.state}</h2><p>{c.description}</p>
   <strong>{c.owner_name||'Unassigned'}</strong>
   <label>Officer and workload<select name="officer" required defaultValue=""><option value="">Choose an officer</option>{data.people.filter(p=>p.officer!==c.owner_name&&p.officer!==c.excluded).map(p=><option key={p.officer} value={p.officer} disabled={p.load>=p.capacity}>{p.name} · {p.officer} · {p.load}/{p.capacity}</option>)}</select></label>
   <label>{c.owner_name?'Handover reason':'Instructions (optional)'}<input name="note" maxLength={600} required={!!c.owner_name}/></label>
   <button disabled={busy||!data.people.length}>{c.owner_name?'Reassign work':'Assign work'}</button>
 </form>)}</>}</div><DeskHelp/></div>
}

export function DeskHelp(){
 const [open,toggle]=useState(false)
 const [answer,set]=useState('')
 const [busy,wait]=useState(false)
 return <aside className="deskHelp">
 {open&&<form className="officeCard" onSubmit={async e=>{
   e.preventDefault();wait(true)
   try{
     const {answer,ai}=await post<{answer:string,ai?:boolean}>('staff/help',{message:new FormData(e.currentTarget).get('message')})
     set((ai?'AI suggestion · ':ai===false?'Desk guide · ':'')+answer)
   }catch{set('Please wait a minute and try again.')}
   finally{wait(false)}
 }}>
   <h2>Staff assistant</h2><p>General workflow questions only. Your question may go to an AI service. Leave out names, addresses, case details and passwords.</p>
   <p role="status">{busy?'Checking…':answer}</p>
   <label>Ask a question<input required minLength={2} maxLength={400} name="message" placeholder="How do I assign work?"/></label>
   <button disabled={busy}>Ask</button>
 </form>}
 <button aria-expanded={open} onClick={()=>toggle(!open)}>{open?<X size={17}/>:<MessageCircle size={17}/>} {open?'Close':'Help'}</button>
 </aside>
}
