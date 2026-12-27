import {Camera,Mic,Video,SquarePen} from 'lucide-react'
import {useEnglish} from './shell'

export const methods=[
 ['voice',Mic,'Voice note','आवाज़','Record a message','संदेश रिकॉर्ड करें'],
 ['photo',Camera,'Photo','फ़ोटो','Add a picture','तस्वीर जोड़ें'],
 ['video',Video,'Video','वीडियो','Upload a clip','वीडियो जोड़ें'],
 ['text',SquarePen,'Text','विवरण','Type the details','लिखकर बताएं']
] as const

export function Methods({selected,pick,disabled,available}:{selected?:string,pick?:(name:string)=>void,disabled?:boolean,available?:(name:string)=>boolean}){
 const en=useEnglish()
 return <div className="methods">{methods.map(([id,Icon,name,hi,sub,hsub])=>{
   const content=<><Icon size={24}/><strong>{en?name:hi}</strong><span>{en?sub:hsub}</span></>
   return pick?<button key={id} type="button" className={id} disabled={disabled||available&&!available(id)} aria-pressed={id===selected} onClick={()=>pick(id)}>{content}</button>:
   <a key={id} className={id} href={'/report?method='+id}>{content}</a>
 })}</div>
}
