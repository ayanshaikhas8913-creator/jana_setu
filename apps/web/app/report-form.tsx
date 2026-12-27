'use client'
import {Methods,methods} from './methods'
import {useEnglish} from './shell'
import {ArrowRight,Check,FilePenLine,ShieldCheck,FileLock2,LocateFixed,Map as MapIcon,ClipboardList,RotateCcw,Camera} from 'lucide-react'
import {MapPin,type Point} from './pin'
import dynamic from 'next/dynamic'
const StreetMap=dynamic(()=>import('./street-map'),{ssr:false})
import {ClipInput,MediaNotice} from './clip'
import {VoiceRecorder} from './voice-recorder'
import {decodeVoice,encodeVoice} from './voice'
import {preview} from './photo'
import {mediaHeaders,post,type MediaMode} from './client'
import {useState,useRef,useEffect} from 'react'
import {categories,indoreWards,type Reply} from '../../../packages/contracts/intake'

const sample='सड़क पर बड़ा गड्ढा है'
const hiCategories=['सड़क','जल आपूर्ति','सफ़ाई','स्ट्रीट लाइट','सीवर','पार्क','यातायात','बिजली','सार्वजनिक भवन','अन्य']
const initial:Reply={step:'consent',version:0}
export default function Home(){
  const [mode,setMode]=useState({spatial:false,vision:false,groqCategories:false,hosted:false,speech:false,speechProvider:null as 'local'|'groq'|null,media:'disabled' as MediaMode})
  const dictation=mode.media==='disabled'&&mode.speechProvider==='groq'
  const [service,setService]=useState<'loading'|'ready'|'offline'>('loading')
  const [method,pick]=useState('text')
  const available=(id:string)=>id==='text'||mode.media!=='disabled'||id==='voice'&&dictation
  useEffect(()=>{
    const preferred=new URLSearchParams(location.search).get('method')
    if(service==='ready'&&preferred&&methods.some(([id])=>id===preferred)&&available(preferred))pick(preferred)
  },[service])
  const [coords,setCoords]=useState('')
  const [showMap,setShowMap]=useState(false)
  async function connect(){
    setService('loading')
    try{setMode(await post<typeof mode>('capabilities',{}));setService('ready')}
    catch{setService('offline')}
  }
  useEffect(()=>{void connect()},[])
  const english=useEnglish()
  const t=(en:string,hi:string)=>english?en:hi
  const labels=english?['Consent','Issue','Location','Receipt']:['सहमति','समस्या','स्थान','रसीद']
  const title=useRef<HTMLHeadingElement>(null)
  function optionName(value:string){
    if(english)return value
    if(value==='Yes'||value==='No')return value==='Yes'?'हाँ':'नहीं'
    return hiCategories[categories.findIndex(c=>c===value)]||value
  }
  const [reply,setReply]=useState(initial)
  const [text,setText]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [pin,setPin]=useState<Point>()
  const [mediaOnly,setMediaOnly]=useState(false)
  const [clip,setClip]=useState<string>()
  const [photo,setPhoto]=useState<string>()
  const [hint,setHint]=useState('')
  async function analyze(){
    if(busy||!photo)return
    setBusy(true);setWarning('');setHint('')
    try{
      const {result}=await post<{result:string}>('citizen/vision',{session:session.current,photo,consent:true},mode.media)
      if(result==='unclear'||result==='irrelevant'){
        setWarning(result==='unclear'?'The photo is unclear. Choose a category yourself.':'No clear civic issue detected. Check the photo or continue manually.')
      }else setHint(result)
    }catch{setWarning('Photo analysis unavailable. Continue with a description or choose a category manually.')}
    finally{setBusy(false)}
  }
  const [warning,setWarning]=useState('')
  const session=useRef('')
  const pending=useRef<{message:string,input:string}> (undefined)
  const {step,place,category}=reply
  useEffect(()=>{
    if(step==='consent')return
    title.current?.focus({preventScroll:true})
    document.getElementById('wizard')?.scrollIntoView({block:'start'})
  },[step])
  const index=step==='done'?3:step==='consent'?0:step==='location'||step==='locate'?2:1
  const prompt={
    consent:'क्या हम इस डेमो के लिए आपकी शिकायत सेव कर सकते हैं?',
    describe:'समस्या के बारे में बताइए।',
    select:'सही विभाग या श्रेणी चुनें।',
    category:'क्या यह श्रेणी सही है?',
    locate:'समस्या कहाँ है? एक जगह चुनें।',
    location:'क्या यह जगह सही है?',
    done:'आपकी शिकायत दर्ज हो गई है।'
  }[step]
  const translated={consent:'May we save this fictional report for the Indore pilot?',describe:'What happened?',select:'Choose the category that best fits.',category:'Is this category correct?',locate:'Where is the problem?',location:'Is this the right location?',done:'Your report is registered.'}[step]
  const [transcript,setTranscript]=useState<string>()
  const [recorded,setRecorded]=useState(false)
  const [language,setLanguage]=useState('')
  const [transcribing,setTranscribing]=useState(false)
  function attach(value?:string,mic=false){
    setRecorded(mic&&!!value);setClip(value);setTranscript(undefined);setWarning('')
  }
  async function speech(){
    const provider=mode.speechProvider
    if(!clip||busy||!provider)return
    setBusy(true);setTranscribing(true);setWarning('')
    try{
      const audio=provider==='local'&&!recorded?
        encodeVoice(await decodeVoice(Uint8Array.from(atob(clip),c=>c.charCodeAt(0)).buffer)):clip
      const result=await post<{text:string}>('citizen/transcribe',{session:session.current,clip:audio,microphone:dictation||undefined,provider,language:language||undefined,consent:true},mode.media)
      setTranscript(result.text)
    }catch{setWarning(dictation?'Transcription unavailable. Type the description instead.':'Transcription unavailable. You can type or send the original clip for review.')}
    finally{setBusy(false);setTranscribing(false)}
  }
  async function send(input:string){
    if(busy||!input.trim())return
    session.current ||= crypto.randomUUID()
    pending.current ??= {message:crypto.randomUUID(),input}
    setBusy(true)
    setError('')
    try{
      const confirmed=step==='location'&&input==='Yes'
      const res=await fetch('/v1/demo/messages',{method:'POST',headers:{...mediaHeaders(mode.media),'X-JanaSetu':'local','Content-Type':'application/json'},body:JSON.stringify({...pending.current,...(confirmed?{photo,pin,clip:dictation?undefined:clip}:{}),session:session.current,version:reply.version})})
      if(res.status===400&&input.startsWith('gps:')){
        pending.current=undefined
        setWarning('Choose a point inside Sirpur, Chandan Nagar or Kalani Nagar in Indore.')
        return
      }
      if(confirmed&&(photo||clip)&&[400,413,429,503].includes(res.status)){
        pending.current=undefined
        setWarning(res.status===429?'Retry in a minute.':res.status===503?'Upload service unavailable. Retry later.':'Attachment rejected. Check the file type, size and duration.')
        return
      }
      if(!res.ok) throw new Error()
      const next:Reply=await res.json()
      setWarning('')
      if(next.token)try{
        const key='reporters:'+next.token
        const ids:string[]=JSON.parse(localStorage.getItem(key)||'[]')
        localStorage.setItem(key,JSON.stringify([...new Set([...ids,session.current])]))
        sessionStorage.setItem('activeReporter',session.current)
      }catch{setWarning('This browser could not save the receipt. Keep the tracking link.')}
      if(step==='describe'){
        setMediaOnly(!text.trim())
        if(dictation)attach()
      }
      setReply(next)
      pending.current=undefined
      setText('')
    }catch{setError('Message not confirmed. Retry the same message.')}
    finally{setBusy(false)}
  }
  const options=step==='select'?(hint?[hint,...categories.filter(c=>c!==hint)]:categories):step==='locate'?(mode.hosted?[]:indoreWards):['Yes','No']
  return <div className={'reportPage '+(step==='consent'?'intro':'inProgress')}>
    <section className="reportTitle">
      <h1>{t('Report an issue','शिकायत दर्ज करें')}</h1>
      <p>{t('Indore pilot · Sirpur, Chandan Nagar and Kalani Nagar','इंदौर पायलट · सिरपुर, चंदन नगर और कालानी नगर')}</p>
    </section>
    <article id="wizard" className="wizard">
      <div className="bar"><FilePenLine size={21}/>{t('New report','नई शिकायत')}<b>{t('Step','चरण')} {index+1} {t('of','/')} 4</b></div>
      <ol className="steps">{labels.map((label,i)=><li key={i} aria-current={i===index?'step':undefined} className={i<=index?'active':''}><span>{i<index||step==='done'?<Check size={15}/>:i+1}</span>{label}</li>)}</ol>
      <div className="body">
      {(step==='consent'||step==='describe')&&service==='ready'&&<div className="methodBlock">
        <h3>{t('How would you like to report?','कैसे रिपोर्ट करना चाहेंगे?')}</h3>
        <Methods selected={method} pick={pick} disabled={busy} available={available}/>
      </div>}
      <div aria-live="polite">
      {step==='consent'&&<div className="shield"><ShieldCheck size={31}/></div>}
      <h2 ref={title} tabIndex={-1} lang={english?'en':'hi'}>{step==='consent'?t('Before you begin','शुरू करने से पहले'):english?translated:prompt}</h2>
      {category&&<p>{t('Category','श्रेणी')} <strong>{optionName(category)}</strong></p>}
      {place&&<p>{t('Location','स्थान')} <strong>{place}</strong></p>}</div>
      {step==='locate'&&<p>{t('Indore pilot','इंदौर पायलट')} · {indoreWards.join(' · ')}</p>}
      {step==='locate'&&mode.spatial&&<><label>{t('Issue coordinates','स्थान के निर्देशांक')}<input type="text" placeholder="Latitude, longitude" value={coords} onChange={e=>setCoords(e.target.value)}/></label>
       <button type="button" aria-expanded={showMap} onClick={()=>setShowMap(!showMap)}><MapIcon size={18}/>{showMap?t('Close map','नक्शा बंद करें'):t('Choose on map','नक्शे पर चुनें')}</button>
       {showMap?<StreetMap coords={coords} onSelect={setCoords}/>:<small>{t('Opening the map shares the displayed area with OpenStreetMap. You can also type coordinates.','नक्शा खोलने पर दिखाया गया क्षेत्र OpenStreetMap से साझा होगा। आप निर्देशांक भी भर सकते हैं।')}</small>}
       <button disabled={busy||!coords} onClick={()=>send('gps:'+coords)}>{t('Find ward','वार्ड खोजें')}</button>
       <button disabled={busy} className="sample" onClick={()=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>setCoords(p.coords.latitude+','+p.coords.longitude),()=>setWarning('Location unavailable. Enter coordinates instead.')):setWarning('Location unavailable. Use the map instead.')}><LocateFixed size={18}/>{t('Use current location','वर्तमान स्थान चुनें')}</button></>}
      {step==='location'&&!mode.hosted&&!coords&&<><p>Optional · Mark the issue on the fictional map before confirming.</p><MapPin pin={pin} onChange={setPin}/></>}
      {step==='location'&&(photo||clip)&&<><MediaNotice mode={mode.media}/><p>{[photo&&'Photo',clip&&'Recording'].filter(Boolean).join(' + ')} ready for staff review.</p>
        {mediaOnly?<p>This report has no written description. Start over to replace the files.</p>:<button className="sample" disabled={busy} onClick={()=>{setPhoto(undefined);setClip(undefined);setWarning('')}}>Remove attachments</button>}</>}
      {step==='consent'&&<>
        <p>{t('This Indore pilot is for fictional reports only.','यह इंदौर के लिए एक पायलट है। केवल काल्पनिक जानकारी और नमूना फ़ोटो का उपयोग करें।')}</p>
        <div className="notes">
          <div><FileLock2 size={19}/>{t('You agree to save this report on the pilot server.','आगे बढ़ने पर आप अपनी नमूना शिकायत पायलट सर्वर पर सहेजने की अनुमति देते हैं।')}</div>
          <div><ClipboardList size={19}/>{t('Track it or request withdrawal in My reports.','इस डिवाइस पर मेरी रिपोर्ट से स्थिति देखें या शिकायत वापस लेने का अनुरोध करें।')}</div>
        </div>
      </>}
      {step==='describe'&&mode.groqCategories&&<p>{t('Only civic keywords may be sent to Groq for a category suggestion.','श्रेणी के सुझाव के लिए केवल नागरिक सेवाओं से जुड़े शब्द Groq को भेजे जा सकते हैं।')}</p>}
      {hint&&photo&&['describe','select','category'].includes(step)&&<p role="status">Photo suggestion · <strong>{hint}</strong>. Check the category before confirming.</p>}
      {warning&&<p role="alert">{warning}</p>}
      {service==='loading'?<p role="status" className="skeleton">{t('Connecting to JanaSetu…','जनसेतु से जुड़ रहे हैं…')}</p>:service==='offline'?<><p role="alert">{t('The reporting service is unavailable.','सेवा उपलब्ध नहीं है।')}</p><button onClick={connect}>{t('Reconnect','फिर से जुड़ें')}</button></>:error?<><p role="alert">{error}</p><button disabled={busy} onClick={()=>send(pending.current!.input)}>{t('Retry','फिर कोशिश करें')}</button></>:step==='consent'?<><button className="start" onClick={()=>send('Yes')} disabled={busy}>{busy?t('Starting…','शुरू हो रहा है…'):t('Agree and start','सहमत हूँ, शुरू करें')} <ArrowRight size={20}/></button>
        <a className="past" href="/reports">{t('Already reported an issue?','पहले से शिकायत दर्ज है?')} <strong>{t('My reports','मेरी रिपोर्ट')}</strong></a></>:step==='done'?<><h2>{reply.code}</h2><a className="button" href={'/track#'+reply.token}>{t('Track complaint','स्थिति देखें')} <ArrowRight size={18}/></a></>:step==='describe'?
      <form onSubmit={e=>{e.preventDefault();send(text.trim()||'Media report')}}>
        <label>{t('Description','विवरण')}<textarea aria-label="Describe a fictional issue" placeholder={t("What needs fixing?","समस्या का वर्णन करें…")} maxLength={500} value={text} onChange={e=>setText(e.target.value)}/></label>
        {mode.media!=='disabled'&&<>{(method!=='text'||clip||photo)&&<MediaNotice mode={mode.media}/>}<label hidden={method!=='photo'}><Camera size={17}/> {t('Add a sample photo','नमूना फ़ोटो जोड़ें')} · JPEG / PNG, 4 MB
          <input type="file" accept="image/jpeg,image/png" disabled={busy} onChange={async e=>{
            const file=e.target.files?.[0]
            setWarning('');setPhoto(undefined);setHint('')
            if(!file)return
            setBusy(true)
            try{setPhoto(await preview(file))}catch(err){setWarning((err as Error).message)}finally{setBusy(false)}
          }}/>
        </label>

        {method==='voice'&&(!clip||recorded)&&<VoiceRecorder disabled={busy} onBusy={setBusy} onChange={value=>attach(value,true)}/>}
        {(method==='video'||method==='voice')&&!recorded&&<ClipInput onBusy={setBusy} onChange={value=>attach(value)} disabled={busy}/>}</>}
        {dictation&&method==='voice'&&<>
          <p>Optional voice typing · up to 60 seconds. Only your submitted text goes into the report. Tap Transcribe to share the recording with Groq.</p>
          <VoiceRecorder disabled={busy} onBusy={setBusy} onChange={value=>attach(value,true)}/>
        </>}
        {clip&&method!=='voice'&&<button type="button" className="sample" disabled={busy} onClick={()=>attach()}>{t('Remove attached recording','रिकॉर्डिंग हटाएँ')}</button>}
        {clip&&method==='voice'&&mode.speechProvider&&<>
          <p>{mode.speechProvider==='local'?'Whisper runs on the local JanaSetu server.':'Transcription sends this audio to Groq Whisper.'} Use fictional samples only. {!dictation&&'Remove the recording after applying the text to submit just the description.'}</p>
          <label>{t('Spoken language','बोली गई भाषा')}<select disabled={busy} value={language} onChange={e=>setLanguage(e.target.value)}>
            <option value="">{t('Detect automatically','अपने आप पहचानें')}</option><option value="hi">हिन्दी</option><option value="en">English</option>
          </select></label>
          <button type="button" disabled={busy} onClick={speech}>{transcribing?'Transcribing…':mode.speechProvider==='local'?'Transcribe locally':'Send audio to Groq for transcription'}</button>
          {transcript!==undefined&&<><label>{t('Review transcript','लिखा हुआ विवरण जाँचें')}<textarea disabled={busy} value={transcript} onChange={e=>setTranscript(e.target.value)}/></label>
          <button type="button" disabled={busy||!transcript.trim()||transcript.length>500} onClick={()=>setText(transcript.trim())}>{t('Use as description','विवरण में जोड़ें')} · {transcript.length}/500</button></>}
        </>}
        {photo&&<><img width="120" src={photo} alt="Sample complaint preview"/>{mode.vision&&<>
          <p>{t('Optional check · Cloudmersive scans the photo and Cloudflare AI suggests a category. Use fictional images without faces or private details.','वैकल्पिक जाँच · Cloudmersive फ़ोटो स्कैन करेगा और Cloudflare AI श्रेणी सुझाएगा। केवल नमूना फ़ोटो चुनें जिनमें चेहरे या निजी जानकारी न हों।')}</p>
          <button type="button" disabled={busy} onClick={analyze}>{t('Check photo with AI','एआई से फ़ोटो जाँचें')}</button>
        </>}<button type="button" className="sample" disabled={busy} onClick={()=>setPhoto(undefined)}>{t('Remove photo','फ़ोटो हटाएँ')}</button></>}
        <button className="sample" type="button" onClick={()=>setText(sample)}>{t('Try','उदाहरण')} “{sample}”</button>
        <button disabled={busy||(!text.trim()&&(dictation||!clip)&&!photo)}>{busy?t('Sending…','भेज रहे हैं…'):t('Continue','आगे बढ़ें')} <ArrowRight size={18}/></button>
      </form>:<div className={step==='select'?'choices':'answers'}>{options.map(option=><button disabled={busy} key={option} onClick={()=>send(option)}>{optionName(option)}</button>)}</div>}
      {step!=='consent'&&<a className="reset" href="/report"><RotateCcw size={15}/>{t('Start over','फिर से शुरू करें')}</a>}
    </div></article>
  </div>
}
