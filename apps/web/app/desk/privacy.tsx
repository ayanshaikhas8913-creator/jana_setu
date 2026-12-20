import {useState} from 'react'
import {post,date} from '../client'
export function Privacy(){
 const [requests,set]=useState<{code:string,id:string,state:string,created:string}[]>()
 const [error,setError]=useState('')
 async function review(input:object){
   try{set(await post('staff/privacy',input));setError('')}
   catch{setError('Request failed. Refresh and retry.')}
 }
 return <details><summary>Privacy requests</summary>
  <p>Redaction removes the original message, attachments, coordinates, and feedback content from active records. Case history and backups are retained.</p>
  <button onClick={()=>review({action:'list'})}>Load requests</button>
  {error&&<p role="alert">{error}</p>}
  {requests?.length===0&&<p>No open requests.</p>}
  {requests?.map(r=><form key={r.id} onSubmit={e=>{
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    review({action:data.get('choice'),reason:data.get('reason'),id:r.id})
  }}><h3>{r.code} · {r.state}</h3><p>{date(r.created)}</p>
    <label>Decision<select name="choice"><option value="hold">Hold for review</option><option value="redact">Permanently redact content</option></select></label>
    <label>Reason<input name="reason" required minLength={5} maxLength={300}/></label>
    <button>Apply decision</button>
  </form>)}
 </details>
}
