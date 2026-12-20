import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {wav} from './fixture'
import {openStore} from '../apps/api/store'
import {whatsapp} from '../apps/api/channel'
import {download} from '../apps/api/whatsapp-media'
import {drain} from '../apps/api/jobs'
import {InvalidInput} from '../packages/modules/intake'

const cfg={WA_SECRET:'test-only-long-string',WA_VERIFY:'test-only-long-string',WA_TOKEN:'fake-credential',WA_NUMBER_ID:'1',WA_VERSION:'v1.0',CHANNEL_KEY:'ab'.repeat(32),PUBLIC_ORIGIN:'https://example.invalid'}
const bytes=Buffer.from(wav(),'base64')
const sha256=createHash('sha256').update(bytes).digest('hex')
const meta={id:'123',file_size:bytes.length,sha256,url:'https://lookaside.fbsbx.com/fixture'}

test('untrusted locations, size mismatches and tampered media are refused',async()=>{
 for(const info of [{...meta,url:'https://example.invalid/file'},{...meta,file_size:4000000},{...meta,sha256:'bad'},{...meta,file_size:bytes.length-1}]){
   await assert.rejects(download(cfg,{id:'123'},'audio',async url=>{
     assert.notEqual(String(url),'https://example.invalid/file')
     return String(url)===meta.url?new Response(bytes):Response.json(info)
   }),InvalidInput)
 }
})

test('voice consent, encrypted staging, editable transcript, attachment and duplicate receipt',async t=>{
 const store=await openStore()
 const {db}=store
 t.after(()=>db.close())
 let downloads=0,speech=0
 const replies:string[]=[]
 const wa=whatsapp(store,cfg,async(url,opts)=>{
   if(String(url).endsWith('/messages')){
     replies.push(JSON.parse(String(opts?.body)).text.body)
     return Response.json({})
   }
   if(String(url).endsWith('/audio/transcriptions')){
     speech++
     assert.equal(new Headers(opts?.headers).get('Authorization'),'Bearer fake')
     return Response.json({text:'water leak'})
   }
   if(String(url)===meta.url){downloads++;return new Response(bytes)}
   assert.equal(String(url),'https://graph.facebook.com/v1.0/123?phone_number_id=1')
   return Response.json(meta)
 },()=> 'fake')
 let n=0
 async function send(part:string|object){
   const msg={id:'incoming-'+n++,from:'10000000000',...(typeof part==='string'?{text:{body:part}}:part)}
   const body={entry:[{changes:[{value:{metadata:{phone_number_id:'1'},messages:[msg]}}]}]}
   await wa.accept(body)
   await wa.accept(body)
   await drain(db,wa.handle)
   return replies.at(-1)!
 }
 const audio={audio:{id:'123',sha256}}
 await send(audio)
 assert.equal(downloads,0)
 await send('yes')
 assert.match(await send(audio),/TRANSCRIBE/)
 assert.equal(downloads,1)
 assert.equal(speech,0)
 assert.match(await send('TRANSCRIBE'),/water leak/)
 assert.equal(speech,1)
 const staged=(await db.query<{pending_media:string}>('SELECT pending_media FROM channel_sessions')).rows[0]
 assert.ok(!staged.pending_media.includes('water leak'))
 assert.match(await send('pothole'),/Roads/)
 await send('yes')
 await send('1')
 assert.equal((await db.query('SELECT id FROM reports')).rows.length,0)
 assert.match(await send('yes'),/Registered/)
 assert.equal((await db.query('SELECT content FROM clips')).rows[0].content,wav())
 assert.equal((await db.query('SELECT pending_media FROM channel_sessions')).rows[0].pending_media,null)
 assert.equal((await db.query('SELECT description FROM reports')).rows[0].description,'pothole')
 for(const text of ['yes','pothole','yes','1','yes'])await send(text)
 assert.equal((await db.query('SELECT reporterS FROM cases')).rows[0].reporters,1)
 assert.equal((await db.query('SELECT id FROM reports')).rows.length,1)
})
