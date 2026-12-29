import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openStore,command} from '../apps/api/store'
import {suggest} from '../apps/api/intelligence'
import {issueCategory} from '../packages/modules/intake'

test('English, Hindi and Hinglish descriptions distinguish faults from landmarks',()=>{
 for(const [text,expected] of [
   ['Broken streetlight on MG Road','Streetlights'],['paani leak on main road','Water supply'],
   ['सड़क पर कचरा पड़ा है','Sanitation'],['traffic light is broken','Traffic'],
   ['sadak pe gaddha hai','Roads'],['नाली का पानी सड़क पर है','Sewerage'],
   ['transformer near park','Electricity'],['fallen tree on road','Parks'],['school roof','Public buildings']
 ])assert.equal(issueCategory(text),expected,text)
})

test('auto-routing uses one review, supports correction and sends conflicting media to triage',async t=>{
 const store=await openStore()
 t.after(()=>store.db.close())
 function start(){
   const session=randomUUID()
   let version=0
   return (input:string,extra:object={})=>store.send(command.parse({session,message:randomUUID(),version:version++,input,...extra}))
 }
 const send=start()
 await send('Yes')
 const route=await send('Pothole outside park',{autoRoute:true})
 assert.equal(route.step,'locate')
 assert.equal(route.department,'Public Works')
 const review=await send('Sirpur')
 assert.equal(review.step,'location')
 assert.equal((await store.db.query('SELECT id FROM reports')).rows.length,0)
 const receipt=await send('Yes')
 assert.equal((await store.track(receipt.token!))?.department,'Public Works')
 const photo=start()
 await photo('Yes')
 assert.equal((await photo('Media report',{autoRoute:true,mediaCategory:'Sanitation'})).department,'Sanitation')
 await photo('Sirpur')
 assert.equal((await photo('change-category')).step,'select')
 await photo('Traffic')
 await photo('Yes')
 assert.equal((await photo('Kalani Nagar')).department,'Traffic')
 for(const extra of [{mediaCategory:'Sanitation'},{conflict:true}]){
   const video=start()
   await video('Yes')
   assert.equal((await video('Water leak',{autoRoute:true,...extra})).department,'General triage')
 }
 const vague=start()
 await vague('Yes')
 assert.equal((await vague('Please help',{autoRoute:true})).department,'General triage')
})

test('Gemini suggestions are server-only, keyword-filtered and fail safely',async t=>{
 const saved={...process.env}
 t.after(()=>{process.env=saved})
 process.env.LOCAL_AI='0'
 process.env.GEMINI_API_KEY='fixture'
 const input='TestUser 91888888888 stagnant smell'
 let body='',endpoint=''
 const request:typeof fetch=async(url,init)=>{
   body=String(init?.body)
   endpoint=String(url)
   return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({category:'Sewerage',confidence:0.93})}]}}]})
 }
 assert.equal(await suggest(input,request),'Sewerage')
 assert.match(endpoint,/generativelanguage.googleapis.com/)
 assert.doesNotMatch(body+endpoint,/TestUser|91888888888|fixture/)
 assert.equal(await suggest(input,async()=>Response.json({unexpected:true})),undefined)
 assert.equal(await suggest(input,async()=>new Response(null,{status:429})),undefined)
})
