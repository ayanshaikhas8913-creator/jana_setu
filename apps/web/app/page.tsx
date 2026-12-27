'use client'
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
const labels=['Consent','Issue','Location','Receipt']
const initial:Reply={step:'consent',version:0}
export default function Home(){
  const [mode,setMode]=useState({spatial:false,vision:false,groqCategories:false,hosted:false,speech:false,speechProvider:null as 'local'|'groq'|null,media:'disabled' as MediaMode})
  const dictation=mode.media==='disabled'&&mode.speechProvider==='groq'
  const [coords,setCoords]=useState('')
  const [showMap,setShowMap]=useState(false)
  const [service,setService]=useState<'loading'|'ready'|'offline'>('loading')
  async function connect(){
    setService('loading')
    try{setMode(await post<typeof mode>('capabilities',{}));setService('ready')}
    catch{setService('offline')}
  }
  useEffect(()=>{void connect()},[])
  const [english,setEnglish]=useState(false)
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
  const options=step==='select'&&hint?[hint,...categories.filter(c=>c!==hint)]:step==='select'?categories:step==='locate'?(mode.hosted?[]:indoreWards):step==='consent'?['Yes, start demo']:['Yes','No']
  return <>
    <section><small>INDORE · MADHYA PRADESH</small><h1>Report a <br/>local issue<span>.</span></h1>
      <p>{process.env.NEXT_PUBLIC_TEXT_ONLY==='1'?'Describe a fictional problem in Hindi or English and follow the repair from your inbox.':'Describe a problem in Hindi or English, add a photo or recording, and follow the repair from your inbox.'}</p>
      <ol>{labels.map((label,i)=><li key={label} aria-current={i===index?'step':undefined} className={i<=index?'active':''}>{label}</li>)}</ol>
      <svg viewBox="0 0 420 130" aria-hidden="true"><path fill="#c7e0d8" d="M0 99V69h34V43h27v27h31V54h36v45h168V53h28V35h29v46h19V59h26v40Z"/><circle cx="251" cy="43" r="30" fill="#ffb86b"/><g stroke="#11685e" strokeWidth="4" fill="none"><path d="M0 91H420M102 99V19M308 99V19M0 89Q61 81 102 26Q205 144 308 26Q346 79 420 89M10 106H410M61 118H190M212 118H373"/><path strokeWidth="2" d="M71 59V91M47 74V91M130 53V91M160 74V91M250 74V91M280 53V91M342 61V91M368 76V91"/></g></svg>
    </section>
    <article><div className="bar">JanaSetu <button className="lang" onClick={()=>setEnglish(!english)}>{english?'हिन्दी':'English'}</button></div>
    <div className="body">
      <small>STEP {index+1} OF 4 · {labels[index].toUpperCase()}</small>
      <div aria-live="polite"><h2 lang={english?'en':'hi'}>{english?translated:prompt}</h2>
      {category&&<p>Category <strong>{category}</strong></p>}
      {place&&<p>Location <strong>{place}</strong></p>}</div>
      {step==='locate'&&<p>Indore pilot · {indoreWards.join(' · ')}</p>}
      {step==='locate'&&mode.spatial&&<><label>Issue coordinates<input type="text" placeholder="Latitude, longitude" value={coords} onChange={e=>setCoords(e.target.value)}/></label>
       <button type="button" aria-expanded={showMap} onClick={()=>setShowMap(!showMap)}>{showMap?'Close map':'Choose on OpenStreetMap'}</button>
       {showMap?<StreetMap coords={coords} onSelect={setCoords}/>:<small>Opening the map shares the displayed area with OpenStreetMap. You can also type coordinates.</small>}
       <button disabled={busy||!coords} onClick={()=>send('gps:'+coords)}>Find ward</button>
       <button disabled={busy} onClick={()=>navigator.geolocation?.getCurrentPosition(p=>setCoords(p.coords.latitude+','+p.coords.longitude),()=>setWarning('Location unavailable. Enter coordinates instead.'))}>Use current location</button></>}
      {step==='location'&&!mode.hosted&&!coords&&<><p>Optional · Mark the issue on the fictional map before confirming.</p><MapPin pin={pin} onChange={setPin}/></>}
      {step==='location'&&(photo||clip)&&<><p>{[photo&&'Photo',clip&&'Recording'].filter(Boolean).join(' + ')} ready for staff review.</p>
        {mediaOnly?<p>This report has no written description. Start over to replace the files.</p>:<button className="sample" disabled={busy} onClick={()=>{setPhoto(undefined);setClip(undefined);setWarning('')}}>Remove attachments</button>}</>}
      {step==='consent'&&<p>Use fictional details only. Reports are stored on the pilot server. Keep this browser profile or link another device in My reports to review repairs or request withdrawal.</p>}
      {step==='consent'&&mode.groqCategories&&<p>JanaSetu may send a limited list of civic keywords to Groq for a category suggestion.</p>}
      {hint&&photo&&['describe','select','category'].includes(step)&&<p role="status">Photo suggestion · <strong>{hint}</strong>. Check the category before confirming.</p>}
      {warning&&<p role="alert">{warning}</p>}
      {service==='loading'?<p role="status">Connecting to JanaSetu…</p>:service==='offline'?<><p role="alert">The reporting service is unavailable.</p><button onClick={connect}>Reconnect</button></>:error?<><p role="alert">{error}</p><button disabled={busy} onClick={()=>send(pending.current!.input)}>Retry</button></>:step==='done'?<><h2>{reply.code}</h2><a className="button" href={'/track#'+reply.token}>Track complaint →</a></>:step==='describe'?
      <form onSubmit={e=>{e.preventDefault();send(text.trim()||'Media report')}}>
        <textarea aria-label="Describe a fictional issue" placeholder="Type a sample issue…" maxLength={500} value={text} onChange={e=>setText(e.target.value)}/>
        {mode.media!=='disabled'&&<><MediaNotice mode={mode.media}/><label>Optional sample photo (JPEG or PNG, up to 4 MB)
          <input type="file" accept="image/jpeg,image/png" disabled={busy} onChange={async e=>{
            const file=e.target.files?.[0]
            setWarning('');setPhoto(undefined);setHint('')
            if(!file)return
            setBusy(true)
            try{setPhoto(await preview(file))}catch(err){setWarning((err as Error).message)}finally{setBusy(false)}
          }}/>
        </label>

        {(!clip||recorded)&&<VoiceRecorder disabled={busy} onBusy={setBusy} onChange={value=>attach(value,true)}/>}
        {!recorded&&<ClipInput onBusy={setBusy} onChange={value=>attach(value)} disabled={busy}/>}</>}
        {dictation&&<>
          <p>Optional voice typing · up to 60 seconds. Only your submitted text goes into the report. Tap Transcribe to share the recording with Groq.</p>
          <VoiceRecorder disabled={busy} onBusy={setBusy} onChange={value=>attach(value,true)}/>
        </>}
        {clip&&mode.speechProvider&&<>
          <p>{mode.speechProvider==='local'?'Whisper runs on the local JanaSetu server.':'Transcription sends this audio to Groq Whisper.'} Use fictional samples only. {!dictation&&'Remove the recording after applying the text to submit just the description.'}</p>
          <label>Spoken language<select disabled={busy} value={language} onChange={e=>setLanguage(e.target.value)}>
            <option value="">Detect automatically</option><option value="hi">हिन्दी</option><option value="en">English</option>
          </select></label>
          <button type="button" disabled={busy} onClick={speech}>{transcribing?'Transcribing…':mode.speechProvider==='local'?'Transcribe locally':'Send audio to Groq for transcription'}</button>
          {transcript!==undefined&&<><label>Review transcript<textarea disabled={busy} value={transcript} onChange={e=>setTranscript(e.target.value)}/></label>
          <button type="button" disabled={busy||!transcript.trim()||transcript.length>500} onClick={()=>setText(transcript.trim())}>Use as description · {transcript.length}/500</button></>}
        </>}
        {photo&&<><img width="120" src={photo} alt="Sample complaint preview"/>{mode.vision&&<>
          <p>Optional check · Cloudmersive scans the photo and Cloudflare AI suggests a category. Use fictional images without faces or private details.</p>
          <button type="button" disabled={busy} onClick={analyze}>Check photo with AI</button>
        </>}<button type="button" className="sample" disabled={busy} onClick={()=>setPhoto(undefined)}>Remove photo</button></>}
        <button className="sample" type="button" onClick={()=>setText(sample)}>Try “{sample}”</button>
        <button disabled={busy||(!text.trim()&&(dictation||!clip)&&!photo)}>Send →</button>
      </form>:options.map(option=><button disabled={busy} key={option} onClick={()=>send(step==='consent'?'Yes':option)}>{option}</button>)}
      {step!=='consent'&&<a className="reset" href="/">Start over</a>}
    </div></article>
  </>
}
