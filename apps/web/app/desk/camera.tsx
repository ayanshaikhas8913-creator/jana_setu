'use client'
import {useEffect,useRef,useState} from 'react'
import {post} from '../client'
import {preview} from '../photo'
import type {Summary} from '../../../../packages/contracts/work'

export function Camera({item,onPhoto,disabled}:{item:Summary,onPhoto:(photo:string,id:string)=>void,disabled:boolean}){
 const player=useRef<HTMLVideoElement>(null)
 const stream=useRef<MediaStream|null>(null)
 const alive=useRef(false)
 const [status,setStatus]=useState('')
 const [busy,setBusy]=useState(false)
 const [id,setId]=useState('')
 function stop(){
   stream.current?.getTracks().forEach(track=>track.stop())
   stream.current=null
   if(player.current)player.current.srcObject=null
 }
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false;stop()}},[])
 async function start(){
   setBusy(true)
   try{
     const {spatial}=await post<{spatial:boolean}>('capabilities',{})
     let location
     if(spatial){
       const p=await new Promise<GeolocationPosition>((ok,fail)=>navigator.geolocation.getCurrentPosition(ok,fail,{enableHighAccuracy:true,maximumAge:0,timeout:15000}))
       location={lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,timestamp:Math.floor(p.timestamp)}
     }
     const ticket=await post<{id:string,location:string}>('staff/capture',{code:item.code,version:item.version,location})
     if(!alive.current)return
     stream.current=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
     if(!player.current||!alive.current){stop();return}
     player.current.srcObject=stream.current
     await player.current.play()
     setId(ticket.id)
     setStatus(ticket.location+' · Submit within five minutes.')
   }catch{stop();setStatus('Camera or location unavailable. Retry or use the gallery.')}
   finally{setBusy(false)}
 }
 async function capture(){
   const el=player.current
   if(!el?.videoWidth)return
   setBusy(true)
   try{
     const canvas=document.createElement('canvas')
     const scale=Math.min(1,800/Math.max(el.videoWidth,el.videoHeight))
     canvas.width=el.videoWidth*scale
     canvas.height=el.videoHeight*scale
     canvas.getContext('2d')!.drawImage(el,0,0,canvas.width,canvas.height)
     const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9))
     if(!blob)throw Error()
     onPhoto(await preview(new File([blob],'capture.jpg',{type:'image/jpeg'})),id)
   }catch{setStatus('Photo not usable. Try better lighting.')}
   finally{stop();setId('');setBusy(false)}
 }
 return <div>
   <p>Camera capture checks location first when municipal GPS is enabled. Only distance and accuracy are saved.</p>
   <video hidden={!id} ref={player} muted playsInline width="100%"/>
   <span role="status">{status}</span>
   {!id?<button type="button" disabled={disabled||busy} onClick={start}>Open camera</button>:<>
     <button type="button" disabled={disabled||busy} onClick={capture}>Take photo</button>
     <button type="button" className="sample" disabled={busy} onClick={()=>{stop();setId('');setStatus('')}}>Close camera</button>
   </>}
 </div>
}
