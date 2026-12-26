import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {semantic,visual,modelsEnabled} from '../apps/api/local-ai'
import {assess,embedding,suggest} from '../apps/api/intelligence'
import {advance} from '../packages/modules/intake'
import {randomUUID} from 'node:crypto'
import {openStore} from '../apps/api/store'
import {drain} from '../apps/api/jobs'

async function check(){
 process.env.LOCAL_AI='1'
 assert.ok(modelsEnabled(),'Run this check in local mode')
 const dir='data/indore-pilot/'
 const {cases}=JSON.parse(readFileSync(dir+'demo.json','utf8'))
 assert.equal(cases.length,9)
 let top=0,accepted=0,correct=0
 for(const {text,category} of cases){
   const model=await semantic(text)
   const result=advance({step:'describe'},text).category??await suggest(text)
   assert.equal(result,category)
   const vector=await embedding(text)
   assert.equal(vector?.model,'e5-small-q8-v1')
   assert.equal(JSON.parse(vector!.vector).length,768)
   top+=Number(model.top===category)
   accepted+=Number(!!model.category)
   correct+=Number(model.category===category)
   console.log(category,'| E5 top:',model.top,'| suggestion:',model.category??'manual','| combined:',result)
 }
 console.log('E5 top',top,'of 9, accepted',accepted,'correct',correct)
 const sample=(stage:string)=>'data:image/jpeg;base64,'+readFileSync(dir+'test-1-'+stage+'.jpg').toString('base64')
 for(const stage of ['before','after'])console.log('CLIP',stage,await visual(sample(stage))??'manual')
 assert.equal(await embedding('Road 24'),undefined)
 assert.equal(await suggest('please help me'),undefined)
 assert.equal(await suggest('refuse has piled up'),'Sanitation')
 const {db,work,send}=await openStore()
 try{
   const session=randomUUID()
   let version=0
   for(const input of ['Yes',cases[0].text,'Yes','Sirpur'])
     await send({session,input,version:version++,message:randomUUID()})
   const {code}=await send({session,input:'Yes',version,message:randomUUID(),photo:sample('before')})
   assert.ok(code)
   assert.equal((await db.query('SELECT model FROM search_features')).rows[0].model,'e5-small-q8-v1')
   const detail=()=>work.detail('Supervisor',code)
   const officer='Asha Rao'
   await work.change({role:'Dispatcher',action:'assign',code,officer,version:(await detail()).version,note:''})
   await work.change({role:officer,action:'start',code,version:(await detail()).version,note:''})
   await work.change({role:officer,action:'proof',code,version:(await detail()).version,note:'Synthetic repair evidence',photo:sample('after')})
   await drain(db,async job=>{if(job.kind==='assess')await assess(db,job)})
   const result=await detail()
   assert.equal(result.state,'Evidence review')
   assert.ok(result.photoHint&&result.proof[0].reason)
   console.log('Staff review:',result.photoHint,result.proof[0].reason)
 }finally{await db.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
