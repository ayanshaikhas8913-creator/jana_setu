import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {z} from 'zod'
import {validateClip} from './media'
import {mediaMode,scan} from './scan'
import {cleanPhoto} from './photo'
import {InvalidInput} from '../../packages/modules/intake'

export const attachment=z.object({id:z.string().regex(/^\d{1,40}$/),caption:z.string().optional(),sha256:z.string().optional()})
export type PendingMedia={photo?:string,clip?:string,transcript?:string}
const metadata=z.object({url:z.url(),sha256:z.string(),file_size:z.coerce.number().int().positive(),id:z.string()})

async function readFile(response:Response,size:number){
 const reader=response.body?.getReader()
 if(!reader)throw new InvalidInput()
 const data=Buffer.alloc(size)
 let offset=0
 try{
   for(;;){
     const chunk=await reader.read()
     if(chunk.done)break
     if(offset+chunk.value.length>size)throw new InvalidInput()
     data.set(chunk.value,offset)
     offset+=chunk.value.length
   }
 }finally{await reader.cancel()}
 if(offset!==size)throw new InvalidInput()
 return data
}

export async function download(config:{WA_VERSION:string,WA_NUMBER_ID:string,WA_TOKEN:string},media:z.infer<typeof attachment>,kind:'image'|'audio'|'video',request:typeof fetch){
 // WhatsApp has no consent step for an external malware processor.
 if(mediaMode()==='cloudmersive')throw new InvalidInput()
 const get=async(url:string)=>{
   const res=await request(url,{headers:{Authorization:'Bearer '+config.WA_TOKEN},redirect:'error',signal:AbortSignal.timeout(15000)})
   if([400,404,410].includes(res.status))throw new InvalidInput()
   if(!res.ok)throw new Error('WhatsApp download failed')
   return res
 }
 const info=await get('https://graph.facebook.com/'+config.WA_VERSION+'/'+media.id+'?phone_number_id='+config.WA_NUMBER_ID)
 const meta=metadata.safeParse(await info.json())
 if(!meta.success)throw new InvalidInput()
 const {url,sha256,file_size,id}=meta.data
 if(id!==media.id||file_size>(kind==='image'?5000000:3000000))throw new InvalidInput()
 const target=new URL(url)
 if(target.origin!=='https://lookaside.fbsbx.com'||target.username||target.password)throw new InvalidInput()
 const bytes=await readFile(await get(url),file_size)
 const hash=createHash('sha256').update(bytes).digest()
 for(const expected of [sha256,media.sha256]){
   if(expected!==undefined&&expected!==hash.toString('hex')&&expected!==hash.toString('base64'))throw new InvalidInput()
 }
 if(kind==='image'){
   await scan(bytes)
   try{
     const source=sharp(bytes,{limitInputPixels:20000000,failOn:'warning'})
     const {format}=await source.metadata()
     if(format!=='jpeg'&&format!=='png')throw new InvalidInput()
     const jpeg=await source.rotate().resize(400,400,{fit:'inside',withoutEnlargement:true}).jpeg({quality:65}).toBuffer()
     const photo='data:image/jpeg;base64,'+jpeg.toString('base64')
     if(photo.length>78000)throw new InvalidInput()
     await cleanPhoto(photo)
     return {photo}
   }catch{throw new InvalidInput()}
 }
 const clip=bytes.toString('base64')
 if(!(await validateClip(clip))?.startsWith(kind+'/'))throw new InvalidInput()
 return {clip}
}
