import {createConnection} from 'node:net'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,writeFile,rm,rmdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {ServiceUnavailableException} from '@nestjs/common'
import {InvalidInput} from '../../packages/modules/intake'

async function defender(bytes:Buffer){
 const folder=await mkdtemp(join(tmpdir(),'janasetu-'))
 const path=join(folder,'upload.bin')
 try{
   await writeFile(path,bytes,{flag:'wx',mode:0o600})
   const scanner=join(process.env.ProgramFiles!,'Windows Defender','MpCmdRun.exe')
   const {stdout}=await promisify(execFile)(scanner,['-Scan','-ScanType','3','-File',path,'-DisableRemediation'],
     {timeout:20000,windowsHide:true})
   if(!stdout.includes('found no threats'))throw new Error('Unconfirmed scan')
 }catch{
   throw new ServiceUnavailableException('Upload scanner unavailable')
 }finally{
   await rm(path,{force:true})
   await rmdir(folder)
 }
}

// ClamAV INSTREAM uses length-prefixed chunks and a zero-length terminator.
export async function scan(bytes:Buffer,endpoint=process.env.CLAMD_URL){
 if(!endpoint&&process.env.JANASETU_MODE==='hosted')throw new ServiceUnavailableException('Hosted uploads require ClamAV')
 if(!endpoint&&process.env.MEDIA_SCANNER==='defender')return defender(bytes)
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
