'use client'
import {useEnglish} from './shell'
import {useState,useEffect} from 'react'
import {post,type MediaMode} from './client'

export function useMediaMode(){
 const [mode,setMode]=useState<MediaMode>('disabled')
 useEffect(()=>{post<{media:MediaMode}>('capabilities',{}).then(data=>setMode(data.media||'disabled')).catch(()=>{})},[])
 return mode
}

export function MediaNotice({mode}:{mode:MediaMode}){
 const en=useEnglish()
 if(mode==='cloudmersive')return <p>{en?'Cloudmersive scans files for malware. Use samples only, or skip attachments to avoid this transfer.':'फ़ाइलें जाँच के लिए Cloudmersive को भेजी जाएँगी। केवल नमूना फ़ाइलें चुनें या यह चरण छोड़ दें।'}</p>
 if(mode==='demo')return <p>Local demo without malware scanning. Use trusted sample files only.</p>
 return null
}

export function ClipInput({onChange,disabled,onBusy}:{onChange:(clip?:string)=>void,disabled:boolean,onBusy:(value:boolean)=>void}){
 const en=useEnglish()
 const [status,setStatus]=useState('')
 return <><label>{en?'Voice note or video · up to 3 MB and 60 seconds':'आवाज़ या वीडियो · अधिकतम 3 MB और 60 सेकंड'}
  <input type="file" accept=".mp3,.wav,.ogg,.webm,.mp4,.m4a" disabled={disabled} onChange={e=>{
    const file=e.target.files?.[0]
    e.target.value=''
    onChange()
    if(!file){setStatus('');return}
    if(file.size>3000000||file.size<32){setStatus('Choose a smaller valid clip.');return}
    const reader=new FileReader()
    onBusy(true)
    reader.onloadend=()=>onBusy(false)
    setStatus('Reading…')
    reader.onload=()=>{onChange(String(reader.result).split(',')[1]);setStatus('Attached for staff review.')}
    reader.onerror=()=>setStatus('Could not load clip.')
    reader.readAsDataURL(file)
  }}/>
  <span role="status">{status}</span>
 </label>
 {status==='Attached for staff review.'&&<button type="button" className="sample" disabled={disabled} onClick={()=>{onChange();setStatus('')}}>Remove recording</button>}
 </>
}
export function Player({id,code}:{id:string,code:string}){
 const [src,setSrc]=useState('')
 const [error,setError]=useState('')
 if(src)return src.startsWith('data:video')?<video controls width="100%" src={src}/>:<audio style={{maxWidth:'100%'}} controls src={src}/>
 return <><button className="sample" onClick={async()=>{
   try{
     const media=await post<{mime:string,content:string}>('staff/media',{code,id})
     setSrc('data:'+media.mime+';base64,'+media.content)
   }catch{setError('Unable to open attachment.')}
 }}>Open voice or video attachment</button>{error}</>
}
