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
import {videoSummary,hiCategories} from './video-summary'
import {preview} from './photo'
import {mediaHeaders,post,type MediaMode} from './client'
import {useState,useRef,useEffect,useCallback} from 'react'
import {departmentFor,issueCategory} from '../../../packages/modules/intake'
import {categories,indoreWards,type Reply} from '../../../packages/contracts/intake'

const initial:Reply={step:'consent',version:0}
export default function Home(){
  const [mode,setMode]=useState({spatial:false,vision:false,suggestions:false,hosted:false,speech:false,pcm:false,media:'disabled' as MediaMode})
  const dictation=mode.media==='disabled'&&mode.speech
  const [service,setService]=useState<'loading'|'ready'|'offline'>('loading')
  const [method,pick]=useState('text')
  const available=(id:string)=>id==='text'||mode.media!=='disabled'||id==='voice'&&dictation
  useEffect(()=>{
    const preferred=new URLSearchParams(location.search).get('method')
    if(service==='ready'&&preferred&&methods.some(([id])=>id===preferred)&&available(preferred))pick(preferred)
  },[service])
  const [coords,setCoords]=useState('')
  const [locating,setLocating]=useState(false)
  const selectPoint=useCallback((point:string)=>{setCoords(point);setWarning('')},[])
  function locate(){
    const failed=()=>{setLocating(false);setWarning(t('Location unavailable. Choose a point on the map.','स्थान नहीं मिला। नक्शे पर चुनें।'))}
    if(!navigator.geolocation)return failed()
    setLocating(true)
    navigator.geolocation.getCurrentPosition(({coords:p})=>{
      const point=p.latitude.toFixed(6)+','+p.longitude.toFixed(6)
      selectPoint(point)
      void send('gps:'+point)
      setLocating(false)
    },failed,{timeout:10000})
  }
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
  const [photoHint,setHint]=useState('')
  const [photoAuto,setPhotoAuto]=useState(true)
  const [videoConflict,setVideoConflict]=useState(false)
  const [description,saveDescription]=useState('')
  async function analyze(photo:string){
    setBusy(true);setWarning('');setHint('')
    try{
      const {result}=await post<{result:string}>('citizen/vision',{session:session.current,photo,consent:true},mode.media)
      if(result==='unclear'||result==='irrelevant'){
        setWarning(result==='unclear'?t('Add a short description or continue for staff review.','साफ़ फ़ोटो चुनें या खुद श्रेणी चुनें।'):t('Check the photo or add a short description.','फ़ोटो जाँचें या खुद श्रेणी चुनें।'))
      }else setHint(result)
    }catch{setWarning(t('Photo attached. Add details or continue for staff review.','फ़ोटो की जाँच नहीं हो पाई। आप श्रेणी खुद चुन सकते हैं।'))}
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
    location:'अपनी शिकायत जाँचें',
    done:'आपकी शिकायत दर्ज हो गई है।'
  }[step]
  const translated={consent:'May we save this fictional report for the Indore pilot?',describe:'What happened?',select:'Choose the category that best fits.',category:'Is this category correct?',locate:'Where is the problem?',location:'Review your report',done:'Your report is registered.'}[step]
  const [clipKind,setClipKind]=useState<'mic'|'voice'|'video'>('mic')
  const [transcribing,setTranscribing]=useState(false)
  const [auto,setAuto]=useState(true)
  const lastText=useRef('')
  const locked=busy||transcribing
  const [videoHint,setVideoHint]=useState('')
  const [videoMime,setVideoMime]=useState('')
  const [videoAuto,setVideoAuto]=useState(true)
  const [videoStatus,setVideoStatus]=useState('')
  const hint=videoHint||photoHint
  const conflict=videoConflict||!!(videoHint&&photoHint&&videoHint!==photoHint)
  const detected=issueCategory(text)
  const suggested=conflict||detected&&hint&&detected!==hint?'Other':detected||categories.find(c=>c===hint)
  function departmentName(value:string){
    if(english)return value
    return value==='Public Works'?'लोक निर्माण':value==='General triage'?'सामान्य समीक्षा':optionName(value)
  }
  async function addVideo(file:File){
    if(locked)return
    setBusy(true);setWarning('');setVideoHint('');setVideoConflict(false)
    setVideoStatus(t('Preparing video…','वीडियो तैयार हो रहा है…'))
    try{
      const {prepareVideo}=await import('./video')
      const video=await prepareVideo(file,videoAuto&&mode.vision,videoAuto&&mode.speech,
        percent=>setVideoStatus(t('Compressing video','वीडियो छोटा हो रहा है')+' · '+percent+'%'))
      setClipKind('video');setClip(video.clip);setVideoMime(video.mime)
      if(!videoAuto||!mode.speech&&!mode.vision)return
      setVideoStatus(t('Checking the video and listening for speech…','वीडियो और आवाज़ की जाँच हो रही है…'))
      const context={session:session.current,consent:true}
      const [speech,...frames]=await Promise.all([
        video.audio?post<{text:string}>('citizen/transcribe',{...context,clip:video.audio},mode.media).then(r=>r.text).catch(()=>''):'',
        ...video.frames.map(photo=>post<{result:string}>('citizen/vision',{...context,photo},mode.media).then(r=>r.result).catch(()=>''))
      ])
      const summary=videoSummary(frames,speech,english)
      setVideoConflict(summary.conflict)
      if(summary.category)setVideoHint(summary.category)
      if(summary.description)appendDescription(summary.description)
      if(summary.conflict)setWarning(t('The audio and pictures suggest different issues. Staff can review both. You can change the department before submitting.','आवाज़ और चित्र अलग समस्याएँ दिखाते हैं। विवरण जाँचें और सही श्रेणी चुनें।'))
      else if(!summary.description)setWarning(t('Video attached. We couldn’t identify the issue. Please add a description.','वीडियो जुड़ गया। समस्या पहचान नहीं पाए। विवरण लिखें।'))
      else if(mode.speech&&video.hasAudio&&!speech)setWarning(t('We couldn’t detect speech. Check the suggested text.','आवाज़ समझ नहीं आई। सुझाया गया विवरण जाँचें।'))
    }catch(err){
      const code=err instanceof Error?err.message:''
      setWarning(code==='duration'?t('Choose a clip up to 60 seconds.','60 सेकंड तक का वीडियो चुनें।'):code==='size'?t('Choose a video up to 40 MB.','40 MB तक का वीडियो चुनें।'):t('This video couldn’t be prepared. Try a shorter MP4 or WebM, or add a photo.','वीडियो तैयार नहीं हो पाया। छोटा MP4 या WebM चुनें या फ़ोटो जोड़ें।'))
    }finally{setVideoStatus('');setBusy(false)}
  }
  function appendDescription(words:string){
    const prefix=lastText.current&&text.endsWith(lastText.current)?text.slice(0,-lastText.current.length):text
    lastText.current=words.trim()
    setText([prefix.trim(),words.trim()].filter(Boolean).join(' '))
  }
  async function attach(value?:string,kind:'mic'|'voice'='mic'){
    setVideoHint('');setVideoConflict(false);setClip(value);setClipKind(kind);setWarning('')
    if(!value||!mode.speech||!auto)return
    setTranscribing(true)
    try{
      const audio=mode.pcm&&kind!=='mic'?
        encodeVoice(await decodeVoice(Uint8Array.from(atob(value),c=>c.charCodeAt(0)).buffer)):value
      const {text:words}=await post<{text:string}>('citizen/transcribe',{session:session.current,clip:audio,microphone:dictation||undefined,consent:true},mode.media)
      appendDescription(words)
    }catch{
      setWarning(t('We couldn’t turn the recording into text. Please type the details or record again.','आवाज़ से विवरण नहीं बन पाया। विवरण लिखें या फिर रिकॉर्ड करें।'))
    }finally{setTranscribing(false)}
  }
  async function send(input:string){
    if(input.startsWith('gps:')&&step==='locate'&&input.length>80){setWarning(t('Check the coordinates or use the map.','निर्देशांक जाँचें या नक्शा चुनें।'));return}
    if(locked||!input.trim()||step==='describe'&&(text.length>500||!text.trim()&&!photo&&(!clip||dictation)))return
    session.current ||= crypto.randomUUID()
    pending.current ??= {message:crypto.randomUUID(),input}
    setBusy(true)
    setError('')
    try{
      const confirmed=step==='location'&&input==='Yes'
      const res=await fetch('/v1/demo/messages',{method:'POST',headers:{...mediaHeaders(mode.media),'X-JanaSetu':'local','Content-Type':'application/json'},body:JSON.stringify({...pending.current,...(step==='describe'?{autoRoute:true,mediaCategory:hint||undefined,conflict}:{}),...(confirmed?{photo,pin,clip:dictation?undefined:clip}:{}),session:session.current,version:reply.version})})
      if(res.status===400&&input.startsWith('gps:')){
        pending.current=undefined
        setCoords('');setShowMap(true)
        setWarning(t('Choose a point inside the shaded wards.','रंगीन वार्ड के अंदर कोई स्थान चुनें।'))
        return
      }
      if(confirmed&&(photo||clip)&&[400,413,429,503].includes(res.status)){
        pending.current=undefined
        setWarning(res.status===429?t('Try again in a minute.','एक मिनट बाद कोशिश करें।'):res.status===503?t('We couldn’t upload the file. Try again later.','फ़ाइल अपलोड नहीं हुई। बाद में कोशिश करें।'):t('Check the file type, size and duration.','फ़ाइल का प्रकार, आकार और अवधि जाँचें।'))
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
      }catch{setWarning(t('Save your tracking link. This browser couldn’t save the receipt.','ट्रैकिंग लिंक रख लें। इस ब्राउज़र में रसीद नहीं सहेजी जा सकी।'))}
      if(step==='describe'){
        saveDescription(text.trim())
        setMediaOnly(!text.trim())
        if(dictation){setClip(undefined);setVideoHint('')}
      }
      setReply(next)
      pending.current=undefined
      setText('')
    }catch{setError(t('We couldn’t confirm this step. Please try again.','इस चरण की पुष्टि नहीं हो पाई। दोबारा कोशिश करें।'))}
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
        <Methods selected={method} pick={id=>{pick(id);setWarning('')}} disabled={locked} available={available}/>
      </div>}
      <div aria-live="polite">
      {step==='consent'&&<div className="shield"><ShieldCheck size={31}/></div>}
      <h2 ref={title} tabIndex={-1} lang={english?'en':'hi'}>{step==='consent'?t('Before you begin','शुरू करने से पहले'):english?translated:prompt}</h2>
      {category&&<div className="reportRoute">
        <small>{step==='done'?t('Department','विभाग'):t('Suggested department','सुझाया गया विभाग')}</small>
        <strong>{departmentName(reply.department||departmentFor(category))}</strong>
        {category==='Other'?<p>{t('Staff will review the issue and route it to the right team.','कर्मचारी शिकायत की जाँच करके सही विभाग को भेजेंगे।')}</p>
        :<p>{t('Issue','समस्या')} · {optionName(category)}</p>}
        {(step==='locate'||step==='location')&&!error&&<button type="button" className="sample" disabled={locked||locating} onClick={()=>send('change-category')}>{t('Change category','श्रेणी बदलें')}</button>}
      </div>}
      {step==='location'&&description&&<p>{description}</p>}
      {place&&<p>{t('Location','स्थान')} <strong>{place}</strong></p>}</div>
      {step==='locate'&&<p>{t('Indore pilot','इंदौर पायलट')} · {indoreWards.join(' · ')}</p>}
      {step==='locate'&&mode.spatial&&<div className="locationTools">
       <button type="button" disabled={locked||locating} aria-expanded={showMap} onClick={()=>setShowMap(!showMap)}><MapIcon size={18}/>{showMap?t('Close map','नक्शा बंद करें'):t('Choose on map','नक्शे पर चुनें')}</button>
       {showMap?<StreetMap coords={coords} onSelect={selectPoint}/>:<small>{t('Opening the map shares the displayed area with OpenStreetMap.','नक्शा खोलने पर दिखाया गया क्षेत्र OpenStreetMap से साझा होगा।')}</small>}
       {!showMap&&<button type="button" disabled={locked||locating} className="sample" onClick={locate}><LocateFixed size={18}/>{locating?t('Finding location…','स्थान खोज रहे हैं…'):t('Use current location','वर्तमान स्थान चुनें')}</button>}
       <details><summary>{t('Enter coordinates manually','निर्देशांक खुद भरें')}</summary>
        <label>{t('Latitude, longitude','अक्षांश, देशांतर')}<input type="text" disabled={locked||locating} placeholder="22.711572, 75.824463" value={coords} onChange={e=>selectPoint(e.target.value)}/></label>
       </details>
       {coords&&<button disabled={locked||locating} onClick={()=>send('gps:'+coords.trim())}>{t('Check this location','स्थान जाँचें')}</button>}
      </div>}
      {step==='location'&&!mode.hosted&&!coords&&<><p>Optional · Mark the issue on the fictional map before confirming.</p><MapPin pin={pin} onChange={setPin}/></>}
      {step==='location'&&(photo||clip)&&<><MediaNotice mode={mode.media}/><p>{[photo&&t('Photo','फ़ोटो'),clip&&(clipKind==='video'?t('Video','वीडियो'):t('Recording','रिकॉर्डिंग'))].filter(Boolean).join(' + ')} · {t('Ready for staff review','समीक्षा के लिए तैयार')}</p>
        {mediaOnly?<p>{t('This report has no written description. Start over to replace the files.','इस रिपोर्ट में लिखित विवरण नहीं है। फ़ाइलें बदलने के लिए फिर से शुरू करें।')}</p>:<button className="sample" disabled={locked} onClick={()=>{setPhoto(undefined);setClip(undefined);setHint('');setVideoHint('');setWarning('')}}>{t('Remove attachments','फ़ाइलें हटाएँ')}</button>}</>}
      {step==='consent'&&<>
        <p>{t('This Indore pilot is for fictional reports only.','यह इंदौर के लिए एक पायलट है। केवल काल्पनिक जानकारी और नमूना फ़ोटो का उपयोग करें।')}</p>
        <div className="notes">
          <div><FileLock2 size={19}/>{t('JanaSetu will save this sample report.','जनसेतु आपकी नमूना शिकायत सहेजेगा।')}</div>
          <div><ClipboardList size={19}/>{t('Track it or request withdrawal in My reports.','इस डिवाइस पर मेरी रिपोर्ट से स्थिति देखें या शिकायत वापस लेने का अनुरोध करें।')}</div>
        </div>
      </>}
      {step==='describe'&&mode.suggestions&&<p>{t('A service may use issue keywords to suggest a category. You can change it.','समस्या से जुड़े शब्दों से श्रेणी सुझाई जा सकती है। आप इसे बदल सकते हैं।')}</p>}

      {warning&&<p role="alert" className="formWarning">{warning}</p>}
      {service==='loading'?<p role="status" className="skeleton">{t('Connecting to JanaSetu…','जनसेतु से जुड़ रहे हैं…')}</p>:service==='offline'?<><p role="alert">{t('The reporting service is unavailable.','सेवा उपलब्ध नहीं है।')}</p><button onClick={connect}>{t('Reconnect','फिर से जुड़ें')}</button></>:error?<><p role="alert">{error}</p><button disabled={locked} onClick={()=>send(pending.current!.input)}>{t('Retry','फिर कोशिश करें')}</button></>:step==='consent'?<><button className="start" onClick={()=>send('Yes')} disabled={locked}>{busy?t('Starting…','शुरू हो रहा है…'):t('Agree and start','सहमत हूँ, शुरू करें')} <ArrowRight size={20}/></button>
        <a className="past" href="/reports">{t('Already reported an issue?','पहले से शिकायत दर्ज है?')} <strong>{t('My reports','मेरी रिपोर्ट')}</strong></a></>:step==='done'?<><h2>{reply.code}</h2><a className="button" href={'/track#'+reply.token}>{t('Track complaint','स्थिति देखें')} <ArrowRight size={18}/></a></>:step==='describe'?
      <form onSubmit={e=>{e.preventDefault();send(text.trim()||'Media report')}}>
        {mode.media!=='disabled'&&<>{(method!=='text'||clip||photo)&&<MediaNotice mode={mode.media}/>}{method==='photo'&&mode.vision&&<div className="voiceHelp">
          <label><input type="checkbox" checked={photoAuto} disabled={locked} onChange={e=>setPhotoAuto(e.target.checked)}/>{t('Suggest a department from the next photo','अगली फ़ोटो से विभाग सुझाएँ')}</label>
          <p>{t('An external service checks the image. Avoid faces and personal details.','बाहरी सेवा फ़ोटो की जाँच करेगी। चेहरे और निजी जानकारी न दिखाएँ।')}</p>
        </div>}<label hidden={method!=='photo'}><Camera size={17}/> {t('Add a sample photo','नमूना फ़ोटो जोड़ें')} · JPEG / PNG, 4 MB
          <input type="file" accept="image/jpeg,image/png" disabled={locked} onChange={async e=>{
            const file=e.target.files?.[0]
            e.target.value=''
            if(!file)return
            setWarning('');setPhoto(undefined);setHint('')
            setBusy(true)
            try{
              const image=await preview(file)
              setPhoto(image)
              if(mode.vision&&photoAuto)await analyze(image)
            }catch{setWarning(t('Choose a clear JPG or PNG under 4 MB.','4 MB से छोटी साफ़ JPG या PNG तस्वीर चुनें।'))}finally{setBusy(false)}
          }}/>
        </label>

        </>}
        {method==='voice'&&!clip&&<>
          {mode.speech&&<div className="voiceHelp">
            <p>{t('A speech service turns your audio into an editable description. Check the text before continuing.','रिकॉर्ड करने या ऑडियो जोड़ने पर एक सेवा आपका विवरण अपने आप लिखेगी। आगे बढ़ने से पहले जाँच लें।')}</p>
            {dictation?<small>{t('Only the text will be saved.','केवल विवरण सहेजा जाएगा।')}</small>:<label><input type="checkbox" checked={auto} disabled={locked} onChange={e=>setAuto(e.target.checked)}/>{t('Fill description from audio','आवाज़ से विवरण लिखें')}</label>}
          </div>}
          <VoiceRecorder disabled={locked} onBusy={setBusy} onChange={value=>attach(value,'mic')}/>
        </>}
        {mode.media!=='disabled'&&!clip&&method==='video'&&<>
          {(mode.vision||mode.speech)&&<div className="voiceHelp">
            <p>{t('Up to three stills and any speech may be sent to external services to draft your report. Review the text before continuing.','विवरण बनाने के लिए तीन तक चित्र और आवाज़ बाहरी सेवाओं को भेजे जा सकते हैं। आगे बढ़ने से पहले विवरण जाँचें।')}</p>
            <label><input type="checkbox" checked={videoAuto} disabled={locked} onChange={e=>setVideoAuto(e.target.checked)}/>{t('Suggest details from video','वीडियो से विवरण सुझाएँ')}</label>
          </div>}
          <label>{t('Upload video · MP4 or WebM · up to 40 MB and 60 seconds','वीडियो जोड़ें · MP4 या WebM · 40 MB और 60 सेकंड तक')}
            <input type="file" accept="video/mp4,video/webm" disabled={locked} onChange={e=>{
              const file=e.target.files?.[0]
              e.target.value=''
              if(file)void addVideo(file)
            }}/>
          </label>
          <small>{t('Larger clips are compressed on this device.','बड़े वीडियो इसी डिवाइस पर छोटे किए जाएँगे।')}</small>
        </>}
        {videoStatus&&<p role="status">{videoStatus}</p>}
        {mode.media!=='disabled'&&!clip&&method==='voice'&&<ClipInput kind="voice" onBusy={setBusy} onChange={value=>attach(value,'voice')} disabled={locked}/>}
        {clip&&<div className="recorded">
          <strong>{clipKind==='video'?t('Video attached','वीडियो जुड़ा है'):dictation?t('Voice note','आवाज़'):t('Voice note attached','आवाज़ जुड़ी है')}</strong>
          {clipKind==='video'&&<video aria-label={t('Review video','वीडियो देखें')} controls playsInline preload="metadata" style={{width:'100%',maxHeight:300}} src={'data:'+videoMime+';base64,'+clip}/>}
          {clipKind==='mic'&&<audio controls aria-label={t('Play recording','रिकॉर्डिंग सुनें')} src={'data:audio/wav;base64,'+clip}/>}
          <button type="button" className="sample" disabled={locked} onClick={()=>attach()}>{clipKind==='video'?t('Remove video','वीडियो हटाएँ'):t('Remove recording','रिकॉर्डिंग हटाएँ')}</button>
        </div>}
        {transcribing&&<p role="status">{t('Writing your description…','आपका विवरण लिखा जा रहा है…')}</p>}
        <label>{t('Description','विवरण')} <small>{text.length}/500</small>
          <textarea readOnly={locked} placeholder={t('What needs fixing?','समस्या का वर्णन करें…')} maxLength={500} value={text} onChange={e=>setText(e.target.value)}/>
        </label>
        {text.length>500&&<p role="alert">{t('Shorten the description to 500 characters.','विवरण 500 अक्षरों तक छोटा करें।')}</p>}
        {photo&&<><img width="120" src={photo} alt="Sample complaint preview"/><button type="button" className="sample" disabled={locked} onClick={()=>{setPhoto(undefined);setHint('')}}>{t('Remove photo','फ़ोटो हटाएँ')}</button></>}
        {suggested&&<div className="reportRoute" role="status">
          <small>{t('Suggested department','सुझाया गया विभाग')}</small>
          <strong>{departmentName(departmentFor(suggested))}</strong>
          <p>{suggested==='Other'?t('Staff will check the details.','कर्मचारी विवरण जाँचेंगे।'):t('Next, mark the problem location.','अब समस्या का स्थान चुनें।')}</p>
        </div>}
        <button disabled={locked||text.length>500||(!text.trim()&&(dictation||!clip)&&!photo)} >{busy?t('Checking details…','विवरण जाँच रहे हैं…'):t('Continue','आगे बढ़ें')} <ArrowRight size={18}/></button>
      </form>:<div className={step==='select'?'choices':'answers'}>{options.map(option=><button disabled={locked} key={option} onClick={()=>send(option)}>{step==='location'?(option==='Yes'?t('Submit report','शिकायत भेजें'):t('Change location','स्थान बदलें')):optionName(option)}</button>)}</div>}
      {step!=='consent'&&<a className="reset" href="/report"><RotateCcw size={15}/>{t('Start over','फिर से शुरू करें')}</a>}
    </div></article>
  </div>
}
