import {createHash} from 'node:crypto'
export async function limits(url?:string){
 const redis=url?(await import('redis')).createClient({url,disableOfflineQueue:true,socket:{connectTimeout:3000,reconnectStrategy:false}}):null
 redis?.on('error',()=>console.error('Rate limiter unavailable'))
 await redis?.connect()
 const local=new Map<string,number>()
 let window=-1
 return async(key:string,max:number)=>{
   const minute=Math.floor(Date.now()/60000)
   const id='limit:'+process.env.CITY_ID+':'+minute+':'+createHash('sha256').update(key).digest('hex')
   if(redis){
     const n=await redis.eval("local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],120) end; return n",{keys:[id]})
     return Number(n)<=max
   }
   if(window!==minute){local.clear();window=minute}
   const count=(local.get(id)??0)+1
   local.set(id,count)
   return count<=max
 }
}
