import {z} from 'zod'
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
// No raw text, metadata or media leaves this process. Only permit civic vocabulary.
const vocabulary=new Set([...Object.values(terms),'sewage','park','power','traffic','signal','school','building','pipe','blocked','overflow','open','dangerous','flood','street','dark','tree','fallen','severe','major','minor'])
export function safeTerms(text:string){return normalize(text).split(' ').filter(w=>vocabulary.has(w)).join(' ')}
async function gemini(model:string,method:string,payload:unknown){
 if(!/^[\w.-]+$/.test(model)||!process.env.GEMINI_KEY)throw Error('AI unavailable')
 const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':'+method,{
   headers:{'x-goog-api-key':process.env.GEMINI_KEY,'Content-Type':'application/json'},method:'POST',
   body:JSON.stringify(payload),signal:AbortSignal.timeout(7000)
 })
 if(!response.ok)throw Error('Model unavailable')
 return response.json()
}
export async function suggest(text:string){
 const terms=safeTerms(text)
 if(!terms||!process.env.GEMINI_MODEL)return
 const response=await gemini(process.env.GEMINI_MODEL,'generateContent',{
   contents:[{parts:[{text:'Categorize civic keywords. Return JSON {category,confidence} with confidence from 0 to 1. Categories '+categories.join(', ')+'. Keywords '+terms}]}],
   generationConfig:{responseMimeType:'application/json',temperature:0}
 })
 const result=z.object({category:z.enum(categories),confidence:z.number().min(0).max(1)}).parse(JSON.parse(response.candidates[0].content.parts[0].text))
 if(result.confidence>=0.75)return result.category
}
export async function embedding(text:string){
 const terms=safeTerms(text)
 const model=process.env.GEMINI_EMBEDDING_MODEL
 if(!model||!terms)return
 const raw=await gemini(model,'embedContent',{model:'models/'+model,content:{parts:[{text:terms}]},outputDimensionality:768})
 const values=z.array(z.number().finite()).length(768).parse(raw.embedding.values)
 return {model,vector:JSON.stringify(values)}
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
 let verdict='Inconclusive',reason='Staff review required. Missing before or after photo.'
 if(row.before&&row.after){
   const [a,b]=await Promise.all([row.before,row.after].map(async value=>fingerprint(await readAsset(db,value))))
   const distance=a.filter((bit,i)=>bit!==b[i]).length
   if(distance<=3){verdict='Review required';reason='Photos appear nearly identical. Verify the repair independently.'}
   else reason='Photos differ. A visual change alone cannot verify the repair.'
 }
 await db.query("INSERT INTO assessments(code,round,verdict,reason,model) VALUES($1,$2,$3,$4,'dHash-64') ON CONFLICT DO NOTHING",[code,round,verdict,reason])
}
