'use client'
import {useEffect,useState} from 'react'
import {roles,officers,factors,type DeskRole,type PreviewCase,type Role,type Action,type Summary,type Detail} from '../../../../packages/contracts/work'
import {post,date} from '../client'
import './desk.css'
import {Access,Directory,DeskHelp} from './team'

import {Dashboard,CaseTable,Export} from './dashboard'
import {LayoutDashboard,Inbox,ChartColumn,FileSpreadsheet,RefreshCw,LogOut,UserRound} from 'lucide-react'
import {indoreWards} from '../../../../packages/contracts/intake'
import {Wards} from '../wards'
import {StaffAlerts} from '../alerts'
import {Camera} from './camera'
import {Operations,describe} from './operations'
import {departments} from '../../../../packages/contracts/operations'
import {recommendation} from '../../../../packages/modules/advice'
import {MapPin} from '../pin'
import {ClipInput,Player,MediaNotice,useMediaMode} from '../clip'
import {preview} from '../photo'
import {CloudLogin,type CloudConfig} from './cloud-login'
function PreviewDesk({logout,error}:{logout:()=>void,error:string}){
 const [rows,setRows]=useState<PreviewCase[]>()
 const [failed,setFailed]=useState(false)
 const [ward,choose]=useState('')
 const [filter,select]=useState('All')
 const [id,open]=useState('')
 useEffect(()=>{post<PreviewCase[]>('staff/samples',{}).then(setRows).catch(()=>setFailed(true))},[])
 const scoped=rows?.filter(c=>!ward||c.ward===ward)??[]
 const visible=scoped.filter(c=>filter==='All'||(filter==='Open'?c.state!=='Resolved':filter==='Escalated'?c.escalated&&c.state!=='Resolved':c.state===filter))
 const detail=scoped.find(c=>c.code===id)
 function scroll(){requestAnimationFrame(()=>document.getElementById('samples')?.scrollIntoView({block:'start'}))}
 function inspect(code:string){open(code);select('All');scroll()}
 return <div className="desk"><div className="office previewOffice"><div>
   <div className="heading"><div><small>INDORE · INSTITUTE VIEWER</small><h1>Staff preview</h1><p>Read-only access to sample complaints.</p></div>
   <button onClick={logout}><LogOut size={17}/> Sign out</button></div>
   {error&&<p role="alert">{error}</p>}
   {failed?<p role="alert">Couldn’t load sample cases. Please refresh.</p>:!rows?<p>Loading cases…</p>:<>
    <Dashboard rows={scoped} all={rows} ward={ward} choose={w=>{choose(w);open('')}} open={inspect} filter={name=>{select(name);open('');scroll()}}/>
    <section className="officeCard" id="samples"><h2>{filter} sample cases</h2>
      {detail&&<p role="status"><strong>{detail.code} · {detail.ward}</strong> {detail.description}</p>}
      <CaseTable rows={visible} open={inspect}/>
    </section>
   </>}
 </div></div></div>
}
export default function Desk(){
 const [cloud,setCloud]=useState<CloudConfig>()
 const [sso,setSSO]=useState(false)
 const [actor,setActor]=useState<DeskRole|null>()
 const [role,setRole]=useState<Role>('Dispatcher')
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 useEffect(()=>{
   const expire=()=>{setActor(null);setError('Session expired. Sign in again.')}
   window.addEventListener('staff-expired',expire)
   post<{role:DeskRole|null,sso:boolean,supabase?:CloudConfig}>('auth/me',{}).then(r=>{setCloud(r.supabase);setSSO(r.sso);setActor(r.role)}).catch(()=>{setActor(null);setError('Unable to connect. Please reload the page.')})
   return ()=>window.removeEventListener('staff-expired',expire)
 },[])
 async function logout(){
   try{await post('auth/logout',{});setActor(null);setError('')}
   catch{setError('Sign out failed. Please check your connection and try again.')}
 }
 if(actor===undefined)return <p className="skeleton">Checking staff access…</p>
 if(!actor&&cloud)return <><section><small>INDORE · MUNICIPAL OPERATIONS</small><h1>Staff desk<span>.</span></h1><p>Sign in to manage assignments, check deadlines and review repair evidence.</p><img className="skyline" src="/indore.webp" alt=""/></section><CloudLogin config={cloud} onLogin={setActor}/></>
 if(!actor&&sso)return <section><h1>Staff access</h1><a className="button" href="/v1/auth/start">Sign in with government account</a></section>
 if(actor==='Viewer')return <Access logout={logout}><PreviewDesk logout={logout} error={error}/></Access>
 if(actor)return <div className="desk">{error&&<p role="alert">{error}</p>}<Queue role={actor} logout={logout}/><DeskHelp/></div>
 return <><section><small>MUNICIPAL OPERATIONS</small><h1>Staff sign in<span>.</span></h1>
   <p>Choose your local account. Dispatchers assign work, officers submit evidence and supervisors review repairs.</p>
   <p>For this preview, find the generated passcodes in <code>.local/staff.json</code> on the host computer.</p></section>
   <article><div className="bar">Staff access</div><form className="body desk" onSubmit={async event=>{
     event.preventDefault()
     const passcode=new FormData(event.currentTarget).get('passcode')
     setBusy(true);setError('')
     try{const user=await post<{role:Role}>('auth/login',{role,passcode});setActor(user.role)}
     catch{setError('Sign in failed. Check the account and passcode. After five failed attempts wait one minute.')}
     finally{setBusy(false)}
   }}>
    <label>Account<select value={role} onChange={e=>setRole(e.target.value as Role)}>{roles.map(r=><option key={r}>{r}</option>)}</select></label>
    <label>Local passcode<input type="password" name="passcode" required autoComplete="current-password"/></label>
    {error&&<p role="alert">{error}</p>}
    <button disabled={busy}>Sign in</button>
   </form></article></>
}
function Queue({role,logout}:{role:Role,logout:()=>void}){
 const [view,setView]=useState('Dashboard')
 const [ward,choose]=useState('')
 const [period,periodChange]=useState('')
 const [rows,setRows]=useState<Summary[]>([])
 const [selected,select]=useState('')
 const [detail,setDetail]=useState<Detail>()
 const [search,setSearch]=useState('')
 const [dept,setDept]=useState('')
 const [filter,setFilter]=useState('Open')
 const [error,setError]=useState('')
 const [refresh,reload]=useState(0)
 const [loaded,setLoaded]=useState(false)
 useEffect(()=>{
   let active=true
   setLoaded(false)
   setError('')
   setDetail(undefined)
   post<Summary[]>('demo/queue',{role}).then(list=>{
     if(active){setRows(list);setLoaded(true)}
   }).catch(()=>{if(active)setError('Cannot load the queue. Please refresh.')})
   return ()=>{active=false}
 },[role,refresh])
 const scoped=rows.filter(r=>!ward||r.ward===ward)
 const visible=scoped.filter(c=>(!dept||dept===c.department)&&
   (filter==='All'||(filter==='Open'?c.state!=='Resolved':filter==='Escalated'?c.escalated&&c.state!=='Resolved':filter==='Review'?c.state==='Evidence review'||c.extension_reason:c.state===filter))&&
   [c.code,c.location,c.category,c.description].join(' ').toLowerCase().includes(search.toLowerCase()))
 const id=visible.find(c=>c.code===selected)?.code||visible[0]?.code
 useEffect(()=>{
   if(!loaded||!id||view!=='Case queue')return
   let active=true
   setDetail(undefined)
   post<Detail>('demo/queue',{role,code:id}).then(c=>{if(active)setDetail(c)}).catch(()=>{if(active)setError('Refresh to reload case details.')})
   return ()=>{active=false}
 },[role,id,loaded,refresh,view])
 const open=scoped.filter(c=>c.state!=='Resolved')
 const reportRows=scoped.filter(c=>(!dept||c.department===dept)&&(!period||Date.parse(c.registered_at)>=Date.now()-Number(period)*86400000))
 function showQueue(scope:string,code=''){
   setDept('');setSearch('');setFilter(scope);select(code);setView('Case queue')
 }
 const sections=[['Dashboard',LayoutDashboard],['Case queue',Inbox],['Reports',FileSpreadsheet],['Insights & policies',ChartColumn]] as const
 const departmentPicker=<select aria-label="Department" value={dept} onChange={e=>setDept(e.target.value)}><option value="">All departments</option>{Array.from(new Set(rows.map(c=>c.department))).map(d=><option key={d}>{d}</option>)}</select>
 return <div className="office">
   <aside className="rail">
     <div className="staffID"><UserRound size={22}/><div><strong>{role}</strong><span>Indore pilot</span></div></div>
     {sections.map(([name,Icon])=>name==='Insights & policies'&&role!=='Dispatcher'&&role!=='Supervisor'?null:<button key={name} aria-pressed={view===name} onClick={()=>{setView(name);setDept('')}}><Icon size={18}/>{name}</button>)}
     {role==='Supervisor'&&<button aria-pressed={view==='Staff access'} onClick={()=>setView('Staff access')}><UserRound size={18}/>Staff access</button>}
     <button onClick={logout}><LogOut size={17}/>Sign out</button>
   </aside>
   <div className="officeMain">
   <div className="heading"><div><small>INDORE · STAFF DESK</small><h1>{view}</h1></div>
   {view!=='Staff access'&&view!=='Insights & policies'&&<select value={ward} onChange={e=>choose(e.target.value)} aria-label="Ward"><option value="">All wards</option>{indoreWards.map(w=><option key={w}>{w}</option>)}</select>}
   <button onClick={()=>reload(refresh+1)}><RefreshCw size={16}/>Refresh</button></div>
   <StaffAlerts role={role} review={()=>{setView('Staff access');reload(n=>n+1)}} open={code=>{choose('');showQueue('All',code);reload(n=>n+1)}}/>
   {error&&<p role="alert">{error}</p>}
   {view==='Staff access'&&role==='Supervisor'?<Directory refresh={refresh}/>:!loaded?!error&&<p className="skeleton">Loading cases…</p>:view==='Dashboard'?<Dashboard rows={scoped} all={rows} ward={ward} choose={choose} filter={showQueue} open={code=>showQueue('All',code)}/>:view==='Reports'?<>
   <div className="reportControls">{departmentPicker}<select aria-label="Period" value={period} onChange={e=>periodChange(e.target.value)}><option value="">All dates</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select><Export rows={reportRows}/></div>
   <section className="officeCard"><h2>Case summary · {reportRows.length}</h2><p>Includes cases visible to your role. Photos, reporter details and descriptions are excluded.</p><CaseTable rows={reportRows} open={code=>showQueue('All',code)}/></section>
   </>:view==='Insights & policies'?<Operations role={role} rows={rows} refresh={()=>reload(x=>x+1)}/>:<>
   <div className="metrics">{[['Open',open.length],['Review',open.filter(c=>c.state==='Evidence review'||c.extension_reason).length],['Escalated',open.filter(c=>c.escalated).length],['Resolved',scoped.length-open.length]].map(([label,n])=>
     <button key={label} aria-pressed={filter===label} onClick={()=>setFilter(String(label))}>{label}<strong>{n}</strong></button>)}</div>
   <div className="workspace"><aside>
     <input type="search" placeholder="Find a case or location" aria-label="Search" value={search} onChange={e=>setSearch(e.target.value)}/>
     {departmentPicker}
     <div className="line"><small>{filter} · {visible.length}</small><button onClick={()=>{setFilter('All');setDept('');setSearch('');choose('')}}>Show all</button></div>

     {loaded&&!visible.length&&<p>No matching cases. <a href="/report">Create a report →</a></p>}
     {visible.map(c=><button key={c.code} className="case" aria-pressed={c.code===id} onClick={()=>select(c.code)}>
       <small>{c.code} · {c.score} pts</small><strong>{c.category} · {c.location}</strong>{c.state}{c.escalated&&c.state!=='Resolved'?' · Escalated':''}</button>)}
   </aside>
   {loaded&&detail&&detail.code===id?<Panel key={id+role+detail.version} c={detail} role={role} rows={rows} refresh={()=>reload(x=>x+1)}/>:<div className="panel">Select a case to see its history and next steps.</div>}</div></>}
 </div></div>
}

