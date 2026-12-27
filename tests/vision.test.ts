import {test} from 'node:test'
import assert from 'node:assert/strict'
import {citizenVision,inspectPhotos,staffVision,visionEnabled} from '../apps/api/vision'
import {randomUUID} from 'node:crypto'

test('Cloudflare vision requires scanning, consent and known outputs',async()=>{
 process.env.JANASETU_MODE='hosted'
 process.env.VISION_SECRET='test-only'
 delete process.env.CLAMD_URL
 delete process.env.MEDIA_SCANNER
 assert.equal(visionEnabled(),false)
 process.env.MEDIA_SCANNER='cloudmersive'
 process.env.CLOUDMERSIVE_API_KEY='test-only'
 const photo='data:image/jpeg;base64,/9j/aaaa'
 assert.equal(citizenVision.safeParse({session:randomUUID(),photo}).success,false)
 assert.equal(staffVision.safeParse({code:'JS-12345678',round:1,consent:true,photo}).success,false)
 const reply=(result:string):typeof fetch=>async()=>Response.json({result})
 assert.equal((await inspectPhotos([photo],reply('Roads'))).result,'Roads')
 assert.equal((await inspectPhotos([photo,photo],reply('persists'))).result,'persists')
 await assert.rejects(inspectPhotos([photo],reply('improved')))
 await assert.rejects(inspectPhotos([photo,photo],reply('Resolved')))
 await assert.rejects(inspectPhotos([photo],async()=>new Response(null,{status:429})))
})

test('Worker checks credentials, rejects URLs and abstains on uncertain answers',async()=>{
 const worker=(await import(new URL('../infra/vision-worker.mjs',import.meta.url).href)).default
 const photo='data:image/jpeg;base64,/9j/aaaa'
 async function check(images:string[],score:number,key='test'){
   const req=new Request('https://example.com/vision',{method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify(images)})
   return worker.fetch(req,{VISION_SECRET:'test',AI:{run:async()=>{
     const choice=images.length===2?'unrelated':'roads'
     return {answers:{issue:{choice,probabilities:{[choice]:score}}}}
   }}})
 }
 assert.equal((await check([photo],1,'wrong')).status,403)
 assert.equal((await check(['https://example.com/img'],1)).status,400)
 assert.equal((await (await check([photo],0.5)).json()).result,'unclear')
 assert.equal((await (await check([photo],0.9)).json()).result,'Roads')
 assert.equal((await (await check([photo,photo],0.9)).json()).result,'unrelated')
})
