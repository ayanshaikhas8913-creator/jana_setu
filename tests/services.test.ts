import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {openStore} from '../apps/api/store'
import {validSignature,whatsapp} from '../apps/api/channel'
import {drain,enqueue} from '../apps/api/jobs'
import {staffClaims} from '../apps/api/identity'
import {tenant} from '../apps/api/database'

test('tenant and MFA claims are checked',()=>{
 const claims={sub:'user',janasetu_city:'indore',janasetu_role:'Supervisor',acr:'mfa'}
 assert.equal(staffClaims(claims,'indore','mfa').actor,'Supervisor')
 assert.throws(()=>staffClaims(claims,'other','mfa'))
 assert.throws(()=>staffClaims({...claims,acr:'password'},'indore','mfa'))
 assert.throws(()=>tenant('invalid city'))
})

test('signed WhatsApp intake, encrypted queue, replay and retry exhaustion',async t=>{
 const store=await openStore()
 const {db}=store
 t.after(()=>db.close())
 const cfg={WA_SECRET:'test-only-long-string',WA_VERIFY:'test-only-long-string',WA_TOKEN:'fake-credential',WA_NUMBER_ID:'1',WA_VERSION:'v1.0',CHANNEL_KEY:'ab'.repeat(32),PUBLIC_ORIGIN:'https://example.invalid'}
 const responses:string[]=[]
 const channel=whatsapp(store,cfg,async(_,opts)=>{
   responses.push(JSON.parse(String(opts?.body)).text.body)
   return new Response('{}')
 })
 const sender='10000000000'
 for(const [i,body] of ['Hello','Yes','road broken','yes','2','yes'].entries()){
   const event={entry:[{changes:[{value:{metadata:{phone_number_id:'1'},messages:[{id:'id-'+i,from:sender,text:{body}}]}}]}]}
   const raw=Buffer.from(JSON.stringify(event)),sig='sha256='+createHmac('sha256',cfg.WA_SECRET).update(raw).digest('hex')
   assert.ok(validSignature(raw,sig,cfg.WA_SECRET))
   assert.ok(!validSignature(Buffer.from('changed'),sig,cfg.WA_SECRET))
   await channel.accept(event)
   await channel.accept(event)
   assert.ok(!JSON.stringify((await db.query('SELECT payload FROM jobs')).rows).includes(sender))
   await drain(db,channel.handle)
 }
 assert.equal(responses.length,6)
 assert.match(responses[5],/Registered JS-/)
 assert.equal((await db.query('SELECT * FROM subscribers')).rows.length,1)
 await enqueue(db,'fault','broken',{})
 for(let i=0;i<6;i++){
   await db.exec("UPDATE jobs SET available_at=now() WHERE dedup='broken'")
   await drain(db,async()=>{throw Error('Simulated failure')})
 }
 assert.equal((await db.query("SELECT status FROM jobs WHERE dedup='broken'")).rows[0].status,'dead')
})
