import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:net'
import {scan} from '../apps/api/scan'
import {InvalidInput} from '../packages/modules/intake'
import {ServiceUnavailableException} from '@nestjs/common'

test('ClamAV framing, detection and unavailable scanner',async t=>{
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
