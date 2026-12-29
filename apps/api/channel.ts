import {createHash,createHmac,createCipheriv,createDecipheriv,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto'
import {z} from 'zod'
import {enqueue,type Job} from './jobs'
import type {openStore} from './store'
import {categories,places,type Reply} from '../../packages/contracts/intake'
import {attachment,download,type PendingMedia} from './whatsapp-media'
import {voiceKey,transcribe} from './speech'
import {InvalidInput} from '../../packages/modules/intake'

type Store=Awaited<ReturnType<typeof openStore>>
export const waConfig=z.object({
 WA_SECRET:z.string().min(16),WA_VERIFY:z.string().min(16),WA_TOKEN:z.string().min(10),
 WA_NUMBER_ID:z.string().regex(/^\d+$/),WA_VERSION:z.string().regex(/^v\d+\.\d+$/),
 CHANNEL_KEY:z.string().regex(/^[0-9a-f]{64}$/i),PUBLIC_ORIGIN:z.url().startsWith('https://')
})
type Config=z.infer<typeof waConfig>
export function validSignature(raw:Buffer,signature:string,secret:string){
 if(!/^sha256=[0-9a-f]{64}$/.test(signature))return false
 return timingSafeEqual(createHmac('sha256',secret).update(raw).digest(),Buffer.from(signature.slice(7),'hex'))
}
const message=z.object({image:attachment.optional(),video:attachment.optional(),audio:attachment.optional(),id:z.string().min(1).max(300),from:z.string().regex(/^\d{7,15}$/),text:z.object({body:z.string().max(4096)}).optional(),location:z.object({latitude:z.number(),longitude:z.number()}).optional()})
const envelope=z.object({entry:z.array(z.object({changes:z.array(z.object({value:z.object({
 metadata:z.object({phone_number_id:z.string()}),messages:z.array(message).optional()
})}))}))})
function messageId(id:string){
 const b=createHash('sha256').update(id).digest().subarray(0,16)
 b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128
 return b.toString('hex').replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5')
}
function prompt(r:Reply,origin:string){
 switch(r.step){
   case 'describe':return 'Describe the issue in Hindi or English, or attach one photo, voice note or short video. समस्या बताइए।'
   case 'select':return 'Choose a category by number. '+categories.map((c,i)=>(i+1)+'. '+c).join(' · ')
   case 'category':return r.category+(r.department&&r.department!==r.category?' · '+r.department:'')+'? YES / NO'
   case 'locate':return process.env.JANASETU_MODE==='hosted'?'Share the issue location as a map pin.':'Choose a location by number. '+places.map((p,i)=>(i+1)+'. '+p).join(' · ')
   case 'location':return r.place+'? YES / NO'
   case 'done':return 'Registered '+r.code+' · '+origin+'/track#'+r.token
   default:return 'Reply YES to consent to storing your report and receiving updates.'
 }
}
export function whatsapp(store:Store,config:Config,request=fetch,speechKey=voiceKey){
 const key=Buffer.from(config.CHANNEL_KEY,'hex')
 function seal(text:string){
   const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
   const bytes=Buffer.concat([cipher.update(text,'utf8'),cipher.final()])
   return Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString('base64')
 }
 function unseal(value:string){
   const data=Buffer.from(value,'base64')
   const cipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12))
   cipher.setAuthTag(data.subarray(12,28))
   return Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString('utf8')
 }
 const db=store.db
 async function accept(body:unknown){
   const parsed=envelope.parse(body)
   await db.transaction(async tx=>{
     for(const entry of parsed.entry)for(const {value} of entry.changes){
       if(value.metadata.phone_number_id!==config.WA_NUMBER_ID)continue
       for(const msg of value.messages??[]){
         const sender=createHmac('sha256',key).update('sender:'+msg.from).digest('hex')
         const id=messageId(msg.id)
         await enqueue(tx,'inbound','wa:'+id,{sender,id,body:seal(JSON.stringify(msg))})
       }
     }
   })
 }
 async function inbound(job:Job){
   const sender=String(job.payload.sender),id=String(job.payload.id)
   if((await db.query('SELECT 1 FROM jobs WHERE dedup=$1',['reply:'+id])).rows.length)return
   const msg=message.parse(JSON.parse(unseal(String(job.payload.body))))
   const media=msg.image??msg.audio??msg.video
   let raw=media?.caption?.trim()??(msg.location?'gps:'+msg.location.latitude+','+msg.location.longitude:msg.text?.body.trim()??'')
   const destination=seal(msg.from)
   const reply=async(text:string)=>enqueue(db,'send','reply:'+id,{destination,text:seal(text)})
   const vote=raw.match(/^(YES|NO) (JS-[A-F0-9]{8}) (\d+)$/i)
   if(vote){
     const code=vote[2].toUpperCase(),round=Number(vote[3])
     const member=(await db.query<{session_id:string}>('SELECT session_id FROM subscribers WHERE sender=$1 AND code=$2 AND length(destination)>0',[sender,code])).rows[0]
     if(!member)return reply('This report is not linked to this number.')
     const answer=vote[1].toUpperCase()==='YES'
     let photo:string|undefined
     if(msg.image&&!answer){
       try{photo=(await download(config,msg.image,'image',request)).photo}
       catch(e){if(!(e instanceof InvalidInput))throw e}
     }
     try{await store.work.vote({code,round,session:member.session_id,answer,photo})}
     catch(e){if(!(e instanceof Error)||!['Denied','Stale'].includes(e.constructor.name))throw e;return reply('Response already recorded or round closed.')}
     return reply('Feedback recorded.')
   }
   const s=(await db.query<{session_id:string,version:number,done:boolean,step:string,pending_media:string|null}>(`SELECT c.session_id,c.version,c.done,i.draft->>'step' AS step,
     CASE WHEN c.pending_until>now() THEN c.pending_media END AS pending_media
     FROM channel_sessions c LEFT JOIN intake_sessions i ON c.session_id=i.id WHERE sender=$1`,[sender])).rows[0]
   const fresh=!s||s.done
   if(fresh&&(media||!/^(yes|हाँ|हां)$/i.test(raw)))return reply(prompt({step:'consent',version:0},config.PUBLIC_ORIGIN))
   const session=fresh?messageId('session:'+id):s.session_id
   let pending:PendingMedia=s?.pending_media?JSON.parse(unseal(s.pending_media)):{}
   async function stage(data:PendingMedia){
     await db.query("UPDATE channel_sessions SET pending_media=$2,pending_until=now()+interval '1 hour' WHERE sender=$1",[sender,seal(JSON.stringify(data))])
   }
   if(!fresh&&s.pending_media===null&&(await db.query('SELECT 1 FROM channel_sessions WHERE sender=$1 AND pending_until<=now()',[sender])).rows.length){
     await db.query('UPDATE channel_sessions SET done=true,pending_media=null,pending_until=null WHERE sender=$1',[sender])
     return reply('Attachment expired. Reply YES to start a new report.')
   }
   if(media){
     if(s.step!=='describe')return reply('Finish the current report first. Send media at the description step.')
     try{pending=await download(config,media,msg.image?'image':msg.audio?'audio':'video',request)}
     catch(e){
       if(e instanceof InvalidInput)return reply('Could not verify that attachment. Try a clear JPG or PNG, audio or video under 3 MB and 60 seconds, or send text.')
       throw e
     }
     await stage(pending)
     if(msg.audio&&!raw&&speechKey())return reply('Reply TRANSCRIBE to turn this audio into text using a speech service, SKIP for manual review, or type your own description.')
     raw=raw||'Media report'
   }else if(s?.step==='describe'&&pending.clip){
     if(/^TRANSCRIBE$/i.test(raw)){
       try{
         const result=await transcribe(db,{session,clip:pending.clip,consent:true},speechKey(),request)
         if(result.text.length>500)return reply('Transcript too long. Send a shorter description or reply SKIP.')
         await stage({...pending,transcript:result.text})
         return reply('Transcript: '+result.text+'\nReply USE to accept it or send corrected text.')
       }catch{return reply('Transcription unavailable. Reply SKIP for manual review or send a description.')}
     }
     if(/^USE$/i.test(raw)&&pending.transcript)raw=pending.transcript
     else if(/^SKIP$/i.test(raw))raw='Media report'
   }
   if(!raw||raw.length>500)return reply('Send a text description up to 500 characters.')
   const options=s?.step==='select'?categories:s?.step==='locate'?places:[]
   const input=options[Number(raw)-1]??raw
   let result:Reply
   const previous=(await db.query<{response:Reply}>('SELECT response FROM inbox WHERE message_id=$1',[id])).rows[0]
   try{
     if(previous){
       result=previous.response
       if(result.code){
         const primary=(await db.query<{session_id:string}>('SELECT session_id FROM problems JOIN reports ON reports.id=report_id WHERE code=$1',[result.code])).rows[0]
         result.token=createHash('sha256').update('tracking:'+primary.session_id).digest('hex')
       }
     }else result=await store.send({session,version:fresh?0:s.version,message:id,input,...(s?.step==='location'&&/^(yes|हाँ|हां)$/i.test(input)?{photo:pending.photo,clip:pending.clip}:{})},sender)
   }
   catch(e){if(e instanceof InvalidInput)return reply('Please answer the previous question using the listed choices.');throw e}
   await db.transaction(async tx=>{
     await tx.query(`INSERT INTO channel_sessions(sender,session_id,version,done) VALUES($1,$2,$3,$4)
       ON CONFLICT(sender) DO UPDATE SET session_id=excluded.session_id,version=excluded.version,done=excluded.done,updated_at=now()`,[sender,session,result.version,result.step==='done'])
     if(result.code)await tx.query('UPDATE channel_sessions SET pending_media=null,pending_until=null WHERE sender=$1',[sender])
     if(result.code)await tx.query('INSERT INTO subscribers(session_id,sender,destination,code) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[session,sender,destination,result.code])
     await enqueue(tx,'send','reply:'+id,{destination,text:seal(prompt(result,config.PUBLIC_ORIGIN))})
   })
 }
 async function handle(job:Job){
   if(job.kind==='inbound')return inbound(job)
   if(job.kind==='notify'){
     const {code,seq}=job.payload
     if(Number(seq)===1)return
     const rows=await db.query<{destination:string,sender:string,kind:string,round:number,state:string,summary:string|null}>(`SELECT s.sender,s.destination,e.kind,p.round,p.state,r.resident_summary AS summary FROM subscribers s JOIN problems p ON p.code=s.code
       LEFT JOIN reminders r ON r.code=p.code AND r.round=p.round
       JOIN problem_status_events e ON e.code=p.code WHERE s.destination<>'' AND s.code=$1 AND e.seq=$2`,[code,seq])
     for(const row of rows.rows){
       const suffix=row.state==='Awaiting citizen'?(row.summary?' · '+row.summary:'')+' · Reply YES '+code+' '+row.round+' or NO '+code+' '+row.round:row.state==='Resolved'?' · If the repair failed, reply NO '+code+' '+row.round:''
       await enqueue(db,'send',job.dedup+':'+row.sender,{sender:row.sender,code,destination:row.destination,text:seal(code+' · '+row.kind+suffix)})
     }
     return
   }
   if(job.kind!=='send')throw Error('Unknown job')
   if(job.payload.sender&&!(await db.query("SELECT 1 FROM subscribers WHERE sender=$1 AND code=$2 AND destination<>''",[job.payload.sender,job.payload.code])).rows.length)return
   const response=await request('https://graph.facebook.com/'+config.WA_VERSION+'/'+config.WA_NUMBER_ID+'/messages',{
     method:'POST',headers:{Authorization:'Bearer '+config.WA_TOKEN,'Content-Type':'application/json'},
     body:JSON.stringify({messaging_product:'whatsapp',to:unseal(String(job.payload.destination)),type:'text',text:{body:unseal(String(job.payload.text))}}),
     signal:AbortSignal.timeout(12000)
   })
   if(!response.ok)throw Error('Delivery failed')
 }
 return {accept,handle}
}
