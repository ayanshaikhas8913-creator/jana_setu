'use client'
import {useEffect,useState} from 'react'
import {ArrowRight,ClipboardCheck,MapPin,ClipboardList,MessageCircle,ShieldCheck,Route,FilePenLine,Clock3,CircleCheck} from 'lucide-react'
import {Methods} from './methods'
import {useEnglish} from './shell'
import {post} from './client'
import {Wards} from './wards'
import {indoreWards} from '../../../packages/contracts/intake'

type Row={ward:string,total:number,resolved:number,reports:number}
export default function Home(){
 const en=useEnglish()
 const t=(a:string,b:string)=>en?a:b
 const [data,setData]=useState<Row[]>()
 const [error,setError]=useState(false)
 const [ward,choose]=useState('')
 useEffect(()=>{
   let active=true
   post<Row[]>('overview',{}).then(rows=>{if(active)setData(rows)}).catch(()=>{if(active)setError(true)})
   return ()=>{active=false}
 },[])
 const sum=(key:'total'|'reports'|'resolved',name='')=>data?.reduce((n,r)=>n+(!name||r.ward===name?r[key]:0),0)??0
 const open=(w='')=>sum('total',w)-sum('resolved',w)
 const stats=[
   [ClipboardList,t('Reports received','दर्ज रिपोर्ट'),sum('reports')],
   [Clock3,t('Open cases','खुले मामले'),open()],
   [CircleCheck,t('Cases resolved','हल हुए मामले'),sum('resolved')],
   [MapPin,t('Pilot wards','पायलट वार्ड'),indoreWards.length]
 ] as const
 return <div className="landing">
   <section className="banner">
     <img className="cityPhoto" width={1840} height={855} src="/rajwada.webp" fetchPriority="high" alt=""/>
     <div className="wrap">
       <div className="place"><MapPin size={17}/>{t('Indore, Madhya Pradesh','इंदौर, मध्य प्रदेश')}<i/>{t('Pilot','पायलट')}</div>
       <h1>{t('See an issue?','समस्या दिखी?')}<br/><em>{t('Report it in Indore.','इंदौर में रिपोर्ट करें।')}</em></h1>
       <p>{t('From a broken streetlight to a missed garbage pickup, report it here and follow the repair from start to finish.','खराब स्ट्रीट लाइट से लेकर कचरे तक, यहाँ समस्या दर्ज करें और काम की प्रगति देखें।')}</p>
       <div className="heroActions"><a className="button" href="/report"><FilePenLine size={19}/>{t('Report an issue','शिकायत दर्ज करें')}<ArrowRight size={18}/></a>
       <a href="/reports" className="button secondary"><Route size={19}/>{t('Track my reports','मेरी रिपोर्ट देखें')}</a></div>
       <div className="pilotNote"><ShieldCheck size={16}/>{t('No login needed. Counts include sample reports. Use fictional details.','लॉगिन ज़रूरी नहीं। आँकड़ों में नमूना रिपोर्ट भी हैं। केवल काल्पनिक जानकारी दें।')}</div>
     </div>
   </section>
   <div className="wrap landingContent">
     <div className="numbers">{stats.map(([Icon,label,value],i)=><div key={label}><Icon size={22}/><div><strong>{data||i===3?value.toLocaleString('en-IN'):'—'}</strong>{label}</div></div>)}</div>
     <div className="homePanels">
       <section className="surface"><h2>{t('How would you like to report?','कैसे रिपोर्ट करना चाहेंगे?')}</h2>
         <p>{t('Start with one option and add more details as you go.','एक विकल्प चुनें। बाद में और जानकारी जोड़ सकते हैं।')}</p>
         <Methods/>
         <div className="channel"><MessageCircle size={19}/>WhatsApp <span>{t('Coming soon','जल्द उपलब्ध')}</span></div>
       </section>
       <section className="surface"><div className="rowTitle"><h2>{t('Across Indore','इंदौर के वार्ड')}</h2><a href="/overview">{t('City overview','शहर देखें')} <ArrowRight size={16}/></a></div>
         {error?<p role="alert">{t('Ward totals unavailable.','वार्ड के आँकड़े उपलब्ध नहीं हैं।')}</p>:!data?<div className="skeleton" aria-label="Loading"/>:<><Wards count={open} selected={ward} choose={choose}/>
         {ward&&<p role="status">{ward} · {sum('reports',ward)} {t('reports','रिपोर्ट')} · {sum('resolved',ward)} {t('resolved','हल हुए')}</p>}</>}
       </section>
     </div>
     <div className="how"><ClipboardCheck size={24}/><div><strong>{t('What happens after I report?','शिकायत के बाद क्या होता है?')}</strong><p>{t('Keep your tracking link. When staff submit a repair, you can confirm it or ask them to reopen the case.','अपना ट्रैकिंग लिंक रखें। मरम्मत के बाद पुष्टि करें या मामला फिर खोलने का अनुरोध करें।')}</p></div><a href="/reports">{t('My reports','मेरी रिपोर्ट')} →</a></div>
   </div>
 </div>
}
