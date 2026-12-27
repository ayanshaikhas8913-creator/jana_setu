import {wav} from './fixture'
import {transcribe,readVoice,speechInput} from '../apps/api/speech'
import {voiceWav,encodeVoice} from '../apps/web/app/voice'
import {ownData,reviewPrivacy} from '../apps/api/privacy'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openStore} from '../apps/api/store'
import {notices,policies,policyInput} from '../apps/api/operations'
import {validateClip} from '../apps/api/media'
import {Denied} from '../apps/api/work'

test('browser voice format round-trips and rejects silence, malformed audio and excessive duration',async()=>{
 const samples=Float32Array.from({length:16000},(_,i)=>Math.sin(i/10))
 const encoded=encodeVoice(voiceWav(samples))
 assert.equal(await validateClip(encoded),'audio/wav')
 const bytes=Buffer.from(encoded,'base64')
 const decoded=readVoice(bytes)
 assert.equal(decoded.length,16000)
 assert.ok(Math.abs(decoded[23]-samples[23])<0.0001)
 assert.throws(()=>readVoice(bytes.subarray(0,-2)))
 assert.throws(()=>readVoice(Buffer.from(voiceWav(new Float32Array(16000)))))
 assert.throws(()=>voiceWav(new Float32Array(960001)))
 bytes.writeUInt32LE(8000,24)
 assert.throws(()=>readVoice(bytes))
})

test('private notices, media ownership, spatial boundary, two-person priority control',async t=>{
 const {work,send,db}=await openStore()
 t.after(()=>db.close())
 assert.equal(await validateClip(wav()),'audio/wav')
 await assert.rejects(validateClip(Buffer.from('not a recording').toString('base64')))
 async function create(x:number){
   const session=randomUUID()
   let version=0
   for(const input of ['Yes','Traffic signal broken','Yes','Chandan Nagar'])
     await send({session,input,version:version++,message:randomUUID()})
   return {session,...await send({session,input:'Yes',version,message:randomUUID(),pin:{x,y:10},clip:wav()})}
 }
 const voiceSession=randomUUID()
 await send({session:voiceSession,version:0,input:'Yes',message:randomUUID()})
 const payload={session:voiceSession,clip:wav(),consent:true as const}
 assert.equal(speechInput.safeParse({...payload,consent:false}).success,false)
 assert.equal(speechInput.safeParse({...payload,provider:'unknown'}).success,false)
 assert.equal(speechInput.safeParse({...payload,provider:'local',language:'hi'}).success,true)
 await assert.rejects(transcribe(db,{...payload,provider:'local'},'fake',async()=>{assert.fail('Unexpected cloud transfer')}))
 const fake:typeof fetch=async(url,opts)=>{
   assert.equal(url,'https://api.groq.com/openai/v1/audio/transcriptions')
   const form=opts?.body as FormData
   assert.equal(form.get('model'),'whisper-large-v3-turbo')
   assert.equal((form.get('file') as File).type,'audio/wav')
   return Response.json({text:'सड़क पर गड्ढा है'})
 }
 assert.equal((await transcribe(db,payload,'fake',fake)).text,'सड़क पर गड्ढा है')
 const mic={...payload,provider:'groq' as const,microphone:true as const,language:'hi' as const,
   clip:encodeVoice(voiceWav(Float32Array.from({length:16000},(_,i)=>Math.sin(i/10))))}
 assert.equal((await transcribe(db,mic,'fake',fake)).text,'सड़क पर गड्ढा है')
 for(const clip of [Buffer.alloc(18000).toString('base64'),encodeVoice(voiceWav(new Float32Array(16000)))]){
   await assert.rejects(transcribe(db,{...mic,clip},'fake',fake),/Expected 16 kHz|Silent recording/)
 }
 await assert.rejects(transcribe(db,payload,'',fake))
 await assert.rejects(transcribe(db,{...payload,session:randomUUID()},'fake',fake))
 const a=await create(100),b=await create(250),c=await create(251)
 assert.equal(a.code,b.code)
 assert.notEqual(a.code,c.code)
 const id=a.code!
 const detail=await work.detail('Dispatcher',id)
 assert.equal(detail.reports.length,2)
 const clip=detail.reports[0].clip!
 await assert.rejects(work.media('Dev Shah',id,clip),Denied)
 await assert.rejects(work.media('Dispatcher',c.code!,clip),Denied)
 assert.ok(await work.media('Dispatcher',id,clip))
 const before=await notices(db,{session:a.session})
 assert.equal(before.unread,2)
 assert.equal((await notices(db,{session:a.session,readThrough:before.seq})).unread,0)
 assert.equal((await notices(db,{session:b.session})).unread,2)
 await assert.rejects(notices(db,{session:randomUUID()}))
 const proposal={action:'propose' as const,department:'Traffic' as const,reason:'More severe issues first',weights:{severity:100,age:0,reports:0,impact:0}}
 assert.equal(policyInput.safeParse({...proposal,weights:{...proposal.weights,age:1}}).success,false)
 await assert.rejects(policies(db,'Supervisor',proposal))
 const [draft]=await policies(db,'Dispatcher',proposal)
 const decision={action:'approve' as const,revision:draft.revision}
 await assert.rejects(policies(db,'Dispatcher',decision))
 await policies(db,'Supervisor',decision)
 await assert.rejects(policies(db,'Supervisor',decision))
 const after=await work.detail('Supervisor',id)
 assert.equal(after.score,40)
 assert.equal(after.snapshot.revision,draft.revision)
 assert.ok(after.history.some(s=>s.revision===0))
 await ownData(db,{session:a.session,action:'withdraw'})
 const [request]=await reviewPrivacy(db,{action:'list'})
 await reviewPrivacy(db,{action:'redact',id:String(request.id),reason:'Confirmed withdrawal'})
 assert.equal((await work.detail('Dispatcher',id)).reports.filter(r=>r.description==='[withdrawn]').length,1)
 assert.equal((await ownData(db,{session:a.session,action:'status'}) as {state:string}).state,'Redacted')
})
