export async function post<T>(path:string,body:unknown):Promise<T>{
 const res=await fetch('/v1/'+path,{method:'POST',headers:{'X-JanaSetu':'local','Content-Type':'application/json'},body:JSON.stringify(body)})
 if(res.status===401&&path!=='auth/login')window.dispatchEvent(new Event('staff-expired'))
 if(!res.ok)throw new Error(res.status===409?'This case changed. Refresh before continuing.':'Request declined. Check your role and case status.')
 return res.json()
}
export const date=(value:string)=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})
