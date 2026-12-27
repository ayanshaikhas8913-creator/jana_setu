import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {cpSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openStore} from '../apps/api/store'
import {manage} from '../apps/api/management'
import {Denied} from '../apps/api/work'
import {normalize,safeTerms} from '../apps/api/intelligence'

test('officer capacity, department SLA and restart preserve existing links',async()=>{
 const path=mkdtempSync(join(tmpdir(),'janasetu-test-'))
 const copy=join(path,'restored')
 const original=join(path,'original')
 let store=await openStore(original)
 try{
   const manager=(body:Parameters<typeof manage>[2])=>manage(store.db,'Supervisor',body)
   await manager({action:'deadline',department:'Public Works',hours:36,extension:6,revision:0})
   await manager({action:'officer',name:'Asha Rao',capacity:1,resources:'crew',available:false,specialty:'Public Works',revision:1})
   const session=randomUUID()
   let version=0
   const send=(input:string)=>store.send({input,session,message:randomUUID(),version:version++})
   for(const input of ['yes','road repair','yes','Chandan Nagar'])await send(input)
   const {code,token}=await send('yes')
   const c=await store.work.detail('Dispatcher',code!)
   assert.equal(c.extension_hours,6)
   assert.equal(Date.parse(c.due_at)-Date.parse(c.registered_at),36*3600000)
   assert.ok(!c.choices.some(o=>o.name==='Asha Rao'))
   await assert.rejects(store.work.change({role:'Dispatcher',action:'assign',code:code!,version:c.version,note:'',officer:'Asha Rao'}),Denied)
   await store.db.close()
   cpSync(original,copy,{recursive:true})
   store=await openStore(copy)
   assert.equal((await store.track(token!)).code,code)
 }finally{
   await store.db.close()
   rmSync(path,{recursive:true,force:true})
 }
})
test('AI inputs use only approved civic vocabulary',()=>{
 assert.equal(normalize('road pothole'),normalize('सड़क पर गड्ढा है'))
 assert.equal(safeTerms('water leak at private place +91 9999999999'), 'leak water')
})
