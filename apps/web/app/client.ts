export type MediaMode='disabled'|'private'|'cloudmersive'|'demo'
export function mediaHeaders(mode?:MediaMode):Record<string,string>{
 return mode==='cloudmersive'?{'X-Media-Scan':'cloudmersive'}:{}
}
export async function post<T>(path:string,body:unknown,media?:MediaMode):Promise<T>{
 const res=await fetch('/v1/'+path,{method:'POST',headers:{...mediaHeaders(media),'X-JanaSetu':'local','Content-Type':'application/json'},body:JSON.stringify(body)})
 if(res.status===401&&path!=='auth/login')window.dispatchEvent(new Event('staff-expired'))
 if(res.status===429)throw Error('Too many attempts. Retry in a minute.')
 if(media&&res.status===503)throw Error('Upload service unavailable. Retry later or remove the attachment.')
 if(media&&res.status===400)throw Error('Check the attachment format, size and duration.')
 if(!res.ok)throw new Error(res.status===409?'This case changed. Refresh before continuing.':'Request declined. Check your role and case status.')
 return res.json()
}
export const date=(value:string)=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})
