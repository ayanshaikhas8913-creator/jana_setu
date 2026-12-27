import {ForbiddenException,ServiceUnavailableException,BadRequestException} from '@nestjs/common'
import {z} from 'zod'
import {categories} from '../../packages/contracts/intake'
import type {Database} from './database'
import {cleanPhoto,image} from './photo'
import {mediaMode} from './scan'

export const citizenVision=z.object({session:z.uuid(),photo:image,consent:z.literal(true)}).strict()
export const staffVision=z.object({code:z.string().regex(/^JS-[A-F0-9]{8}$/),round:z.number().int().positive(),consent:z.literal(true)}).strict()
const single=z.enum([...categories,'irrelevant','unclear'])
const pair=z.enum(['persists','improved','unrelated','unclear'])
export function visionEnabled(){
 return ['private','cloudmersive'].includes(mediaMode())&&!!process.env.VISION_SECRET?.trim()
}

export async function inspectPhotos(photos:[string]|[string,string],request=fetch){
 if(!visionEnabled())throw new ServiceUnavailableException()
 try{
   const response=await request('https://janasetu-vision.janasetu-indore.workers.dev/vision',{
     method:'POST',headers:{Authorization:'Bearer '+process.env.VISION_SECRET,'Content-Type':'application/json'},
     body:JSON.stringify(photos),signal:AbortSignal.timeout(12000),redirect:'error'
   })
   if(!response.ok)throw Error()
   const {result}=await response.json()
   return {result:(photos.length===1?single:pair).parse(result)}
 }catch{throw new ServiceUnavailableException('Photo analysis unavailable')}
}

export async function classify(db:Database,input:z.infer<typeof citizenVision>){
 if(!visionEnabled())throw new ServiceUnavailableException()
 const active=await db.query("SELECT 1 FROM intake_sessions WHERE id=$1 AND draft->>'step'='describe' AND draft->>'consent' IS NOT NULL AND created_at>now()-interval '1 hour'",[input.session])
 if(!active.rows.length)throw new ForbiddenException()
 const clean=await cleanPhoto(input.photo)
 if(!clean)throw new BadRequestException()
 return inspectPhotos([clean])
}
