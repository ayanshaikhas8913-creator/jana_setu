import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {database} from '../apps/api/database'

async function verify(){
 if(!process.env.DATABASE_URL)throw Error('A PostGIS connection is required')
 const db=await database(undefined,process.env.DATABASE_URL)
 try{
   const read=(file:string)=>JSON.parse(readFileSync('data/indore-pilot/'+file,'utf8'))
   const {cases}=read('demo.json')
   const {features}=read('wards.geojson')
   for(const {properties:p} of features)
     cases.push({id:p.id,ward:p.id,lat:p.center[0],lng:p.center[1],category:'Roads',department:p.routes.Roads})
   const result=await db.query(`
     WITH shapes AS (
       SELECT f->'properties' AS p,ST_SetSRID(ST_GeomFromGeoJSON((f->'geometry')::text),4326) AS boundary
       FROM json_array_elements($1::json) f
     )
     SELECT c->>'id' AS id,p->>'id' AS ward,p->'routes'->>(c->>'category') AS department
     FROM json_array_elements($2::json) c JOIN shapes ON ST_IsValid(boundary)
       AND ST_Covers(boundary,ST_SetSRID(ST_Point((c->>'lng')::float,(c->>'lat')::float),4326))`,
     [JSON.stringify(features),JSON.stringify(cases)])
   assert.equal(result.rows.length,cases.length)
   for(const {id,ward,department} of cases)
     assert.deepEqual(result.rows.filter(r=>r.id===id),[{id,ward,department}])
   console.log('Verified',cases.length,'sample locations and routes without modifying city data')
 }finally{await db.close()}
}
verify().catch(error=>{console.error(error.message);process.exitCode=1})
