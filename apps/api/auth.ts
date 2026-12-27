import {randomBytes,timingSafeEqual} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {z} from 'zod'
import {roles,type Role} from '../../packages/contracts/work'

const random=()=>randomBytes(24).toString('base64url')
export const credentials=z.object({role:z.enum(roles),passcode:z.string().length(32)}).strict()
export function localAccounts(path:string){
 if(!existsSync(path)){
   const accounts=Object.fromEntries(roles.map(role=>[role,random()]))
   writeFileSync(path,JSON.stringify(accounts,null,2),{flag:'wx',mode:0o600})
 }
 return z.record(z.enum(roles),z.string().regex(/^[\w-]{32}$/)).parse(JSON.parse(readFileSync(path,'utf8')))
}

export function sessions(accounts:Record<Role,string>,now=Date.now){
 const active=new Map<string,{role:Role,issued:number,last:number}>()
 const failures=new Map<Role,{count:number,until:number}>()
 function resolve(token:string,touch=true){
   const s=active.get(token)
   if(!s)return
   if(now()-s.last>=900000||now()-s.issued>=28800000){
     active.delete(token)
     return
   }
   if(touch)s.last=now()
   return s.role
 }
 function login(role:Role,passcode:string){
   const prev=failures.get(role)
   const attempts=prev&&prev.until>now()?prev:{count:0,until:now()+60000}
   if(attempts.count>=5)return
   const input=Buffer.from(passcode)
   if(input.length!==32||!timingSafeEqual(input,Buffer.from(accounts[role]))){
     attempts.count++
     failures.set(role,attempts)
     return
   }
   failures.delete(role)
   for(const [id,s] of active)if(s.role===role)active.delete(id)
   const token=random()
   active.set(token,{role,issued:now(),last:now()})
   return token
 }
 return {login,resolve,logout:(id:string)=>active.delete(id)}
}
