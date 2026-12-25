import {createConnection} from 'node:net'
import {ServiceUnavailableException} from '@nestjs/common'
import {InvalidInput} from '../../packages/modules/intake'

// ClamAV INSTREAM uses length-prefixed chunks and a zero-length terminator.
export async function scan(bytes:Buffer,endpoint=process.env.CLAMD_URL){
 if(!endpoint)return
 const {hostname,port}=new URL(endpoint)
 const reply=await new Promise<string>((resolve,reject)=>{
   const socket=createConnection(Number(port),hostname)
   const timer=setTimeout(()=>socket.destroy(Error('Timeout')),15000)
   let result=''
   socket.on('connect',()=>{
     const length=Buffer.alloc(4)
     length.writeUInt32BE(bytes.length)
     socket.write('zINSTREAM\0')
     socket.write(length)
     socket.write(bytes)
     socket.write(Buffer.alloc(4))
   })
   socket.on('data',chunk=>{
     result+=chunk.toString()
     if(result.length>4096)socket.destroy(Error('Invalid response'))
     else if(result.includes('\0')){
       resolve(result.split('\0')[0])
       socket.destroy()
     }
   })
   socket.on('error',reject)
   socket.on('close',()=>{clearTimeout(timer);reject(Error('Disconnected'))})
 }).catch(()=>{throw new ServiceUnavailableException('Upload scanner unavailable')})
 if(reply.endsWith(' FOUND'))throw new InvalidInput()
 if(reply!=='stream: OK')throw new ServiceUnavailableException('Upload scan incomplete')
}
