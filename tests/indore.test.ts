import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {openStore} from '../apps/api/store'
import {cleanPhoto,image} from '../apps/api/photo'
import {indoreWards} from '../packages/contracts/intake'
import {localCategory,localEmbedding} from '../apps/api/intelligence'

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
