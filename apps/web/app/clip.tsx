'use client'
import {useState} from 'react'
import {post} from './client'

export function ClipInput({onChange,disabled}:{onChange:(clip?:string)=>void,disabled:boolean}){
 const [status,setStatus]=useState('')
 return <label>Voice note or video · up to 3 MB and 60 seconds
  <input type="file" accept=".mp3,.wav,.ogg,.webm,.mp4,.m4a" disabled={disabled} onChange={e=>{
    const file=e.target.files?.[0]
    onChange()
    if(!file){setStatus('');return}
    if(file.size>3000000||file.size<32){setStatus('Choose a smaller valid clip.');return}
    const reader=new FileReader()
    setStatus('Reading…')
    reader.onload=()=>{onChange(String(reader.result).split(',')[1]);setStatus('Attached for staff review.')}
    reader.onerror=()=>setStatus('Could not load clip.')
    reader.readAsDataURL(file)
  }}/>
  <span role="status">{status}</span>
 </label>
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
