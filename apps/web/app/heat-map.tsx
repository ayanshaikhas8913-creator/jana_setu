import {useEffect,useRef,useState} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import boundaries from '../../../data/indore-pilot/wards.geojson'
import {useEnglish} from './shell'
import {post} from './client'

type Cell={ward:string,lat:number,lng:number,weight:number}
const wards=boundaries.features.map(f=>f.properties)
const coverage=L.latLngBounds(boundaries.features.flatMap(f=>f.geometry.coordinates.flat(2).map(([lng,lat])=>L.latLng(lat,lng))))

// Accumulate overlapping kernels before colouring them so drawing order
// never decides which neighbourhood looks busiest.
function paint(map:L.Map,canvas:HTMLCanvasElement,points:Cell[]){
 const {x:w,y:h}=map.getSize()
 if(!w||!h)return
 L.DomUtil.setPosition(canvas,map.containerPointToLayerPoint([0,0]))
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 if(!ctx)return
 const peak=Math.max(1,...points.map(p=>p.weight))
 const radius=Math.min(90,Math.max(28,25*2**(map.getZoom()-12)))
 ctx.globalCompositeOperation='lighter'
 for(const point of points){
   const {x,y}=map.latLngToContainerPoint([point.lat,point.lng])
   const gradient=ctx.createRadialGradient(x,y,0,x,y,radius)
   gradient.addColorStop(0,'rgba(0,0,0,'+Math.sqrt(point.weight/peak)+')')
   gradient.addColorStop(1,'transparent')
   ctx.fillStyle=gradient
   ctx.fillRect(x-radius,y-radius,2*radius,2*radius)
 }
 const image=ctx.getImageData(0,0,w,h)
 const colors=[[18,166,154],[31,190,95],[252,214,46],[251,125,35],[210,31,56]]
 for(let i=0;i<image.data.length;i+=4){
   const alpha=image.data[i+3]
   if(!alpha)continue
   const level=Math.min(3.999,alpha/55)
   const index=Math.floor(level)
   for(let j=0;j<3;j++)image.data[i+j]=colors[index][j]+(colors[index+1][j]-colors[index][j])*(level-index)
   image.data[i+3]=Math.min(212,alpha*2)
 }
 ctx.putImageData(image,0,0)
}

export default function HeatMap({counts}:{counts:Record<string,number>}){
 const en=useEnglish()
 const node=useRef<HTMLDivElement>(null)
 const map=useRef<L.Map|null>(null)
 const [selected,select]=useState('')
 const [offline,setOffline]=useState(false)
 const [cells,setCells]=useState<Cell[]>([])
 useEffect(()=>{
   let active=true
   post<Cell[]>('heatmap',{}).then(points=>{if(active)setCells(points)}).catch(()=>{})
   return ()=>{active=false}
 },[counts])
 useEffect(()=>{
   const view=L.map(node.current!,{zoomSnap:0.25,scrollWheelZoom:false,minZoom:11,maxZoom:16,zoomControl:false})
   map.current=view
   L.control.zoom({position:'topright'}).addTo(view)
   view.fitBounds(coverage,{padding:[12,12],animate:false})
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
     referrerPolicy:'origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
   }).on('tileerror',()=>setOffline(true)).addTo(view)
   const observer=new ResizeObserver(()=>{
     const zoom=view.getBoundsZoom(coverage,false,L.point(24,24))
     view.invalidateSize()
     if(view.getZoom()===zoom)view.fitBounds(coverage,{padding:[12,12],animate:false})
   })
   observer.observe(node.current!)
   return ()=>{observer.disconnect();view.remove();map.current=null}
 },[])
 useEffect(()=>{
   const view=map.current!
   const layer=L.layerGroup().addTo(view)
   const canvas=L.DomUtil.create('canvas','densityCanvas leaflet-zoom-hide',view.getPanes().overlayPane)
   const points:Cell[]=[]
   for(const {name,center} of wards){
     const total=counts[name]||0
     if(!total)continue
     const nearby=cells.filter(c=>c.ward===name)
     const remainder=total-nearby.reduce((n,c)=>n+c.weight,0)
     if(remainder>=0)points.push(...nearby)
     if(remainder!==0)points.push({ward:name,lat:center[0],lng:center[1],weight:remainder>0?remainder:total})
   }
   const redraw=()=>paint(view,canvas,points)
   redraw()
   view.on('moveend resize',redraw)
   for(const f of boundaries.features){
     const {center,name}=f.properties
     const total=counts[name]||0
     if(offline)L.polygon(f.geometry.coordinates.map(poly=>poly.map(ring=>ring.map(([lng,lat])=>L.latLng(lat,lng)))),
       {color:'#78948f',weight:1,fill:false,interactive:false}).addTo(layer)
     if(!total&&selected!==name)continue
     const label=name+' · '+total+(en?' open':' खुले मामले')
     const marker=L.marker(center,{title:label,icon:L.divIcon({className:'heatCount'+(selected===name?' picked':''),html:String(total),iconSize:[26,26]})})
       .addTo(layer).on('click',()=>focus(name===selected?'':name))
     marker.getElement()?.setAttribute('aria-label',label)
     if(name===selected)marker.bindTooltip(name,{permanent:true,direction:'top',offset:[0,-12]})
   }
   return ()=>{view.off('moveend resize',redraw);canvas.remove();layer.remove()}
 },[cells,counts,offline,selected,en])
 function focus(name:string){
   select(name)
   const ward=wards.find(w=>w.name===name)
   if(ward)map.current?.setView(ward.center,14,{animate:false})
   else map.current?.fitBounds(coverage,{padding:[12,12],animate:false})
 }
 return <>
   <div className="heatTools">
     <select aria-label={en?'Zoom to ward':'वार्ड चुनें'} value={selected} onChange={e=>focus(e.target.value)}>
       <option value="">{en?'All wards':'सभी वार्ड'}</option>
       {wards.map(({name})=><option key={name} value={name}>{name} · {counts[name]||0}</option>)}
     </select>
     <span aria-live="polite">{selected?(counts[selected]||0):Object.values(counts).reduce((n,c)=>n+c,0)} {en?'open cases':'खुले मामले'}</span>
   </div>
   <div ref={node} className="complaintHeat" role="region" aria-label={en?'Open complaint density in Indore':'इंदौर में खुली शिकायतों का घनत्व'}/>
   <div className="heatKey"><span>{en?'Lower':'कम'}</span><i/><span>{en?'Higher':'अधिक'}</span>
     <span>{en?'Approximate density':'अनुमानित घनत्व'}</span></div>
   <small>{en?'Numbers show open cases by ward. Sparse or unlocated cases are grouped at ward level.':'संख्या वार्ड के खुले मामले दिखाती है। कम या बिना स्थान वाले मामले वार्ड के स्तर पर दिखते हैं।'}</small>
   {offline&&<small>{en?'Street tiles unavailable. Showing coverage outlines.':'सड़क का नक्शा उपलब्ध नहीं है। वार्ड सीमाएँ दिखाई गई हैं।'}</small>}
 </>
}
