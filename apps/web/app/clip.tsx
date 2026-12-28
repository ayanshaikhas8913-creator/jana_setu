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
 if(mode==='external')return <p>{en?'An external service checks attachments for safety. Use sample files without personal details.':'फ़ाइलें जाँच के लिए बाहरी सेवा को भेजी जाएँगी। केवल नमूना फ़ाइलें चुनें या यह चरण छोड़ दें।'}</p>
 if(mode==='demo')return <p>{en?'Use trusted samples only. Files are not scanned.':'केवल भरोसेमंद नमूने चुनें। फ़ाइल की जाँच नहीं होगी।'}</p>
 return null
}

export function ClipInput({onChange,disabled,onBusy,kind}:{onChange:(clip?:string)=>void,disabled:boolean,onBusy:(value:boolean)=>void,kind?:'voice'|'video'}){
 const en=useEnglish()
 const [status,setStatus]=useState('')
 const title=kind==='voice'?(en?'Upload audio':'ऑडियो जोड़ें'):kind==='video'?(en?'Upload video':'वीडियो जोड़ें'):(en?'Voice note or video':'आवाज़ या वीडियो')
 const attached=en?'Attached for staff review.':'कर्मचारी की समीक्षा के लिए जोड़ा गया।'
 return <><label>{title} · {en?'up to 3 MB and 60 seconds':'अधिकतम 3 MB और 60 सेकंड'}
  <input type="file" accept={kind==='voice'?'audio/mpeg,audio/wav,audio/ogg,audio/webm,audio/mp4,.m4a':kind==='video'?'video/mp4,video/webm':'.mp3,.wav,.ogg,.webm,.mp4,.m4a'} disabled={disabled} onChange={e=>{
    const file=e.target.files?.[0]
    e.target.value=''
    if(!file)return
    if(file.size>3000000||file.size<32||kind&&file.type&&!file.type.startsWith(kind==='voice'?'audio/':'video/')){
      setStatus(en?'Check the file type and size.':'फ़ाइल का प्रकार और आकार जाँचें।');return
    }
    const reader=new FileReader()
    onBusy(true)
    setStatus(en?'Reading…':'फ़ाइल खुल रही है…')
    reader.onload=()=>{onChange(String(reader.result).split(',')[1]);setStatus(attached)}
    reader.onerror=()=>setStatus(en?'Could not load clip.':'फ़ाइल नहीं खुली।')
    reader.onloadend=()=>onBusy(false)
    reader.readAsDataURL(file)
  }}/>
  <span role="status">{status}</span>
 </label>
 {!kind&&status===attached&&<button type="button" className="sample" disabled={disabled} onClick={()=>{onChange();setStatus('')}}>Remove recording</button>}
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
