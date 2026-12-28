'use client'
import {usePathname} from 'next/navigation'
import {createContext,useContext,useEffect,useState} from 'react'
import {House,ChartNoAxesCombined,ClipboardList,FilePenLine,Landmark,Languages,MapPin,Moon,Sun,Download} from 'lucide-react'

const Language=createContext(true)
export const useEnglish=()=>useContext(Language)
const links=[
 ['/',House,'Home','Home','होम'],
 ['/report',FilePenLine,'Report issue','Report','शिकायत'],
 ['/reports',ClipboardList,'My reports','My reports','मेरी रिपोर्ट'],
 ['/overview',ChartNoAxesCombined,'City overview','Overview','शहर'],
 ['/desk',Landmark,'Staff login','Staff','स्टाफ']
] as const
export function Shell({children}:{children:React.ReactNode}){
 const path=usePathname()
 const [dark,theme]=useState(false)
 const [english,language]=useState(true)
 const [install,setInstall]=useState<Event&{prompt:()=>Promise<void>}>()
 useEffect(()=>{
   try{theme(localStorage.getItem('theme')==='dark');language(localStorage.getItem('lang')!=='hi')}catch{}
   function ready(e:Event){e.preventDefault();setInstall(e as Event&{prompt:()=>Promise<void>})}
   window.addEventListener('beforeinstallprompt',ready)
   if('serviceWorker' in navigator)void navigator.serviceWorker.register('/alerts.js').catch(()=>{})
   return ()=>window.removeEventListener('beforeinstallprompt',ready)
 },[])
 function save(key:string,value:string){try{localStorage.setItem(key,value)}catch{}}
 return <Language.Provider value={english}><div className="shell" data-path={path} data-theme={dark?'dark':'light'} lang={english||path==='/desk'?'en':'hi'}>
   <a href="#content" className="skip">Skip to content</a>
   <header><div className="wrap top">
     <a className="brand" href="/"><img src="/icon.svg?v=bridge" width="42" height="42" alt=""/><span className="wordmark">Jana<span>Setu</span><small>{english?'Indore civic services':'इंदौर नागरिक सेवा'}</small></span></a>
     <nav aria-label="Main">{links.map(([href,Icon,title,short,hi])=><a key={href} href={href} aria-current={(path===href||path==='/track'&&href==='/reports')?'page':undefined}><Icon size={18}/><span className="wide">{english?title:hi}</span><span className="compact">{english?short:hi}</span></a>)}</nav>
     <div className="tools">
       {path!=='/desk'&&<button className="lang" aria-label={english?'Switch to Hindi':'Switch to English'} onClick={()=>{save('lang',english?'hi':'en');language(!english)}}><Languages size={18}/>{english?'हिन्दी':'English'}</button>}
       <button className="theme" aria-label={dark?'Switch to light mode':'Switch to dark mode'} onClick={()=>{
         const next=dark?'light':'dark'
         document.documentElement.dataset.theme=next
         save('theme',next)
         theme(!dark)
       }}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button>
       <a className="staffAccess" href="/desk"><Landmark size={17}/>{english?'Staff login':'स्टाफ लॉगिन'}</a>
     </div>
   </div></header>
   <main id="content" className="wrap" tabIndex={-1}>{children}</main>
   <footer><div className="wrap foot"><span><MapPin size={16}/>{english?'Indore pilot':'इंदौर पायलट'} <i/> Sirpur · Chandan Nagar · Kalani Nagar</span>
    {install&&<button className="install" onClick={()=>{void install.prompt();setInstall(undefined)}}><Download size={16}/>Install app</button>}
    <span>{english?'Demo only · No official complaints are filed':'सिर्फ़ डेमो · कोई आधिकारिक शिकायत दर्ज नहीं होगी'}</span></div></footer>
 </div></Language.Provider>
}
