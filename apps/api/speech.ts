import {existsSync,readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {z} from 'zod'
import {ServiceUnavailableException,ForbiddenException,BadRequestException} from '@nestjs/common'
import {clip,validateClip} from './media'
import type {Database} from './database'

export const speechInput=z.object({session:z.uuid(),clip,consent:z.literal(true)}).strict()
export function voiceKey(){
 if(process.env.GROQ_API_KEY)return process.env.GROQ_API_KEY.trim()
 if(process.env.JANASETU_MODE==='hosted'||!existsSync('.local/api.env'))return ''
 return parseEnv(readFileSync('.local/api.env','utf8')).GROQ_API_KEY?.trim()??''
}
export async function transcribe(db:Database,data:z.infer<typeof speechInput>,key:string,request=fetch){
 if(!key)throw new ServiceUnavailableException()
 const session=await db.query("SELECT 1 FROM intake_sessions WHERE id=$1 AND draft->>'step'='describe' AND draft->>'consent' IS NOT NULL AND created_at>now()-interval '1 hour'",[data.session])
 if(!data.consent||!session.rows.length)throw new ForbiddenException()
 const mime=await validateClip(data.clip)
 if(!mime?.startsWith('audio/'))throw new BadRequestException('Audio only')
 const form=new FormData()
 const ext=mime==='audio/mpeg'?'mp3':mime==='audio/mp4'?'m4a':mime.slice(6)
 form.append('file',new Blob([Uint8Array.from(Buffer.from(data.clip,'base64'))],{type:mime}),'voice.'+ext)
 form.append('model','whisper-large-v3-turbo')
 form.append('response_format','json')
 try{
   const response=await request('https://api.groq.com/openai/v1/audio/transcriptions',{
     method:'POST',headers:{Authorization:'Bearer '+key},body:form,signal:AbortSignal.timeout(25000),redirect:'error'
   })
   if(!response.ok)throw Error()
   const {text}=z.object({text:z.string().trim().min(1).max(12000)}).parse(await response.json())
   return {text}
 }catch{throw new ServiceUnavailableException('Speech transcription unavailable')}
}
