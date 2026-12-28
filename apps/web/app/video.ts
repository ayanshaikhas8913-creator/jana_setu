import {BlobSource,BufferTarget,CanvasSink,Conversion,Input,MP4,Mp4OutputFormat,Output,WEBM,WebMOutputFormat,canEncodeAudio,canEncodeVideo} from 'mediabunny'
import {decodeVoice,encodeVoice} from './voice'

const maxBytes=3_000_000
export async function prepareVideo(file:File,vision:boolean,speech:boolean,progress:(percent:number)=>void){
 if(file.size>40_000_000||file.size<32)throw Error('size')
 const input=new Input({source:new BlobSource(file),formats:[MP4,WEBM]})
 try{
   const track=await input.getPrimaryVideoTrack()
   if(!track)throw Error('format')
   const seconds=await input.computeDuration()
   if(!(seconds>0&&seconds<=60))throw Error('duration')
   const width=await track.getDisplayWidth(),height=await track.getDisplayHeight()
   const longest=Math.max(width,height)
   if(!width||!height||longest>4096)throw Error('format')
   const hasAudio=!!await input.getPrimaryAudioTrack()
   let mime=await input.getFormat()===MP4?'video/mp4':'video/webm'
   let buffer:ArrayBuffer
   if(file.size>maxBytes||longest>1920){
     const scale=Math.min(1,(seconds>35?480:720)/longest)
     const size={width:2*Math.round(width*scale/2),height:2*Math.round(height*scale/2)}
     const bitrate=Math.min(1_500_000,Math.floor(19_000_000/seconds)-48000)
     const mp4=await canEncodeVideo('avc',{...size,bitrate})&&(!hasAudio||await canEncodeAudio('aac',{numberOfChannels:1,sampleRate:48000,bitrate:48000}))
     const target=new BufferTarget()
     const output=new Output({target,format:mp4?new Mp4OutputFormat():new WebMOutputFormat()})
     const job=await Conversion.init({input,output,tracks:'primary',showWarnings:false,
       video:{...size,fit:'contain',frameRate:20,codec:mp4?'avc':'vp8',bitrate,forceTranscode:true},
       audio:{codec:mp4?'aac':'opus',numberOfChannels:1,sampleRate:48000,bitrate:48000,forceTranscode:true}})
     if(!job.isValid||job.discardedTracks.length)throw Error('compression')
     job.onProgress=value=>progress(Math.round(value*100))
     await job.execute()
     if(!target.buffer||target.buffer.byteLength>maxBytes)throw Error('compression')
     mime=mp4?'video/mp4':'video/webm'
     buffer=target.buffer
   }else buffer=await file.arrayBuffer()
   const frames:string[]=[]
   if(vision){
     try{
       const sink=new CanvasSink(track,{width:384,height:384,fit:'contain',poolSize:1})
       const canvas=document.createElement('canvas')
       canvas.width=canvas.height=384
       const ctx=canvas.getContext('2d')!
       const times=[0.15,0.5,0.85].map(f=>seconds*f)
       for await(const frame of sink.canvasesAtTimestamps(times)){
         if(!frame)continue
         ctx.drawImage(frame.canvas,0,0)
         const jpeg=canvas.toDataURL('image/jpeg',0.68)
         if(jpeg.length<=78000&&!frames.includes(jpeg))frames.push(jpeg)
       }
     }catch{/* An unsupported decoder need not block attaching the clip. */}
   }
   let audio:string|undefined
   if(hasAudio&&speech){
     try{
       const wav=await decodeVoice(buffer.slice(0))
       if(new Int16Array(wav.buffer,wav.byteOffset+44,(wav.length-44)/2).some(v=>Math.abs(v)>100))audio=encodeVoice(wav)
     }catch{/* Speech is optional. Keep any visual suggestions. */}
   }
   return {clip:encodeVoice(new Uint8Array(buffer)),mime,frames,audio,hasAudio}
 }finally{input.dispose()}
}
