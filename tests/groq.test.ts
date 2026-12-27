import {test} from 'node:test'
import assert from 'node:assert/strict'
import {suggest} from '../apps/api/intelligence'

test('cloud suggestions use civic keywords only, abstain on uncertainty and tolerate limits',async()=>{
 process.env.GROQ_CATEGORIES='1'
 process.env.GROQ_API_KEY='fake'
 process.env.LOCAL_AI='0'
 let calls=0
 const respond=(confidence:number,category='Parks'):typeof fetch=>async(url,options)=>{
   calls++
   assert.equal(url,'https://api.groq.com/openai/v1/chat/completions')
   const body=JSON.parse(String(options?.body))
   assert.equal(body.messages[1].content,'fallen tree')
   assert.doesNotMatch(String(options?.body),/123456|TestUser/)
   return Response.json({choices:[{message:{content:JSON.stringify({category,confidence})}}]})
 }
 const input='fallen tree TestUser 123456'
 assert.equal(await suggest('road pothole',respond(1)),'Roads')
 assert.equal(await suggest('road water',respond(1)),undefined)
 assert.equal(await suggest('TestUser',respond(1)),undefined)
 assert.equal(calls,0)
 assert.equal(await suggest(input,respond(0.9)),'Parks')
 assert.equal(await suggest(input,respond(0.2)),undefined)
 assert.equal(await suggest(input,respond(1,'Invalid')),undefined)
 assert.equal(await suggest(input,async()=>new Response(null,{status:429})),undefined)
 assert.equal(await suggest(input,async()=>{throw Error('offline')}),undefined)
})
