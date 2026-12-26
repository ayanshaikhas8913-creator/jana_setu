import {createHash} from 'node:crypto'
import {createWriteStream,createReadStream} from 'node:fs'
import {mkdir,rename,stat} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'

async function download(name,revision,vision=false){
 const repo='Xenova/'+name
 const root='.local/ai/models/'+repo+'/'
 await mkdir(root+'onnx',{recursive:true})
 const meta=await fetch('https://huggingface.co/api/models/'+repo+'/revision/'+revision+'?blobs=true')
 if(!meta.ok)throw Error(repo+' metadata '+meta.status)
 const {siblings}=await meta.json()
 const speech=name==='whisper-base'
 const files=speech?['onnx/decoder_model_merged_quantized.onnx','onnx/encoder_model_quantized.onnx','generation_config.json']:['onnx/model_quantized.onnx']
 files.push('config.json','tokenizer.json','tokenizer_config.json')
 if(vision||speech)files.push('preprocessor_config.json')
 for(const file of files){
   const entry=siblings.find(item=>item.rfilename===file)
   const path=root+file
   async function valid(p){
     if((await stat(p).catch(()=>null))?.size!==entry.size)return false
     const digest=createHash(entry.lfs?'sha256':'sha1')
     if(!entry.lfs)digest.update('blob '+entry.size+'\0')
     for await(const chunk of createReadStream(p))digest.update(chunk)
     return digest.digest('hex')===(entry.lfs?.sha256??entry.blobId)
   }
   if(await valid(path))continue
   const size=(await stat(path+'.part').catch(()=>null))?.size
   const offset=size&&size<entry.size?size:0
   const headers=offset?{Range:'bytes='+offset+'-'}:{}
   const response=await fetch('https://huggingface.co/'+repo+'/resolve/'+revision+'/'+file,{headers})
   const append=response.status===206&&response.headers.get('content-range')?.startsWith('bytes '+offset+'-')
   if(!append&&response.status!==200)throw Error(file+' '+response.status)
   await pipeline(response.body,createWriteStream(path+'.part',{flags:append?'a':'w'}))
   if(!await valid(path+'.part'))throw Error('Integrity check failed for '+file)
   await rename(path+'.part',path)
   console.log(name,file,entry.size)
 }
}
if(process.argv.includes('--speech'))await download('whisper-base','64da57285918e20ea79ea5c88eed7197933abaa8')
else await Promise.all([
 download('multilingual-e5-small','761b726dd34fb83930e26aab4e9ac3899aa1fa78'),
 download('clip-vit-base-patch32','6b7c523703ae26e39be4b03774966f8571c7f523',true)
])
