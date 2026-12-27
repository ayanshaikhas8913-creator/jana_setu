import boundaries from '../../../data/indore-pilot/wards.geojson'
import {useEnglish} from './shell'
const points=boundaries.features.flatMap(f=>f.geometry.coordinates.flat(2))
const west=Math.min(...points.map(p=>p[0]))
const north=Math.max(...points.map(p=>p[1]))
const x=(lon:number)=>10+(lon-west)*9200
const y=(lat:number)=>10+(north-lat)*10000
const width=Math.max(...points.map(p=>x(p[0])))+10
const height=Math.max(...points.map(p=>y(p[1])))+10
const wards=boundaries.features.map(({properties,geometry})=>({
 name:properties.name,path:geometry.coordinates.flat().map(ring=>'M'+ring.map(([lng,lat])=>x(lng).toFixed(2)+' '+y(lat).toFixed(2)).join('L')+'Z').join('')
}))
type Props={count?:(name:string)=>number,selected?:string,choose?:(name:string)=>void,point?:[number,number]}
export function Wards({count,selected,choose,point}:Props){
 const english=useEnglish()
 const max=Math.max(1,...wards.map(w=>count?.(w.name)||0))
 return <div className="wardMap">
   <svg viewBox={'0 0 '+width+' '+height} role="img" aria-label={english?'Indore pilot ward map':'इंदौर के पायलट वार्ड'}>
     {wards.map(({name,path})=><path key={name} d={path} fill="currentColor" fillRule="evenodd" fillOpacity={selected===name?1:selected?0.15:0.17+0.8*(count?.(name)??0)/max} stroke="var(--card)" strokeWidth={2} onClick={()=>choose?.(selected===name?'':name)} style={{cursor:choose?'pointer':'default'}}><title>{name}</title></path>)}
     {point&&<circle cx={x(point[0])} cy={y(point[1])} r="8" fill="#ad3a13" stroke="white" strokeWidth="3"/>}
   </svg>
   {count&&<div><h3>{english?'Open cases by ward':'वार्ड के अनुसार खुले मामले'}</h3>
   {wards.map(({name})=>{
     const n=count(name)
     const label=<><i style={{opacity:.17+.8*n/max}}/>{name}<strong>{n}</strong></>
     return choose?<button key={name} aria-pressed={selected===name} onClick={()=>choose(selected===name?'':name)}>{label}</button>:<div className="wardRow" key={name}>{label}</div>
   })}</div>}
 </div>
}
