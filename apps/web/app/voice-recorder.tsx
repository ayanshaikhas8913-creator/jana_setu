'use client'
import {useEnglish} from './shell'
import {useEffect,useRef,useState} from 'react'
import {decodeVoice,encodeVoice} from './voice'

type Props={disabled:boolean,onBusy:(busy:boolean)=>void,onChange:(value?:string)=>void}
export function VoiceRecorder({disabled,onBusy,onChange}:Props){
 const en=useEnglish()
 const [seconds,setSeconds]=useState<number>()
 const [status,setStatus]=useState('')
 const t=(a:string,b:string)=>en?a:b
 const cleanup=useRef<()=>void>(()=>{})
 useEffect(()=>()=>cleanup.current(),[])
 async function start(){
   if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){
     setStatus(t('Recording is unavailable here. Type the details instead.','यहाँ रिकॉर्डिंग उपलब्ध नहीं है। विवरण लिखें।'))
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
   onBusy(true);setStatus(t('Allow microphone access to start.','शुरू करने के लिए माइक्रोफ़ोन की अनुमति दें।'));setSeconds(-1)
   try{
     stream=await navigator.mediaDevices.getUserMedia({audio:true})
     if(cancelled){release();return}
     const recorder=new MediaRecorder(stream,{audioBitsPerSecond:64000})
     const parts:Blob[]=[]
     recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
     recorder.onerror=()=>{if(!cancelled){cancel();setStatus(t('Recording failed. Try again or type the details.','रिकॉर्डिंग नहीं हुई। फिर कोशिश करें या विवरण लिखें।'))}}
     recorder.onstop=async()=>{
       release()
       if(cancelled)return
       setSeconds(undefined);setStatus(t('Preparing recording…','रिकॉर्डिंग तैयार हो रही है…'))
       try{
         const bytes=await decodeVoice(await new Blob(parts,{type:recorder.mimeType}).arrayBuffer())
         if(cancelled)return
         const encoded=encodeVoice(bytes)
         onChange(encoded)
         setStatus('')
       }catch{if(!cancelled)setStatus(t('Try recording again or type the details.','फिर रिकॉर्ड करें या विवरण लिखें।'))}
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
     if(!cancelled){setSeconds(undefined);onBusy(false);setStatus(t('Allow microphone access in browser settings or type the details.','ब्राउज़र में माइक्रोफ़ोन की अनुमति दें या विवरण लिखें।'))}
   }
 }
 const stop=useRef(()=>{})
 function cancel(){
   cleanup.current()
   setSeconds(undefined);setStatus('');onBusy(false)
 }
 return <>
   {seconds===undefined?<button type="button" className="sample" disabled={disabled} onClick={start}>{(en?'Record voice complaint':'आवाज़ रिकॉर्ड करें')}</button>:<>
     {seconds>=0&&<button type="button" onClick={()=>stop.current()}>{en?'Stop recording':'रिकॉर्डिंग रोकें'} · {seconds}s / 60s</button>}
     <button type="button" className="sample" onClick={cancel}>{en?'Cancel recording':'रिकॉर्डिंग रद्द करें'}</button>
   </>}
   <span role="status">{status}</span>

 </>
}
