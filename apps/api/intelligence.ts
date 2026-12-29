import {z} from 'zod'
import {modelsEnabled,semantic,visual} from './local-ai'
import sharp from 'sharp'
import {readAsset} from './assets'
import {categories} from '../../packages/contracts/intake'
import type {Database} from './database'
import type {Job} from './jobs'

const terms:Record<string,string>={
 'सड़क':'road','गड्ढा':'pothole','गड्ढे':'pothole','पानी':'water','नल':'tap','कचरा':'garbage','सीवर':'sewer',
 'नाली':'drain','बिजली':'electricity','लाइट':'light',trash:'garbage',waste:'garbage',rubbish:'garbage',
 leaking:'leak',leakage:'leak',potholes:'pothole',damaged:'broken',streetlight:'light'
}
export function normalize(value:string){
 return (value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)??[])
  .filter(w=>!['the','a','on','at','is','पर','है','का','में','के'].includes(w))
  .map(w=>Object.hasOwn(terms,w)?terms[w]:w).sort().join(' ')
}
// Only approved civic vocabulary may leave the server for category suggestions.
const vocabulary=new Set([...Object.values(terms),'sewage','park','power','traffic','signal','school','building','pipe','blocked','overflow','open','dangerous','flood','street','dark','tree','fallen','severe','major','minor'])
// Keep suggestion vocabulary separate from stored duplicate-detection vectors.
const issueWords=new Set([...vocabulary,'overflowing','clogged','dump','smell','stagnant','blackout','sparks','wires','branches','collection','bin','septic','sidewalk','crack','sinkhole','outage','trash','drainage','traffic','congestion','wastewater','supply','flooded','seepage','sewerage','pole','blockage','cracks','dirty','lamp','wiring'])
export function safeTerms(text:string){
 return normalize(text).split(' ').map(w=>Object.hasOwn(aliases,w)?aliases[w]:w).filter(w=>issueWords.has(w)).join(' ')
}
export function geminiKey(){
 const key=process.env.GEMINI_API_KEY?.trim()
 return key&&key!=='REPLACE_WITH_YOUR_GEMINI_KEY'?key:undefined
}
async function gemini(model:string,method:string,payload:unknown,request=fetch,key=process.env.GEMINI_KEY){
 if(!/^[\w.-]+$/.test(model)||!key)throw Error('AI unavailable')
 const response=await request('https://generativelanguage.googleapis.com/v1beta/models/'+model+':'+method,{
   headers:{'x-goog-api-key':key,'Content-Type':'application/json'},method:'POST',redirect:'error',
   body:JSON.stringify(payload),signal:AbortSignal.timeout(5000)
 })
 if(!response.ok)throw Error('Model unavailable')
 return response.json()
}
// Stable feature order for stored vectors. Bump the model ID if the vocabulary changes.
const profiles=[
 'road pothole pavement footpath asphalt',
 'water tap pipe pipeline supply',
 'garbage bin litter sanitation dumping',
 'streetlight lamp light street',
 'sewer drain sewage manhole drainage',
 'park garden playground fountain',
 'traffic signal crossing congestion',
 'electricity transformer power outage',
 'school hospital building clinic'
]
const aliases:Record<string,string>={
 sadak:'road',gaddha:'pothole',gadda:'pothole',गड्ढा:'pothole',फुटपाथ:'footpath',
 pani:'water',paani:'water',nal:'tap',पाइप:'pipe',पाइपलाइन:'pipeline',
 kachra:'garbage',kachara:'garbage',kooda:'garbage',कूड़ा:'garbage',dustbin:'bin',
 batti:'light',बत्ती:'light',स्ट्रीट:'street',nali:'drain',naali:'drain',nala:'drain',मैनहोल:'manhole',
 bagicha:'garden',बगीचा:'garden',पार्क:'park',मैदान:'playground',चौराहा:'crossing',सिग्नल:'signal',
 bijli:'electricity',ट्रांसफार्मर:'transformer',स्कूल:'school',अस्पताल:'hospital',aspatal:'hospital',
 kharab:'broken',खराब:'broken',band:'outage',बंद:'outage',जाम:'blocked',toota:'broken'
}
const features=[...new Set([...profiles.join(' ').split(' '),...vocabulary])]
function tokens(text:string){
 return new Set(normalize(text).split(' ').map(w=>Object.hasOwn(aliases,w)?aliases[w]:w).filter(w=>features.includes(w)))
}
export function localCategory(text:string){
 const words=tokens(text)
 const scores=profiles.map((profile,i)=>{
   const labels=profile.split(' ')
   const hits=labels.filter(w=>words.has(w)).length
   return {category:categories[i],score:hits/Math.sqrt(labels.length*Math.max(words.size,1))}
 }).sort((a,b)=>b.score-a.score)
 if(scores[0].score>=0.25&&scores[1].score===0)return scores[0].category
}
export function localEmbedding(text:string){
 // Distinct addresses can otherwise look identical after filtering.
 if(/\p{N}/u.test(text))return
 const words=tokens(text)
 if(words.size<2)return
 const values=Array<number>(768).fill(0)
 for(const w of words)values[features.indexOf(w)]=1
 return {model:'civic-terms-v1',vector:JSON.stringify(values)}
}
export function groqCategories(){
 return !modelsEnabled()&&process.env.GROQ_CATEGORIES==='1'&&!!process.env.GROQ_API_KEY?.trim()
}
const suggestion=z.object({category:z.enum(categories),confidence:z.number().min(0).max(1)})
export async function suggest(text:string,request=fetch){
 const local=localCategory(text)
 if(local)return local
 if(modelsEnabled()){
   const words=tokens(text)
   if(profiles.filter(p=>p.split(' ').some(w=>words.has(w))).length>1||text==='Media report')return
   return (await semantic(text)).category
 }
 const terms=safeTerms(text)
 if(!terms)return
 const key=geminiKey()||(process.env.GEMINI_MODEL?process.env.GEMINI_KEY:undefined)
 if(key){
   try{
     const response=await gemini(process.env.GEMINI_MODEL||'gemini-3.1-flash-lite','generateContent',{
       contents:[{parts:[{text:'Classify civic issue keywords in Indore. Use Other if uncertain or multiple distinct issues. Roads includes potholes, Sanitation includes waste, Sewerage includes blocked drains. Keywords: '+terms}]}],
       generationConfig:{temperature:0,responseMimeType:'application/json',responseSchema:{
         type:'OBJECT',properties:{category:{type:'STRING',enum:categories},confidence:{type:'NUMBER'}},required:['category','confidence']
       }}
     },request,key)
     const result=suggestion.parse(JSON.parse(response.candidates[0].content.parts[0].text))
     return result.confidence>=0.8?result.category:undefined
   }catch{return}
 }
 if(groqCategories()){
   const words=tokens(text)
   if(profiles.filter(p=>p.split(' ').some(w=>words.has(w))).length>1)return
   try{
     const response=await request('https://api.groq.com/openai/v1/chat/completions',{
       method:'POST',redirect:'error',signal:AbortSignal.timeout(4500),
       headers:{Authorization:'Bearer '+process.env.GROQ_API_KEY!.trim(),'Content-Type':'application/json'},
       body:JSON.stringify({
         model:'qwen/qwen3.8-27b',reasoning_effort:'none',temperature:0,max_completion_tokens:100,
         response_format:{type:'json_object'},messages:[
           {role:'system',content:'Suggest one civic category from '+categories.join(', ')+'. Return JSON with category and numeric confidence from 0 to 1. If ambiguous return confidence 0.'},
           {role:'user',content:terms}
         ]
       })
     })
     if(!response.ok)return
     const result=suggestion.parse(JSON.parse((await response.json()).choices[0].message.content))
     if(result.confidence>=0.75)return result.category
   }catch{/* Manual selection remains available. */}
   return
 }

}
export async function embedding(text:string){
 if(modelsEnabled()){
   if(/\p{N}/u.test(text)||text==='Media report')return
   return (await semantic(text)).embedding
 }
 const terms=safeTerms(text)
 const model=process.env.GEMINI_EMBEDDING_MODEL
 if(!model||!terms||!process.env.GEMINI_KEY)return localEmbedding(text)
 const raw=await gemini(model,'embedContent',{model:'models/'+model,content:{parts:[{text:terms}]},outputDimensionality:768})
 const values=z.array(z.number().finite()).length(768).parse(raw.embedding.values)
 return {model,vector:JSON.stringify(values)}
}
export function urgency(text:string){
 if(/\b(live wire|exposed wires?|sparks?|electrocution|open manhole|collapsed|injur(?:y|ed))\b|खुला मैनहोल|करंट|चिंगारी|khula manhole|khula taar/iu.test(text))
   return 'Review for severity 5 · possible immediate hazard'
 if(/\b(flooded|overflowing|impassable|no water|sewage overflow)\b|जलभराव|पानी नहीं|paani nahi/iu.test(text))
   return 'Review for severity 4 · possible service disruption'
}
async function fingerprint(data:string){
 const pixels=await sharp(Buffer.from(data.split(',')[1],'base64')).resize(9,8,{fit:'fill'}).greyscale().raw().toBuffer()
 return Array.from({length:64},(_,i)=>{const p=i+Math.floor(i/8);return pixels[p]>pixels[p+1]})
}
export async function assess(db:Database,job:Job){
 const {code,round}=job.payload
 const row=(await db.query<{before:string|null,after:string|null}>(`SELECT r.photo AS before,e.photo AS after FROM evidence e
    JOIN problems p ON p.code=e.code JOIN reports r ON r.id=p.report_id WHERE e.code=$1 AND e.round=$2`,[code,round])).rows[0]
 if(!row)throw Error('Missing evidence')
 let verdict='Inconclusive',reason='Staff review required. Missing before or after photo.',model='dHash-64'
 if(row.before&&row.after){
   const photos=await Promise.all([row.before,row.after].map(value=>readAsset(db,value)))
   const [a,b]=await Promise.all(photos.map(fingerprint))
   const distance=a.filter((bit,i)=>bit!==b[i]).length
   if(distance<=3){verdict='Review required';reason='Photos appear nearly identical. Verify the repair independently.'}
   else reason='Photos differ. A visual change alone cannot verify the repair.'
   if(modelsEnabled()){
     const before=await visual(photos[0]).catch(()=>undefined)
     if(before){
       const after=await visual(photos[1]).catch(()=>undefined)
       reason+=after&&after!==before?' Image categories disagree. Inspect both photos manually.':
         ' Suggested photo categories before / after · '+before+' / '+(after??'unclear')+'.'
       model+=' + CLIP-B32-q8'
     }
   }
 }
 await db.query("INSERT INTO assessments(code,round,verdict,reason,model) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",[code,round,verdict,reason,model])
}
