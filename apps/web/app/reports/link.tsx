import {useState} from 'react'
import {post} from '../client'

export function ReportLink({session}:{session?:string}){
 const [code,setCode]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 async function submit(cancel=false){
   setBusy(true)
   setMessage('')
   try{
     if(session){
       const result=await post<{code?:string}>('citizen/link',{action:cancel?'cancel':'issue',session})
       setCode(result.code||'')
       if(cancel)setMessage('Unused code cancelled.')
       return
     }
     localStorage.setItem('linkCheck','1')
     localStorage.removeItem('linkCheck')
     const result=await post<{session:string,token:string}>('citizen/link',{action:'redeem',code:code.replace(/[\s-]/g,'').toLowerCase()})
     const key='reporters:'+result.token
     const saved=JSON.parse(localStorage.getItem(key)||'[]')
     localStorage.setItem(key,JSON.stringify([...new Set([...saved,result.session])]))
     sessionStorage.setItem('activeReporter',result.session)
     location.assign('/track#'+result.token)
   }catch{
     setMessage(session?'Unable to update the code. Check your connection and report status.':'Could not link. Check browser storage and the code, or generate a new one.')
   }finally{setBusy(false)}
 }
 return <details>
   <summary>{session?'Link another device':'Enter a code from another device'}</summary>
   <p>Only use a trusted device. Both devices keep access to this report, including feedback, export and withdrawal. Cancelling only stops an unused code.</p>
   {session?<div>
     {code&&<p role="status"><strong>{code.match(/.{4}/g)?.join(' ')}</strong><br/>Enter once in My reports on your other device within 10 minutes. Keep this code private.</p>}
     <button disabled={busy} onClick={()=>submit()}>{code?'Replace code':'Generate code'}</button>
     {code&&<button disabled={busy} onClick={()=>submit(true)}>Cancel unused code</button>}
   </div>:<form onSubmit={e=>{e.preventDefault();void submit()}}>
     <label>Private report code <input required autoComplete="off" spellCheck={false} maxLength={32} value={code} onChange={e=>setCode(e.target.value)}/></label>
     <button disabled={busy||!/^[a-f0-9]{20}$/i.test(code.replace(/[\s-]/g,''))}>Link report</button>
   </form>}
   <p role="status">{message}</p>
 </details>
}
