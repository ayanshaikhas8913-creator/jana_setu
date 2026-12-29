import {randomBytes,randomUUID} from 'node:crypto'
import {database} from './database'
import {snapshot} from './operations'
import {serviceRule} from './management'
import {indoreWards,categories} from '../../packages/contracts/intake'
import {officers} from '../../packages/contracts/work'

// Stable case numbers make repeat runs additive. Never update a case already handled by staff.
const samples:[typeof categories[number],string][]=[
 ['Roads','Deep pothole near the bus stop'],
 ['Sanitation','Bins overflowing outside the vegetable market'],
 ['Water supply','Water leaking from a public tap'],
 ['Streetlights','Two streetlights out along the footpath'],
 ['Sewerage','Blocked drain beside the playground'],
 ['Roads','Broken paving on the pedestrian crossing'],
 ['Water supply','Low pressure at the community standpipe'],
 ['Traffic','Crossing signal stuck on red'],
 ['Sanitation','Missed waste collection in the service lane'],
 ['Parks','Fallen branch blocking the walking path'],
 ['Roads','Uneven road surface outside the clinic'],
 ['Streetlights','Flickering lamp at the junction'],
 ['Sanitation','Litter beside the community hall'],
 ['Water supply','Broken valve near the public garden'],
 ['Sewerage','Silt collecting in the storm drain']
]
async function seed(){
 if(process.env.CITY_ID!=='indore'||!process.env.DATABASE_URL||!process.argv.includes('--indore-preview'))throw Error('Indore preview connection and explicit preview flag required')
 const db=await database(undefined,process.env.DATABASE_URL)
 try{
  return await db.transaction(async tx=>{
   await tx.query("SELECT pg_advisory_xact_lock(hashtext('indore-preview-v1'))")
   let inserted=0
   for(const [i,[category,title]] of samples.entries()){
    const code='JS-DE00'+String(i+1).padStart(4,'0')
    if((await tx.query('SELECT 1 FROM problems WHERE code=$1',[code])).rows.length)continue
    const ward=indoreWards[i%indoreWards.length],officer=officers[(i+Math.floor(i/3))%3]
    const department=category==='Roads'?'Public Works':category
    const rule=await serviceRule(tx,department)
    const session=randomUUID(),report=randomUUID()
    const at=(offset:number)=>new Date(Date.now()-(2+i*2+Math.max(0,i-8)*20-offset)*3600000)
    const events=['Registered','Assigned','In progress','Evidence review','Awaiting citizen','Resolved']
    const count=i<3?1:i<6?2:i<9?3:6
    const resolved=count===6
    await tx.query(`INSERT INTO intake_sessions(id,version,draft,created_at) VALUES($1,5,'{"step":"done"}',$2)`,[session,at(0)])
    await tx.query(`INSERT INTO reports(id,session_id,description,category,location,consent_version,category_confirmed,location_confirmed,registered_at)
      VALUES($1,$2,$3,$4,$5,'synthetic-preview-v1',true,true,$6)`,[report,session,'[Demo] '+title,category,ward,at(0)])
    await tx.query(`INSERT INTO problems(code,report_id,token_digest,ward,department,state,due_at,extension_hours,version,severity,owner_name,round,closed_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [code,report,randomBytes(32).toString('hex'),ward,department,events[count-1],at(rule.hours),rule.extension,count,1+(i*3+3)%5,count>1?officer:null,resolved?1:0,resolved?at(5):null])
    await tx.query("INSERT INTO memberships(report_id,code,match_reason) VALUES($1,$2,'Original report')",[report,code])
    const actors=['System','Dispatcher',officer,officer,'Supervisor','Citizen']
    for(let seq=1;seq<=count;seq++)await tx.query(`INSERT INTO problem_status_events(code,seq,kind,actor,note,at)
      VALUES($1,$2,$3,$4,'Synthetic pilot event',$5)`,[code,seq,events[seq-1],actors[seq-1],at(seq-1)])
    if(resolved){
     await tx.query("INSERT INTO evidence(code,round,notes,submitted_at) VALUES($1,1,'[Demo] Work completed and site checked.',$2)",[code,at(3)])
     await tx.query("INSERT INTO votes(code,round,report_id,answer,at) VALUES($1,1,$2,true,$3)",[code,report,at(5)])
    }
    await snapshot(tx,code)
    inserted++
   }
   return inserted
  })
 }finally{await db.close()}
}
seed().then(n=>console.log('Demo cases added',n)).catch(err=>{console.error('Preview seed failed',err.code??err.name);process.exitCode=1})
