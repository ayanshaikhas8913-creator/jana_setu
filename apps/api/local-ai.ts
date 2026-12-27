import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import sharp from 'sharp'
import {categories} from '../../packages/contracts/intake'

const labels=[
 'a damaged road surface with potholes and cracks',
 'a leaking water supply pipe or broken tap',
 'a pile of uncollected garbage and litter',
 'a broken street lamp on a dark street',
 'a blocked drain or overflowing sewage manhole',
 'a damaged playground or neglected public garden',
 'a broken traffic signal at a busy intersection',
 'a damaged electrical transformer or exposed power lines',
 'a damaged school, hospital or public building entrance',
 'an ordinary scene with no visible civic issue'
]
const root=resolve('.local/ai')
export const modelsEnabled=()=>process.env.LOCAL_AI==='1'&&(process.env.JANASETU_MODE!=='hosted'||(process.env.CONTAINER==='1'&&!!process.env.CLAMD_URL))
function runtime(){
 if(!modelsEnabled())throw Error('Local AI disabled')
 const lib=createRequire(resolve(root,'package.json'))('@huggingface/transformers')
 lib.env.allowRemoteModels=false
 lib.env.localModelPath=resolve(root,'models')+'/'
 return lib
}
const options={local_files_only:true,dtype:'q8',session_options:{intraOpNumThreads:2,interOpNumThreads:1}}
type Recognizer=(audio:Float32Array,settings:Record<string,unknown>)=>Promise<{text:string}>
let whisper:Promise<Recognizer>|undefined
let listening=false
export async function recognize(audio:Float32Array,language?:'hi'|'en'){
 if(listening)throw Error('Transcriber busy')
 listening=true
 try{
   whisper??=runtime().pipeline('automatic-speech-recognition','Xenova/whisper-base',options) as Promise<Recognizer>
   const model=await whisper
   const result=await model(audio,{language,task:'transcribe',chunk_length_s:30,stride_length_s:4,max_new_tokens:160})
   return result.text.trim()
 }finally{listening=false}
}
type Extractor=(text:string[],options:{pooling:'mean',normalize:true})=>Promise<{tolist():number[][]}>
type Vision=(image:unknown,labels:string[])=>Promise<{score:number,label:string}[]>
let extractor:Promise<Extractor>|undefined,vision:Promise<Vision>|undefined
let prototypes:Promise<number[][]>|undefined

async function vectors(text:string[]):Promise<number[][]>{
 extractor??=runtime().pipeline('feature-extraction','Xenova/multilingual-e5-small',options) as Promise<Extractor>
 const model=await extractor
 const output=await model(text.map(value=>'query: '+value),{pooling:'mean',normalize:true})
 const values:number[][]=output.tolist()
 if(values.length!==text.length||values.some(v=>v.length!==384||!v.every(Number.isFinite)))throw Error('Invalid E5 output')
 return values
}

export async function semantic(text:string){
 const [vector]=await vectors([text])
 prototypes??=vectors(labels)
 const scores=(await prototypes).map((v,i)=>({category:categories[i],score:v.reduce((sum,x,j)=>sum+x*vector[j],0)}))
 scores.sort((a,b)=>b.score-a.score)
 const first=scores[0]
 const category=first.category!=='Other'&&first.score>=0.80&&first.score-scores[1].score>=0.025?first.category:undefined
 // Zero padding preserves cosine similarity in the existing vector(768) column.
 return {category,top:first.category,margin:first.score-scores[1].score,embedding:{model:'e5-small-q8-v1',vector:JSON.stringify([...vector,...Array(384).fill(0)])}}
}

export async function visual(photo:string){
 const lib=runtime()
 vision??=lib.pipeline('zero-shot-image-classification','Xenova/clip-vit-base-patch32',options) as Promise<Vision>
 const model=await vision
 // Decode with the app's Sharp build so the optional runtime never mixes libvips versions.
 const pixels=await sharp(Buffer.from(photo.split(',')[1],'base64'),{limitInputPixels:160000})
   .resize(224,224,{fit:'cover',kernel:'cubic'}).removeAlpha().toColourspace('srgb').raw().toBuffer()
 const image=new lib.RawImage(new Uint8Array(pixels),224,224,3)
 const scores:{score:number,label:string}[]=await model(image,labels)
 const first=scores[0]
 const category=categories[labels.indexOf(first.label)]
 if(category&&category!=='Other'&&first.score>=0.55&&first.score-scores[1].score>=0.20)return category
}
