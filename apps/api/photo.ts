import sharp from 'sharp'
import {scan} from './scan'
import {z} from 'zod'
import {InvalidInput} from '../../packages/modules/intake'

export const image=z.string().max(78000).regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/)
export async function cleanPhoto(raw?:string){
 if(!raw)return
 const bytes=Buffer.from(raw.split(',')[1],'base64')
 await scan(bytes)
 try{
   const photo=sharp(bytes,{limitInputPixels:160000,failOn:'warning'})
   const {format,width,height}=await photo.metadata()
   if(format!=='jpeg'||width<40||height<40)throw new InvalidInput()
   const stats=await photo.stats()
   if(stats.channels.every(c=>c.stdev<3))throw new InvalidInput()
   return 'data:image/jpeg;base64,'+(await photo.jpeg({quality:70}).toBuffer()).toString('base64')
 }catch{throw new InvalidInput()}
}
