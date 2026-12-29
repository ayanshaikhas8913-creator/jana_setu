import {serviceRule} from './management'
import {stage} from './assets'
import {embedding,localEmbedding,normalize,suggest} from './intelligence'
import {clip,validateClip} from './media'
import {snapshot} from './operations'
import {image,cleanPhoto} from './photo'
import {workflow,record} from './work'
import {database} from './database'
import {createHash,randomUUID} from 'node:crypto'
import {z} from 'zod'
import {categories,indoreWards,type Draft,type Reply,type Tracking} from '../../packages/contracts/intake'
import {advance,departmentFor,issueCategory,InvalidInput} from '../../packages/modules/intake'

export const command=z.object({session:z.uuid(),message:z.uuid(),version:z.number().int().nonnegative(),
  autoRoute:z.boolean().optional(),mediaCategory:z.enum(categories).optional(),conflict:z.boolean().optional(),photo:image.optional(),clip:clip.optional(),pin:z.object({x:z.number().int().min(0).max(1000),y:z.number().int().min(0).max(600)}).strict().optional(),input:z.string().trim().min(1).max(500)}).strict()
export const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
export class Conflict extends Error {}
export async function openStore(path?:string,connection?:string){
  const db=await database(path,connection)
  await db.transaction(async tx=>{
    const missing=await tx.query<{code:string}>('SELECT code FROM problems p WHERE NOT EXISTS(SELECT 1 FROM snapshots s WHERE s.code=p.code)')
    for(const {code} of missing.rows)await snapshot(tx,code)
  })
  async function receipt(result:Reply){
      if(result.step!=='done')return result
      const primary=await db.query<{session_id:string}>('SELECT session_id FROM problems JOIN reports ON reports.id=report_id WHERE code=$1',[result.code])
      return {...result,token:hash('tracking:'+primary.rows[0].session_id)}
  }
  return {
    db,work:workflow(db,!!connection),
    async send(c:z.infer<typeof command>,channelSender?:string):Promise<Reply>{
      const digest=hash(JSON.stringify(c))
      const token=hash('tracking:'+c.session)
      const previous=(await db.query<{draft:Draft}>('SELECT draft FROM intake_sessions WHERE id=$1 AND version=$2',[c.session,c.version])).rows[0]?.draft
      if(c.photo||c.clip){
        const prior=(await db.query<{request_digest:string,response:Reply}>('SELECT request_digest,response FROM inbox WHERE message_id=$1',[c.message])).rows[0]
        if(prior){
          if(prior.request_digest!==digest)throw new Conflict()
          return receipt(prior.response)
        }
        if(previous?.step!=='location'||advance(previous,c.input).step!=='done')throw new InvalidInput()
      }
      const photo=await cleanPhoto(c.photo)
      const mime=await validateClip(c.clip)
      const proposal=previous?.step==='describe'&&!c.conflict&&!issueCategory(c.input)&&c.input!=='Media report'
        ?await suggest(c.input).catch(()=>undefined):undefined
      const description=previous?.step==='location'&&/^(yes|हाँ|हां)$/i.test(c.input)?previous.description:undefined
      const vector=description?await embedding(description).catch(()=>localEmbedding(description)):undefined
      const result=await db.transaction(async tx=>{
        if(connection)await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',[c.session])
        const prior=(await tx.query<{request_digest:string,response:Reply}>('SELECT * FROM inbox WHERE message_id=$1',[c.message])).rows[0]
        if(prior){
          if(prior.request_digest!==digest) throw new Conflict()
          return prior.response
        }
        const row=(await tx.query<{draft:Draft,version:number}>('SELECT draft,version FROM intake_sessions WHERE id=$1 FOR UPDATE',[c.session])).rows[0]
        if((row?.version??0)!==c.version) throw new Conflict()
        let draft:Draft
        if((row?.draft.step==='locate'||row?.draft.step==='location')&&c.input==='change-category'){
          draft={step:'select',description:row.draft.description,consent:row.draft.consent}
        }else if(row?.draft.step==='locate'&&c.input.startsWith('gps:')&&connection){
          const pair=c.input.slice(4).split(',')
          if(pair.length!==2||pair.some(x=>!x.trim()))throw new InvalidInput()
          const [lat,lng]=pair.map(Number)
          if(!(Math.abs(lat)<=90&&Math.abs(lng)<=180))throw new InvalidInput()
          const matches=await tx.query<{name:string,department:string,population:number}>(`SELECT w.name,r.department,w.population FROM wards w
            LEFT JOIN department_routes r ON w.id=r.ward AND r.category=$3
            WHERE w.id LIKE 'indore-%' AND w.name=ANY($4::text[]) AND ST_Covers(w.boundary,ST_SetSRID(ST_Point($1,$2),4326)) LIMIT 2`,[lng,lat,row.draft.category,indoreWards])
          if(matches.rows.length!==1)throw new InvalidInput()
          const {name,department,population}=matches.rows[0]
          draft={...row.draft,step:'location',place:name,gps:{lat,lng,ward:name,department,population}}
        }else{
          if(connection&&process.env.JANASETU_MODE==='hosted'&&row?.draft.step==='locate')throw new InvalidInput()
          draft=advance(row?.draft??{step:'consent'},c.input)
          if(draft.step==='locate')delete draft.gps
        }
        if(draft.step==='select'&&proposal&&previous?.step==='describe'){
          draft.step='category'
          draft.category=proposal
        }
        if(c.autoRoute&&previous?.step==='describe'){
          const conflicting=c.conflict||(c.mediaCategory&&draft.category&&draft.category!==c.mediaCategory)
          draft.category=conflicting?'Other':draft.category??c.mediaCategory??'Other'
          draft.suggested=true
          draft.step='locate'
        }
        const {step,category,place}=draft
        const department=category?(draft.gps?draft.gps.department||'General triage':departmentFor(category)):undefined
        const reply:Reply={step,category,place,version:c.version+1}
        if(department)reply.department=department
        await tx.query('INSERT INTO intake_sessions(id,version,draft) VALUES ($1,$2,$3) ON CONFLICT(id) DO UPDATE SET version=excluded.version,draft=excluded.draft',[c.session,reply.version,JSON.stringify(step==='done'?{step}:draft)])
        if(step==='done'){
          if(!indoreWards.some(ward=>ward===place))throw new InvalidInput()
          const report=randomUUID()
          if(connection)await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',[category+'|'+place])
          const gps=draft.gps
          const area=gps?'ST_DWithin(base.point,ST_SetSRID(ST_Point($9,$10),4326)::geography,150) AND $4::int IS NULL AND $5::int IS NULL':
            '((base.pin_x IS NULL AND $4::int IS NULL) OR ((base.pin_x-$4::int)^2+(base.pin_y-$5::int)^2 <= 22500))'+(connection?' AND base.point IS NULL':'')
          const normalized=normalize(draft.description!)
          const match=(await tx.query<{code:string,state:string,owner_name:string,department:string}>(`
            SELECT code,state,owner_name,department FROM cases
            WHERE $3::text <> 'Media report' AND category=$1 AND location=$2 AND (
              lower(description)=lower($3) OR EXISTS(
                SELECT 1 FROM search_features sf WHERE sf.report_id=cases.report_id
                  AND length($6::text)>5 AND (sf.normalized=$6 OR
                  (similarity(sf.normalized,$6)>=0.70 AND sf.model=$7 AND 1-(sf.embedding <=> $8::vector)>=0.86))
              ))
            AND EXISTS(SELECT 1 FROM reports base WHERE base.id=cases.report_id AND
              ${area})
            AND ((state <> 'Resolved' AND registered_at >= now()-interval '21 days')
              OR (state='Resolved' AND closed_at >= now()-interval '45 days'))
            ORDER BY (state='Resolved'), registered_at DESC LIMIT 1`,[category,place,draft.description,c.pin?.x??null,c.pin?.y??null,normalized,vector?.model??null,vector?.vector??null,...(gps?[gps.lng,gps.lat]:[])])).rows[0]
          const duplicate=match && match.state!=='Resolved'
          reply.code=duplicate?match.code:'JS-'+report.slice(0,8).toUpperCase()
          if(duplicate)reply.department=match.department
          if(duplicate&&channelSender){
            const linked=await tx.query('SELECT 1 FROM subscribers WHERE sender=$1 AND code=$2',[channelSender,reply.code])
            if(linked.rows.length){
              await tx.query('INSERT INTO inbox VALUES ($1,$2,$3)',[c.message,digest,JSON.stringify(reply)])
              return reply
            }
          }
          await tx.query('INSERT INTO reports(id,session_id,description,category,location,consent_version,category_confirmed,location_confirmed) VALUES ($1,$2,$3,$4,$5,$6,$7,true)',[report,c.session,draft.description,category,place,draft.consent,draft.confirmed])
          await tx.query('INSERT INTO search_features(report_id,normalized,model,embedding) VALUES($1,$2,$3,$4::vector)',[report,normalized,vector?.model??null,vector?.vector??null])
          if(mime)await tx.query('INSERT INTO clips(id,report_id,mime,content) VALUES($1,$2,$3,$4)',[randomUUID(),report,mime,await stage(tx,c.clip!,mime)])
          if(gps)await tx.query('UPDATE reports SET point=ST_SetSRID(ST_Point($1,$2),4326)::geography WHERE id=$3',[gps.lng,gps.lat,report])
          if(c.pin&&!gps)await tx.query('UPDATE reports SET pin_x=$1,pin_y=$2 WHERE id=$3',[c.pin.x,c.pin.y,report])
          if(photo)await tx.query('UPDATE reports SET photo=$1 WHERE id=$2',[await stage(tx,photo),report])
          if(duplicate){
            await record(tx,reply.code,'Report linked','System')
          }else{
          if(!department)throw new InvalidInput()
          const rule=await serviceRule(tx,department)
          await tx.query("INSERT INTO problems(code,report_id,token_digest,ward,department,due_at,extension_hours) VALUES ($1,$2,$3,$4,$5,now()+make_interval(hours=>$6),$7)",[reply.code,report,hash(token),gps?.ward??place,department,rule.hours,rule.extension])
          await tx.query("INSERT INTO problem_status_events(code,seq,kind) VALUES ($1,1,'Registered')",[reply.code])
          if(match){
            await tx.query('UPDATE problems SET previous_code=$2,excluded=$3 WHERE code=$1',[reply.code,match.code,match.owner_name])
            await record(tx,reply.code,'Repeat issue flagged','System')
          }
          }
          await tx.query('INSERT INTO memberships(report_id,code,match_reason) VALUES ($1,$2,$3)',[report,reply.code,duplicate?(c.pin?'Category and text match within 150 m':'Category, text and landmark match'):'Original report'])
          await snapshot(tx,reply.code)
        }
        await tx.query('INSERT INTO inbox VALUES ($1,$2,$3)',[c.message,digest,JSON.stringify(reply)])
        return reply
      })
      return receipt(result)
    },
    async track(token:string){
      return (await db.query<Tracking>('SELECT code,category,ward,department,state,registered_at,due_at FROM problems JOIN reports ON reports.id=report_id WHERE token_digest=$1',[hash(token)])).rows[0]
    }
  }
}
