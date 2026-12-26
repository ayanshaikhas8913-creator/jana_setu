import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {randomUUID} from 'node:crypto'
import {BufferTarget,EncodedPacket,EncodedVideoPacketSource,Output,WebMOutputFormat} from 'mediabunny'
import {openStore} from '../apps/api/store'
import {Denied} from '../apps/api/work'
import {InvalidInput} from '../packages/modules/intake'
import {validateClip} from '../apps/api/media'

async function video(duration:number){
 const target=new BufferTarget()
 const output=new Output({format:new WebMOutputFormat(),target})
 const source=new EncodedVideoPacketSource('vp8')
 output.addVideoTrack(source)
 await output.start()
 const frame=await sharp({create:{width:80,height:80,channels:3,background:'blue'}}).webp().toBuffer()
 assert.equal(frame.toString('ascii',12,16),'VP8 ')
 const vp8=frame.subarray(20,20+frame.readUInt32LE(16))
 await source.add(new EncodedPacket(vp8,'key',0,0.5),{decoderConfig:{codec:'vp8',codedWidth:80,codedHeight:80}})
 await source.add(new EncodedPacket(vp8,'key',duration-0.5,0.5))
 await output.finalize()
 return Buffer.from(target.buffer!).toString('base64')
}

test('photo and video evidence stays private across filing, repair and dispute',async t=>{
 const {db,send,work,track}=await openStore()
 t.after(()=>db.close())
 const clip=await video(2)
 await assert.rejects(validateClip(await video(62)),InvalidInput)
 const jpeg=await sharp({create:{width:80,height:80,channels:3,background:'black'}})
   .composite([{input:{create:{width:40,height:40,channels:3,background:'white'}}}]).jpeg().toBuffer()
 const photo='data:image/jpeg;base64,'+jpeg.toString('base64')
 const session=randomUUID()
 let version=0
 await assert.rejects(send({session,version,input:'Yes',message:randomUUID(),photo}),InvalidInput)
 for(const input of ['Yes','pothole','Yes','Chandan Nagar'])await send({session,input,version:version++,message:randomUUID()})
 const filing={session,input:'Yes',version,message:randomUUID(),photo,clip}
 const reply=await send(filing)
 assert.deepEqual(await send(filing),reply)
 const code=reply.code!,officer='Asha Rao'
 const detail=()=>work.detail('Supervisor',code)
 const report=(await detail()).reports[0]
 assert.ok(report.photo?.startsWith('data:image/jpeg'))
 assert.deepEqual(await work.media('Dispatcher',code,report.clip!),{mime:'video/webm',content:clip})
 await work.change({code,role:'Dispatcher',action:'assign',officer,version:(await detail()).version,note:''})
 await work.change({code,role:officer,action:'start',version:(await detail()).version,note:''})
 const proof={code,action:'proof' as const,version:(await detail()).version,note:'Repair completed',photo,clip}
 await assert.rejects(work.change({...proof,role:'Dev Shah'}),Denied)
 await work.change({...proof,role:officer})
 const repair=(await detail()).proof[0]
 assert.ok(repair.photo)
 assert.equal((await work.media('Supervisor',code,repair.clip!)).content,clip)
 await assert.rejects(work.media('Dev Shah',code,repair.clip!),Denied)
 await work.change({code,role:'Supervisor',action:'accept',version:(await detail()).version,note:'Checked the repair',residentSummary:'The street has been resurfaced.'})
 const dispute={session,code,round:1,answer:false,photo}
 await assert.rejects(work.vote({...dispute,session:randomUUID()}),Denied)
 await work.vote(dispute)
 assert.ok((await detail()).feedback[0].photo)
 const status=JSON.stringify(await track(reply.token!))
 assert.ok(!status.includes('data:image')&&!status.includes(clip)&&!status.includes(repair.clip!))
})
