'use client'
import {useEnglish} from './shell'
import {useEffect,useRef,useState} from 'react'
import {decodeVoice,encodeVoice} from './voice'

type Props={disabled:boolean,onBusy:(busy:boolean)=>void,onChange:(value?:string)=>void}
export function VoiceRecorder({disabled,onBusy,onChange}:Props){
 const en=useEnglish()
 const [seconds,setSeconds]=useState<number>()
 const [status,setStatus]=useState('')
 const [preview,setPreview]=useState('')
 const cleanup=useRef<()=>void>(()=>{})
 useEffect(()=>()=>cleanup.current(),[])
 async function start(){
   if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){
     setStatus('Microphone recording requires a supported browser on HTTPS or localhost. Type the description instead.')
     return
   }
   let cancelled=false
   let stream:MediaStream|undefined
   let timer:number|undefined
   function release(){
     window.clearInterval(timer)
     stream?.getTracks().forEach(t=>t.stop())
   }
   cleanup.current=()=>{cancelled=true;release()}
   onBusy(true);setStatus('Waiting for microphone permission…');setSeconds(-1)
   try{
     stream=await navigator.mediaDevices.getUserMedia({audio:true})
     if(cancelled){release();return}
     const recorder=new MediaRecorder(stream,{audioBitsPerSecond:64000})
     const parts:Blob[]=[]
     recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
     recorder.onerror=()=>{if(!cancelled){cancel();setStatus('Recording failed. Type the description instead.')}}
     recorder.onstop=async()=>{
       release()
       if(cancelled)return
       setSeconds(undefined);setStatus('Preparing recording…')
       try{
         const bytes=await decodeVoice(await new Blob(parts,{type:recorder.mimeType}).arrayBuffer())
         if(cancelled)return
         const encoded=encodeVoice(bytes)
         setPreview('data:audio/wav;base64,'+encoded)
         onChange(encoded)
         setStatus('Recording ready. Review before sending.')
       }catch{if(!cancelled)setStatus('Could not read the recording. Try again or type a description.')}
       finally{if(!cancelled)onBusy(false)}
     }
     recorder.start()
     const began=performance.now()
     setSeconds(0);setStatus('')
     timer=window.setInterval(()=>{
       const elapsed=Math.floor((performance.now()-began)/1000)
       setSeconds(elapsed)
       if(elapsed>=59&&recorder.state==='recording')recorder.stop()
     },250)
     stop.current=()=>{if(recorder.state==='recording')recorder.stop()}
   }catch{
     release()
     if(!cancelled){setSeconds(undefined);onBusy(false);setStatus('Microphone unavailable. Check permission or choose a file.')}
   }
 }
 const stop=useRef(()=>{})
 function cancel(){
   cleanup.current()
   setSeconds(undefined);setStatus('');onBusy(false)
 }
 return <>
   {seconds===undefined?<button type="button" className="sample" disabled={disabled} onClick={start}>{preview?(en?'Record again':'फिर से रिकॉर्ड करें'):(en?'Record voice complaint':'आवाज़ रिकॉर्ड करें')}</button>:<>
     {seconds>=0&&<button type="button" onClick={()=>stop.current()}>{en?'Stop recording':'रिकॉर्डिंग रोकें'} · {seconds}s / 60s</button>}
     <button type="button" className="sample" onClick={cancel}>{en?'Cancel recording':'रिकॉर्डिंग रद्द करें'}</button>
   </>}
   <span role="status">{status}</span>
   {preview&&<><audio controls aria-label="Voice complaint playback" style={{maxWidth:'100%'}} src={preview}/>
     <button type="button" className="sample" disabled={disabled} onClick={()=>{setPreview('');setStatus('');onChange()}}>{en?'Remove recording':'रिकॉर्डिंग हटाएँ'}</button></>}
 </>
}
