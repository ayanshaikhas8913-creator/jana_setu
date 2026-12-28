import {useEffect,useRef,useState} from 'react'
import {useEnglish} from './shell'
import L from 'leaflet'
import {post} from './client'
import 'leaflet/dist/leaflet.css'

export default function StreetMap({coords,onSelect}:{coords:string,onSelect:(value:string)=>void}){
 const en=useEnglish()
 const container=useRef<HTMLDivElement>(null)
 const map=useRef<L.Map|null>(null)
 const [failed,setFailed]=useState(false)
 const [coverage,setCoverage]=useState<'loading'|'ready'|'missing'>('loading')
 const bounds=useRef<L.LatLngBounds|null>(null)
 useEffect(()=>{
   const view=L.map(container.current!,{preferCanvas:true}).setView([22.711572,75.824463],13)
   map.current=view
   let moved=false
   view.on('movestart click',()=>{moved=true})
   post<{geometry:GeoJSON.Geometry}[]>('wards',{}).then(rows=>{
     if(map.current!==view)return
     const layer=L.geoJSON(rows.map(r=>r.geometry),{interactive:false,style:{color:'#067565',weight:2,fillOpacity:0.12}}).addTo(view)
     const area=layer.getBounds()
     if(!area.isValid())return setCoverage('missing')
     bounds.current=area
     if(!moved)view.fitBounds(area,{padding:[14,14],animate:false})
     setCoverage('ready')
   }).catch(()=>{if(map.current===view)setCoverage('missing')})
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
     referrerPolicy:'origin',
     maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
   }).on('tileerror',()=>setFailed(true)).addTo(view)
   view.on('click',({latlng})=>onSelect(latlng.lat.toFixed(6)+','+latlng.wrap().lng.toFixed(6)))
   const resize=new ResizeObserver(()=>view.invalidateSize())
   resize.observe(container.current!)
   return ()=>{resize.disconnect();view.remove();map.current=null}
 },[onSelect])
 useEffect(()=>{
   const view=map.current
   const parts=coords.split(',')
   const [lat,lng]=parts.map(Number)
   if(!view||parts.length!==2||parts.some(s=>!s.trim())||!(Math.abs(lat)<=85&&Math.abs(lng)<=180))return
   if(!view.getBounds().contains([lat,lng]))view.panTo([lat,lng],{animate:false})
   const marker=L.marker([lat,lng],{interactive:false,keyboard:false,icon:L.divIcon({
     className:'issue-marker',iconSize:[22,22],iconAnchor:[11,11]
   })}).addTo(view)
   return ()=>{marker.remove()}
 },[coords])
 return <div>
   <p>{coverage==='ready'?(en?'Tap inside the shaded area to place a pin.':'रंगीन क्षेत्र में पिन लगाएँ।'):coverage==='loading'?(en?'Loading wards…':'वार्ड लोड हो रहे हैं…'):(en?'Tap a point to check it.':'जगह जाँचने के लिए नक्शे पर चुनें।')}</p>
   <div ref={container} aria-label="Issue location map" style={{height:320,isolation:'isolate'}}/>
   {coverage==='ready'&&<button type="button" onClick={()=>map.current?.fitBounds(bounds.current!,{padding:[14,14]})}>{en?'Show pilot wards':'पायलट वार्ड दिखाएँ'}</button>}
   {failed&&<small role="status">{en?'Map incomplete. You can enter coordinates below.':'नक्शा अधूरा है। नीचे निर्देशांक भर सकते हैं।'}</small>}
 </div>
}
