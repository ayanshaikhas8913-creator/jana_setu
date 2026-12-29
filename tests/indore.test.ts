import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {openStore} from '../apps/api/store'
import {cleanPhoto,image} from '../apps/api/photo'
import {indoreWards} from '../packages/contracts/intake'
import {localCategory,localEmbedding,urgency,suggest} from '../apps/api/intelligence'
import {modelsEnabled} from '../apps/api/local-ai'

test('hazard clues are advisory and mixed topics stay unclassified locally',async t=>{
 const saved={...process.env}
 t.after(()=>{process.env=saved})
 process.env.LOCAL_AI='1'
 delete process.env.JANASETU_MODE
 assert.ok(modelsEnabled())
 assert.equal(await suggest('water and garbage'),undefined)
 assert.match(urgency('open manhole')!,/severity 5/)
 assert.match(urgency('करंट')!,/severity 5/)
 assert.match(urgency('paani nahi')!,/severity 4/)
 assert.equal(urgency('street lamp'),undefined)
 process.env.JANASETU_MODE='hosted'
 assert.equal(modelsEnabled(),false)
})

test('matching photos only flag nearby cases for managers and never auto-merge',async t=>{
 const {db,send,work}=await openStore()
 t.after(()=>db.close())
 const photo='data:image/jpeg;base64,'+readFileSync('data/indore-pilot/test-1-before.jpg').toString('base64')
 async function file(x:number){
   const session=randomUUID()
   let version=0
   for(const input of ['Yes','Media report','Roads','Yes','Sirpur'])
     await send({session,input,version:version++,message:randomUUID()})
   return (await send({session,input:'Yes',version,message:randomUUID(),pin:{x,y:20},photo})).code!
 }
 const first=await file(10),second=await file(160),far=await file(311)
 assert.notEqual(first,second)
 const detail=await work.detail('Dispatcher',first)
 assert.equal(detail.similarCase,second)
 assert.equal((await work.detail('Supervisor',far)).similarCase,undefined)
 await work.change({role:'Dispatcher',action:'assign',version:detail.version,officer:'Asha Rao',code:first,note:''})
 assert.equal((await work.detail('Asha Rao',first)).similarCase,undefined)
})

test('offline civic vocabulary, ambiguity and duplicate features',()=>{
 for(const [text,expected] of [
   ['फुटपाथ खराब','Roads'],['paani pipe kharab','Water supply'],['kachra pending','Sanitation'],
   ['batti kharab','Streetlights'],['naali blocked','Sewerage'],['playground broken','Parks'],
   ['crossing congestion','Traffic'],['transformer broken','Electricity'],['aspatal','Public buildings']
 ])assert.equal(localCategory(text),expected)
 assert.equal(localCategory('water and garbage'),undefined)
 assert.equal(localCategory('please help me'),undefined)
 assert.equal(localEmbedding('water pipe 24'),undefined)
 const vector=localEmbedding('naali blocked')!
 assert.equal(JSON.parse(vector.vector).length,768)
 assert.deepEqual(vector,localEmbedding('नाली जाम है'))
 assert.notDeepEqual(vector,localEmbedding('paani pipe'))
})

const dir='data/indore-pilot/'
test('Indore ward intake, routing and repair samples',async t=>{
 const {db,send,work}=await openStore()
 t.after(()=>db.close())
 const draft=randomUUID()
 await send({session:draft,input:'Yes',message:randomUUID(),version:0})
 const proposal=await send({session:draft,input:'kachra pending',message:randomUUID(),version:1})
 assert.equal(proposal.step,'category')
 assert.equal(proposal.category,'Sanitation')
 async function file(text:string){
   const session=randomUUID()
   let version=0
   const next=(input:string)=>send({session,input,message:randomUUID(),version:version++})
   for(const input of ['Yes',text,'Yes','Sirpur'])await next(input)
   return (await next('Yes')).code
 }
 const original=await file('broken pipe water supply near market gate')
 assert.ok(original)
 assert.equal(await file('broken pipe water supply near market gates'),original)
 assert.notEqual(await file('broken pipe water supply near market gate 24'),original)
 const wards=JSON.parse(readFileSync(dir+'wards.geojson','utf8')).features
 const cases=JSON.parse(readFileSync(dir+'demo.json','utf8')).cases
 assert.equal(cases.length,9)
 assert.deepEqual(wards.map((w:any)=>w.properties.name),indoreWards)
 for(const {properties} of wards){
   assert.deepEqual(properties.routes,wards[0].properties.routes)
   assert.equal(properties.center.length,2)
   assert.ok(properties.center.every(Number.isFinite))
 }
 for(const c of cases){
   const ward=wards.find((w:any)=>w.properties.id===c.ward).properties
   assert.equal(ward.routes[c.category],c.department)
   const session=randomUUID()
   let version=0
   for(const input of ['Yes',c.text,'Yes',ward.name])
     await send({session,input,version:version++,message:randomUUID()})
   const result=await send({session,input:'Yes',version,message:randomUUID()})
   const detail=await work.detail('Dispatcher',result.code!)
   assert.equal(detail.ward,ward.name)
   assert.equal(detail.category,c.category)
   assert.equal(detail.department,c.department)
 }
 for(const stage of ['before','after']){
   const raw=readFileSync(dir+'test-1-'+stage+'.jpg').toString('base64')
   assert.ok(await cleanPhoto(image.parse('data:image/jpeg;base64,'+raw)))
 }
})
