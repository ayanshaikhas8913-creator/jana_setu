import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {z} from 'zod'
import {ServiceUnavailableException,ForbiddenException,BadRequestException} from '@nestjs/common'
import {voiceWav} from '../../packages/contracts/voice'
import {clip,validateClip} from './media'
import type {Database} from './database'
import {modelsEnabled,recognize} from './local-ai'

export const speechInput=z.object({session:z.uuid(),clip,microphone:z.literal(true).optional(),consent:z.literal(true),provider:z.enum(['local','groq']).optional(),language:z.enum(['hi','en']).optional()}).strict()
export function localSpeech(){
 return modelsEnabled()&&['decoder_model_merged','encoder_model'].every(name=>
   existsSync('.local/ai/models/Xenova/whisper-base/onnx/'+name+'_quantized.onnx'))
}
export function voiceKey(){
 if(process.env.GROQ_API_KEY)return process.env.GROQ_API_KEY.trim()
 if(process.env.JANASETU_MODE==='hosted'||!existsSync('.local/api.env'))return ''
 return parseEnv(readFileSync('.local/api.env','utf8')).GROQ_API_KEY?.trim()??''
}
export async function transcribe(db:Database,data:z.infer<typeof speechInput>,key:string,request=fetch){
 const local=data.provider==='local'
 if(local?!localSpeech():!key)throw new ServiceUnavailableException()
 const session=await db.query("SELECT 1 FROM intake_sessions WHERE id=$1 AND draft->>'step'='describe' AND draft->>'consent' IS NOT NULL AND created_at>now()-interval '1 hour'",[data.session])
 if(!data.consent||!session.rows.length)throw new ForbiddenException()
 // Transient dictation accepts only fixed PCM. Rebuild the WAV, never store it or forward the input file.
 if(data.microphone&&data.provider!=='groq')throw new BadRequestException()
 const audio=data.microphone?voiceWav(readVoice(Buffer.from(data.clip,'base64'))):undefined
 const mime=audio?'audio/wav':await validateClip(data.clip)
 if(!mime?.startsWith('audio/'))throw new BadRequestException('Audio only')
 if(local){
   const samples=readVoice(Buffer.from(data.clip,'base64'))
   try{
     const text=await recognize(samples,data.language)
     if(!text)throw Error()
     return {text}
   }catch{throw new ServiceUnavailableException('Local transcription unavailable')}
 }
 const form=new FormData()
 const ext=mime==='audio/mpeg'?'mp3':mime==='audio/mp4'?'m4a':mime.slice(6)
 form.append('file',new Blob([audio??Uint8Array.from(Buffer.from(data.clip,'base64'))],{type:mime}),'voice.'+ext)
 form.append('model','whisper-large-v3-turbo')
 form.append('response_format','json')
 if(data.language)form.append('language',data.language)
 try{
   const response=await request('https://api.groq.com/openai/v1/audio/transcriptions',{
     method:'POST',headers:{Authorization:'Bearer '+key},body:form,signal:AbortSignal.timeout(25000),redirect:'error'
   })
   if(!response.ok)throw Error()
   const {text}=z.object({text:z.string().trim().min(1).max(12000)}).parse(await response.json())
   return {text}
 }catch{throw new ServiceUnavailableException('Speech transcription unavailable')}
}

// Only accept the fixed mono PCM format produced by the browser for microphone dictation.
export function readVoice(wav:Buffer){
 if(wav.length<44+8000||wav.length>44+60*32000||wav.length%2||
   wav.toString('latin1',0,4)!=='RIFF'||wav.readUInt32LE(4)!==wav.length-8||
   wav.toString('latin1',8,16)!=='WAVEfmt '||wav.readUInt32LE(16)!==16||
   wav.readUInt16LE(20)!==1||wav.readUInt16LE(22)!==1||wav.readUInt32LE(24)!==16000||
   wav.readUInt32LE(28)!==32000||wav.readUInt16LE(32)!==2||wav.readUInt16LE(34)!==16||
   wav.toString('latin1',36,40)!=='data'||wav.readUInt32LE(40)!==wav.length-44)
   throw new BadRequestException('Expected 16 kHz mono WAV')
 const result=new Float32Array((wav.length-44)/2)
 for(let i=0;i<result.length;i++)result[i]=wav.readInt16LE(44+2*i)/32768
 if(!result.some(x=>Math.abs(x)>0.003))throw new BadRequestException('Silent recording')
 return result
}
