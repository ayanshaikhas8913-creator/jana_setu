import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openStore} from '../apps/api/store'
import {linkReport} from '../apps/api/report-links'
import {InvalidInput} from '../packages/modules/intake'

async function main(){
 if(process.env.CITY_ID!=='fixture'||!process.env.DATABASE_URL)throw Error('Use the isolated fixture database')
 const store=await openStore(undefined,process.env.DATABASE_URL)
 try{
   const session=randomUUID()
   let version=0
   const send=(input:string)=>store.send({session,input,message:randomUUID(),version})
   for(const input of ['Yes','Pothole on road','Yes'])version=(await send(input)).version
   await assert.rejects(send('gps:0,0'),InvalidInput)
   await assert.rejects(send('gps:22.96,76.05'),InvalidInput)
   version=(await send('gps:22.705574,75.812219')).version
   const receipt=await send('Yes')
   const {code}=await linkReport(store.db,{action:'issue',session})
   const redeem=()=>linkReport(store.db,{action:'redeem',code:code!})
   const attempts=await Promise.allSettled([redeem(),redeem()])
   assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1)
   assert.ok(attempts.some(a=>a.status==='rejected'&&a.reason.status===403))
   const record=await store.work.detail('Dispatcher',receipt.code!)
   assert.equal(record.ward,'Sirpur')
   assert.equal(record.department,'Public Works')
   assert.equal(record.reports[0].latitude,22.705574)
   assert.equal(record.reports[0].longitude,75.812219)
   await store.work.change({role:'Dispatcher',code:record.code,version:record.version,action:'assign',officer:'Dev Shah',note:''})
   await assert.rejects(store.db.query('SELECT * FROM city_second.problems'))
   await assert.rejects(store.db.query("UPDATE problem_status_events SET kind='Changed'"))
   console.log('PostGIS, assignment and tenant boundaries verified')
 }finally{await store.db.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
