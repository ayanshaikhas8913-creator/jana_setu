import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:net'
import {scan} from '../apps/api/scan'
import {InvalidInput} from '../packages/modules/intake'
import {ServiceUnavailableException} from '@nestjs/common'

test('hosted uploads cannot bypass scanning, including with the local Defender option',async t=>{
 const saved={JANASETU_MODE:process.env.JANASETU_MODE,MEDIA_SCANNER:process.env.MEDIA_SCANNER}
 t.after(()=>{
   for(const [key,value] of Object.entries(saved)){
     if(value===undefined)delete process.env[key]
     else process.env[key]=value
   }
 })
 delete process.env.JANASETU_MODE
 delete process.env.MEDIA_SCANNER
 await scan(Buffer.from('abc'),'')
 process.env.JANASETU_MODE='hosted'
 await assert.rejects(()=>scan(Buffer.from('abc'),''),ServiceUnavailableException)
 process.env.MEDIA_SCANNER='defender'
 await assert.rejects(()=>scan(Buffer.from('abc'),''),ServiceUnavailableException)
})

test('ClamAV framing, detection and unavailable scanner',async t=>{
 const previousMode=process.env.JANASETU_MODE
 process.env.JANASETU_MODE='hosted'
 t.after(()=>{
   if(previousMode===undefined)delete process.env.JANASETU_MODE
   else process.env.JANASETU_MODE=previousMode
 })
 const responses=['stream: OK','stream: sample FOUND','stream: ERROR','']
 const server=createServer(socket=>{
   let data=Buffer.alloc(0)
   socket.on('data',chunk=>{
     data=Buffer.concat([data,chunk])
     if(data.length<21)return
     assert.equal(data.toString(),'zINSTREAM\0\0\0\0\x03abc\0\0\0\0')
     const response=responses.shift()
     socket.end(response?response+'\0':'')
   })
 })
 t.after(()=>{server.close()})
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
 const address=server.address()
 assert.ok(address&&typeof address==='object')
 const run=()=>scan(Buffer.from('abc'),'tcp://127.0.0.1:'+address.port)
 await run()
 await assert.rejects(run,InvalidInput)
 await assert.rejects(run,ServiceUnavailableException)
 await assert.rejects(run,ServiceUnavailableException)
})

test('managed scanner requires explicit configuration and an unambiguous clean response',async t=>{
 const saved={...process.env}
 t.after(()=>{process.env=saved})
 process.env.JANASETU_MODE='hosted'
 process.env.MEDIA_SCANNER='cloudmersive'
 delete process.env.CLAMD_URL
 delete process.env.CLOUDMERSIVE_API_KEY
 const bytes=Buffer.from('sample')
 await assert.rejects(scan(bytes),ServiceUnavailableException)
 process.env.CLOUDMERSIVE_API_KEY='fixture'
 const run=(response:Response)=>scan(bytes,undefined,async(url,init)=>{
   assert.equal(url,'https://api.cloudmersive.com/virus/scan/file')
   assert.equal(init?.redirect,'error')
   assert.equal(new Headers(init?.headers).get('Apikey'),'fixture')
   const file=(init?.body as FormData).get('inputFile') as File
   assert.equal(file.name,'upload.bin')
   assert.equal(await file.text(),'sample')
   return response
 })
 await run(Response.json({CleanResult:true,FoundViruses:null}))
 await assert.rejects(run(Response.json({CleanResult:false})),InvalidInput)
 for(const response of [new Response('',{status:429}),new Response('broken'),Response.json({CleanResult:'true'}),Response.json({CleanResult:true,FoundViruses:[{}]})]){
   await assert.rejects(run(response),ServiceUnavailableException)
 }
})
