import {readFileSync} from 'node:fs'
import {createClient} from 'redis'
import {poolFor} from '../apps/api/database'
import {scan} from '../apps/api/scan'
import {identityConfig} from '../apps/api/identity'

async function check(){
 const config=identityConfig.parse(process.env)
 const db=poolFor(process.env.DATABASE_URL!)
 try{
   const {cases}=JSON.parse(readFileSync('data/indore-pilot/demo.json','utf8'))
   for(const c of cases){
     const result=await db.query(`SELECT current_user AS role,w.id,r.department
       FROM city_lab.wards w LEFT JOIN city_lab.department_routes r
       ON w.id=r.ward AND r.category=$3
       WHERE ST_Covers(w.boundary,ST_SetSRID(ST_Point($1,$2),4326))`,[c.lng,c.lat,c.category])
     const row=result.rows[0]
     if(result.rows.length!==1||row.role!=='city_lab_app'||row.id!==c.ward||row.department!==c.department)
       throw Error('Check Indore ward import and routing for '+c.id)
   }
 }finally{await db.end()}
 console.log('Indore wards and routes ready')
 const redis=createClient({url:process.env.REDIS_URL,socket:{reconnectStrategy:false,connectTimeout:5000}})
 redis.on('error',()=>console.error('Local Redis unavailable'))
 await redis.connect()
 try{await redis.ping()}finally{redis.destroy()}
 console.log('Redis ready')
 const response=await fetch(config.OIDC_ISSUER+'/.well-known/openid-configuration',{signal:AbortSignal.timeout(5000)})
 if(!response.ok||(await response.json()).issuer!==config.OIDC_ISSUER)throw Error('Check Keycloak realm import')
 console.log('Keycloak discovery ready')
 if(!process.env.CLAMD_URL)throw Error('Missing CLAMD_URL')
 await scan(Buffer.from('Local readiness check'))
 console.log('ClamAV accepted a clean sample')
}
check().catch(error=>{console.error(error.message);process.exitCode=1})
