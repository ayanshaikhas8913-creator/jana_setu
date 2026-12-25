import {BufferSource,Input,MP3,MP4,OGG,WAVE,WEBM} from 'mediabunny'
import {z} from 'zod'
import {scan} from './scan'
import {InvalidInput} from '../../packages/modules/intake'

export const clip=z.string().max(4000000).min(32).base64()
export async function validateClip(value?:string){
 if(!value)return
 const bytes=Buffer.from(value,'base64')
 await scan(bytes)
 const input=new Input({source:new BufferSource(bytes),formats:[WEBM,MP4,WAVE,OGG,MP3]})
 try{
   const format=await input.getFormat()
   const tracks=await input.getTracks()
   const seconds=await input.computeDuration()
   if(!tracks.length||tracks.length>2||!(seconds>0&&seconds<=60))throw new InvalidInput()
   for(const track of tracks){
     if(!(track.isAudioTrack()||track.isVideoTrack())||!await track.getCodec())throw new InvalidInput()
     if(track.isVideoTrack()&&(await track.getDisplayWidth()>1920||await track.getDisplayHeight()>1920))throw new InvalidInput()
   }
   const kind=tracks.some(t=>t.isVideoTrack())?'video':'audio'
   const suffix=format===WEBM?'webm':format===MP4?'mp4':format===OGG?'ogg':format===WAVE?'wav':'mpeg'
   return kind+'/'+suffix
 }catch{throw new InvalidInput()}
 finally{input.dispose()}
}