function PhotoComparison({code,round}:{code:string,round:number}){
 const [message,setMessage]=useState('')
 const [busy,setBusy]=useState(false)
 async function compare(){
   setBusy(true)
   try{
     const {result}=await post<{result:'improved'|'persists'|'unrelated'|'unclear'}>('staff/vision',{code,round,consent:true})
     setMessage({improved:'The issue may look reduced.',persists:'The issue may still be visible.',unrelated:'The photos may show different locations.',unclear:'The comparison was inconclusive.'}[result])
   }catch{setMessage('Comparison unavailable.')}
   finally{setBusy(false)}
 }
 return <details><summary>Compare repair photos</summary>
   <p>An external service compares the original and repair photos. Use only authorized sample photos. Review the evidence yourself before deciding.</p>
   <button disabled={busy} onClick={compare}>{busy?'Comparing…':'Compare with AI'}</button>
   {message&&<p role="status">{message} Manual verification required.</p>}
 </details>
}

function Deadline({due}:{due:string}){
 const [now,setNow]=useState(Date.now)
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),60000);return ()=>clearInterval(id)},[])
 const diff=Date.parse(due)-now
 const mins=Math.ceil(Math.abs(diff)/60000)
 return <span className={diff<0?'late':'status'}> · {Math.floor(mins/60)}h {mins%60}m {diff<0?'overdue':'left'}</span>
}
function Panel({c,role,rows,refresh}:{c:Detail,role:Role,rows:Summary[],refresh:()=>void}){
 const media=useMediaMode()
 const [vision,setVision]=useState(false)
 useEffect(()=>{post<{vision:boolean}>('capabilities',{}).then(r=>setVision(r.vision)).catch(()=>{})},[])
 const [note,setNote]=useState('')
 const [residentSummary,setResidentSummary]=useState('')
 const [severity,setSeverity]=useState(c.severity)
 const [clip,setClip]=useState<string>()
 const [captureId,setCaptureId]=useState<string>()
 const [photo,setPhoto]=useState<string>()
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const choices=c.choices
 const [officer,setOfficer]=useState(choices[0]?.name)
 const dispatch=role==='Dispatcher',supervisor=role==='Supervisor',mine=c.owner_name===role
 const [department,setDepartment]=useState(c.department)
 async function act(action:Action){
   setBusy(true);setError('')
   try{
     await post('demo/actions',{role,code:c.code,version:c.version,action,note,residentSummary:action==='accept'?residentSummary:undefined,officer,severity,department:action==='route'?department:undefined,captureId:action==='proof'?captureId:undefined,clip:action==='proof'?clip:undefined,photo:action==='proof'?photo:undefined},action==='proof'&&(clip||photo)?media:undefined)
     refresh()
   }catch(e){setError((e as Error).message)}
   finally{setBusy(false)}
 }
 const button=(action:Action,label:string,min=1)=><button disabled={busy||note.trim().length<min} onClick={()=>act(action)}>{label}</button>
 return <div className="panel">
   <div className="line"><small>{c.code} · {c.ward}</small><button onClick={()=>window.print()}>Print / PDF</button></div>
   <h2>{c.category} · {c.location}</h2>
   <strong>{c.state} {c.escalated&&c.state!=='Resolved'?' · Escalated':''}</strong>
   <p>{c.department} · {c.owner_name||'Unassigned'}</p>
   <p>Registered {date(c.registered_at)}<br/>Due {date(c.due_at)}{c.state!=='Resolved'&&<Deadline due={c.due_at}/>}</p>
   {c.previous_code&&<p>Repeat of {c.previous_code}. Previous officer {c.excluded} excluded.</p>}
   <h3>Priority · {c.score} / 100</h3>
   {c.urgencyHint&&<p><strong>Keyword alert</strong> · {c.urgencyHint}. Confirm before changing priority.</p>}
   {c.photoHint&&<p>First photo · CLIP suggestion · {c.photoHint}. Verify manually.</p>}
   {c.similarCase&&<p>Possible duplicate · {c.similarCase} has the same photo nearby. Review both reports.</p>}
   <p>{describe(c.snapshot.parts)}</p>
   <p>Indore · {c.ward} · Revision {c.snapshot.revision}</p>
   <details><summary>Priority history & weights</summary>{c.history.map((s,i)=><p key={i}><strong>{s.score}/100 · {date(s.at)} · Revision {s.revision}</strong>Weights · {describe(s.weights)}<br/>Points · {describe(s.parts)}</p>)}</details>
   {c.feedback.map(f=><blockquote key={f.round}><strong>Citizen dispute · Attempt {f.round}</strong>{f.comment}{f.photo&&<img src={f.photo} alt="Dispute evidence"/>}</blockquote>)}
   <h3>Suggested first step</h3><p>{recommendation(c.category)}</p>
   <h3>Linked reports · {c.reporters}</h3>
   {c.reports.map((r,i)=><blockquote key={i}>{r.description}<p>{r.match_reason}</p>
     {r.latitude!==null&&r.longitude!==null&&<p>Reported location · <strong>{r.latitude.toFixed(6)}, {r.longitude.toFixed(6)}</strong></p>}{r.latitude!=null&&r.longitude!=null&&<details><summary>Show location in pilot area</summary><Wards point={[r.longitude,r.latitude]} selected={c.ward}/></details>}{r.pin_x!==null&&r.pin_y!==null&&<MapPin pin={{x:r.pin_x,y:r.pin_y}}/>}{r.clip&&<Player id={r.clip} code={c.code}/>}{r.photo&&<div><img src={r.photo} alt="Original sample issue"/></div>}</blockquote>)}
   {c.proof.map(p=><div key={p.round}><h3>Evidence · Attempt {p.round}</h3><p>{p.source}{p.distance_m!==null&&' · '+p.distance_m+' m'}</p><p>{p.notes}</p><small>{p.verdict||'Assessment pending'}</small><p>{p.reason}</p>{p.clip&&<Player id={p.clip} code={c.code}/>}{p.photo&&<div className="comparison">{c.reports[0]?.photo&&<figure><figcaption>Original issue</figcaption><img src={c.reports[0].photo} alt="Before work"/></figure>}<figure><figcaption>Submitted repair</figcaption><img src={p.photo} alt="Submitted sample repair"/></figure></div>}{vision&&p.photo&&c.reports[0]?.photo&&<PhotoComparison code={c.code} round={p.round}/>}</div>)}
   {c.extension_reason&&<p>Pending {c.extension_hours}-hour extension · {c.extension_reason}</p>}
   {c.review&&<p>{c.review.eligible?
     `Repair confirmations · ${c.review.confirmed} of ${c.review.eligible} active reporters. Waiting for the remaining responses.`:
     'No active reporters remain. Escalated for supervisor review. This case will stay open.'}</p>}
   {c.state!=='Resolved'&&<div className="actions">
     <h3>Next steps · {role}</h3>
     {(dispatch||supervisor||mine&&c.state==='In progress')&&<textarea maxLength={600} value={note} onChange={e=>setNote(e.target.value)} placeholder="Review reason or repair notes" aria-label="Action reason"/>}
     {dispatch&&<>
       {c.state==='Registered'&&<><label>Responsible department<select value={department} onChange={e=>setDepartment(e.target.value)}>{departments.map(d=><option key={d}>{d}</option>)}</select></label>
       {department!==c.department&&button('route','Change department with reason')}</>}
       {c.headDispatch?<p>The department head assigns officers. Check Staff access with a supervisor if the post is vacant.</p>:['Registered','Assigned','Reopened','In progress'].includes(c.state)&&!c.extension_reason&&<>
         <label>Available officers · specialty and workload<select value={officer} onChange={e=>setOfficer(e.target.value as typeof officer)}>{choices.map(o=><option value={o.name} key={o.name}>{o.name} · {o.count}/{o.capacity} · {o.specialty} {o.resources}</option>)}</select></label>
         {choices.length?c.owner_name?<><small>Enter a handover reason. The new officer must start work. The deadline stays the same.</small>{button('assign','Reassign work')}</>:button('assign','Assign work',0):<p>No other eligible officers available.</p>}</>}
       <label>Severity<select value={severity} onChange={e=>setSeverity(Number(e.target.value))}>{[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>{button('severity','Save severity with reason')}
     </>}
     {mine&&['Assigned','Reopened'].includes(c.state)&&button('start','Start work',0)}
     {mine&&c.state==='In progress'&&<>
       {media!=='disabled'&&<><MediaNotice mode={media}/><Camera item={c} disabled={busy} onPhoto={(data,id)=>{setPhoto(data);setCaptureId(id);setError('')}}/>
       <label>Gallery photo (optional)<input type="file" accept="image/jpeg,image/png" disabled={busy} onChange={async e=>{
         const file=e.target.files?.[0];setPhoto(undefined);setCaptureId(undefined);setError('')
         if(!file)return
         setBusy(true)
         try{setPhoto(await preview(file))}catch(err){setError((err as Error).message)}finally{setBusy(false)}
       }}/></label>
       <ClipInput onBusy={setBusy} onChange={setClip} disabled={busy}/></>}
       {photo&&<><img src={photo} alt="Repair preview"/><button className="sample" disabled={busy} onClick={()=>{setPhoto(undefined);setCaptureId(undefined)}}>Remove photo</button></>}
       {c.extension_reason&&<small>Submitting evidence cancels the pending extension request.</small>}
       {button('proof','Submit evidence · 10+ characters',10)}
       {!c.extension_reason&&button('extend','Request '+c.extension_hours+' more hours')}
     </>}
     {supervisor&&c.state==='Evidence review'&&<><label>Repair summary for residents
       <textarea value={residentSummary} onChange={e=>setResidentSummary(e.target.value)} maxLength={400} placeholder="Describe the repair without names, phone numbers or internal notes."/>
       </label><small>Enter an internal review reason above and at least 10 characters for residents.</small>
       <button disabled={busy||!note.trim()||residentSummary.trim().length<10} onClick={()=>act('accept')}>Send for citizen confirmation</button>{button('reject','Return for more work')}</>}
     {supervisor&&c.state==='In progress'&&c.extension_reason&&<>{button('approve','Approve extension')}{button('deny','Deny extension')}</>}
     {supervisor&&c.state==='Awaiting citizen'&&button('reinspect','Return for inspection with reason')}
     {(dispatch||supervisor)&&!c.escalated&&button('escalate','Escalate with reason')}
     {mine&&c.state==='Evidence review'&&<p>Waiting for supervisor review.</p>}
     {error&&<p role="alert">{error}</p>}
   </div>}
   <h3>Case history</h3>
   {c.events.map((e,i)=><p key={i}><strong>{e.kind} · {e.actor||'Citizen'}</strong>{date(e.at)} {e.note}</p>)}
 </div>
}
