import {createHash,randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {ServiceUnavailableException} from '@nestjs/common'
import type {Database,Query} from './database'
import {enqueue,type Job} from './jobs'

type Asset={mime:string,pending:string|null,withdrawn:boolean}
const prefix='asset:'
export const checksum=(value:string)=>createHash('sha256').update(value).digest('hex')

async function connect(){
 const {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,MEDIA_EMAIL,MEDIA_PASSWORD}=process.env
 if(!SUPABASE_URL||!SUPABASE_PUBLISHABLE_KEY||!MEDIA_EMAIL||!MEDIA_PASSWORD)throw new ServiceUnavailableException()
 const client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
 const {error}=await client.auth.signInWithPassword({email:MEDIA_EMAIL,password:MEDIA_PASSWORD})
 if(error)throw new ServiceUnavailableException()
 return client.storage.from('complaint-media')
}
let connection:ReturnType<typeof connect>|undefined
async function bucket(){
 connection??=connect()
 try{return await connection}
 catch(error){connection=undefined;throw error}
}

export async function stage(tx:Query,value:string,mime='image/jpeg'){
 if(!process.env.MEDIA_EMAIL&&!process.env.MEDIA_PASSWORD)return value
 const id=randomUUID()
 await tx.query('INSERT INTO media_assets(id,mime,pending) VALUES($1,$2,$3)',[id,mime,value])
 await enqueue(tx,'media','upload:'+id,{id})
 return prefix+id+':'+checksum(value)
}

export async function withdrawMedia(tx:Query,report:string){
 const refs=await tx.query<{ref:string|null}>(`SELECT photo AS ref FROM reports WHERE id=$1
   UNION SELECT photo FROM votes WHERE report_id=$1 UNION SELECT photo FROM repair_disputes WHERE report_id=$1
   UNION SELECT content FROM clips WHERE report_id=$1`,[report])
 for(const {ref} of refs.rows){
   if(!ref?.startsWith(prefix))continue
   const id=ref.split(':')[1]
   await tx.query('UPDATE media_assets SET withdrawn=true,pending=null WHERE id=$1',[id])
   await enqueue(tx,'media','remove:'+id,{id})
 }
}

export async function syncAsset(db:Database,job:Job){
 const id=String(job.payload.id)
 await db.transaction(async tx=>{
   const asset=(await tx.query<Asset>('SELECT * FROM media_assets WHERE id=$1 FOR UPDATE',[id])).rows[0]
   if(!asset||(!asset.withdrawn&&!asset.pending))return
   if(asset.withdrawn&&job.dedup.startsWith('upload:'))return
   const storage=await bucket()
   const path=process.env.CITY_ID+'/'+id
   if(asset.withdrawn){
     const {error}=await storage.remove([path])
     if(error)throw error
   }else if(asset.pending){
     const bytes=Buffer.from(asset.pending.replace(/^data:image\/jpeg;base64,/,''),'base64')
     const {error}=await storage.upload(path,bytes,{contentType:asset.mime,upsert:true})
     if(error)throw error
     await tx.query('UPDATE media_assets SET pending=null WHERE id=$1',[id])
   }
 })
}

export async function readAsset(tx:Query,value:string){
 if(!value.startsWith(prefix))return value
 const [,id,digest]=value.split(':')
 const asset=(await tx.query<Asset>('SELECT * FROM media_assets WHERE id=$1 AND NOT withdrawn',[id])).rows[0]
 if(!asset)throw new ServiceUnavailableException()
 if(asset.pending)return asset.pending
 const {data,error}=await (await bucket()).download(process.env.CITY_ID+'/'+id)
 if(error)throw new ServiceUnavailableException()
 const encoded=Buffer.from(await data.arrayBuffer()).toString('base64')
 const result=asset.mime==='image/jpeg'?'data:image/jpeg;base64,'+encoded:encoded
 if(checksum(result)!==digest)throw new ServiceUnavailableException()
 return result
}
