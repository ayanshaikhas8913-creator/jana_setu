import {createClient} from 'redis'
import {poolFor} from '../apps/api/database'
import {scan} from '../apps/api/scan'
import {identityConfig} from '../apps/api/identity'

async function check(){
 const config=identityConfig.parse(process.env)
 const db=poolFor(process.env.DATABASE_URL!)
 try{
   const result=await db.query("SELECT current_user AS role FROM city_lab.wards WHERE id='sample' AND ST_Covers(boundary,ST_SetSRID(ST_Point(76.05,22.96),4326))")
   if(result.rows[0]?.role!=='city_lab_app')throw Error('Expected restricted account and demo ward')
 }finally{await db.end()}
 console.log('PostGIS demo ward ready')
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
