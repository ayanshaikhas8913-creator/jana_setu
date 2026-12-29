import {useState,useEffect} from 'react'
import {departments} from '../../../../packages/contracts/operations'
import {post} from '../client'
type Profile={name:string,capacity:number,resources:string,specialty:string,available:boolean,revision:number}
type Rule={department:string,hours:number,extension:number,revision:number}
type Settings={people:Profile[],rules:Rule[]}
export function Management(){
 const [settings,set]=useState<Settings>()
 const [message,notify]=useState('')
 const [dept,choose]=useState<string>(departments[0])
 async function save(input:object){
   try{set(await post<Settings>('staff/settings',input));notify('Saved. Existing case deadlines are preserved.')}
   catch{notify('Update failed. Reload to check for changes.')}
 }
 useEffect(()=>{post<Settings>('staff/settings',{action:'list'}).then(set).catch(()=>notify('Unable to load settings.'))},[])
 const rule=settings?.rules.find(r=>r.department===dept)
 return <details><summary>Manage officers and service deadlines</summary>
   <p role="status">{message}</p>
   {settings?.people.map(p=><form key={p.name+p.revision} onSubmit={e=>{
     e.preventDefault()
     const data=new FormData(e.currentTarget)
     save({action:'officer',name:p.name,revision:p.revision,resources:data.get('resources'),available:data.has('available'),capacity:Number(data.get('capacity')),specialty:data.get('specialty')})
   }}><h3>{p.name}</h3>
     <label><input style={{width:'auto',display:'inline'}} name="available" type="checkbox" defaultChecked={p.available}/> Available for new assignments</label>
     <label>Capacity<input type="number" required name="capacity" min={1} max={200} defaultValue={p.capacity}/></label>
     {p.name.startsWith('Officer #')?<><p>{p.specialty}</p><input type="hidden" name="specialty" value={p.specialty}/></>:<label>Specialty<select name="specialty" defaultValue={p.specialty}>{departments.map(d=><option key={d}>{d}</option>)}</select></label>}
     <label>Equipment and resources<input name="resources" maxLength={200} defaultValue={p.resources}/></label>
     <button>Update {p.name}</button>
   </form>)}
   <h3>New case deadlines</h3>
   <label>Department<select value={dept} onChange={e=>choose(e.target.value)}>{departments.map(d=><option key={d}>{d}</option>)}</select></label>
   <form key={dept+rule?.revision} onSubmit={e=>{
     e.preventDefault()
     const data=new FormData(e.currentTarget)
     save({action:'deadline',department:dept,revision:rule?.revision??0,hours:Number(data.get('hours')),extension:Number(data.get('extension'))})
   }}>
     <label>Hours from registration<input required name="hours" type="number" min="1" max="336" defaultValue={rule?.hours??48}/></label>
     <label>Hours per approved extension<input required name="extension" type="number" min="1" max="168" defaultValue={rule?.extension??24}/></label>
     <button disabled={!settings}>Save deadline policy</button>
   </form>
 </details>
}
