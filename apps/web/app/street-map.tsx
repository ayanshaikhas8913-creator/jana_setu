import {useEffect,useRef,useState} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export default function StreetMap({coords,onSelect}:{coords:string,onSelect:(value:string)=>void}){
 const container=useRef<HTMLDivElement>(null)
 const map=useRef<L.Map|null>(null)
 const [failed,setFailed]=useState(false)
 useEffect(()=>{
   const view=L.map(container.current!).setView([22.96,76.05],13)
   map.current=view
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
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
   view.panTo([lat,lng],{animate:false})
   const marker=L.circleMarker([lat,lng],{radius:8,color:'#065f56',fillOpacity:0.8}).addTo(view)
   return ()=>{marker.remove()}
 },[coords])
 return <section>
   <p>Tap the issue location, then select Find ward.</p>
   <div ref={container} aria-label="Issue location map" style={{height:280,isolation:'isolate'}}/>
   {failed&&<small role="status">Some map tiles could not load. Enter coordinates above.</small>}
 </section>
}
