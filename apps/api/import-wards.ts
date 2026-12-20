import {readFileSync} from 'node:fs'
import {z} from 'zod'
import {poolFor,tenant} from './database'
import {departments} from '../../packages/contracts/operations'
import {categories} from '../../packages/contracts/intake'
const feature=z.object({
 properties:z.object({id:z.string().min(1),name:z.string().min(1),population:z.number().int().nonnegative(),
   routes:z.partialRecord(z.enum(categories),z.enum(departments)).default({})}),
 geometry:z.object({type:z.enum(['Polygon','MultiPolygon']),coordinates:z.array(z.unknown())})
})
async function run(){
 const data=z.object({type:z.literal('FeatureCollection'),features:z.array(feature).min(1)}).parse(JSON.parse(readFileSync(process.argv[2],'utf8')))
 const schema=tenant(process.env.CITY_ID??'')
 if(!process.env.MIGRATION_URL)throw Error('Missing MIGRATION_URL')
 const pool=poolFor(process.env.MIGRATION_URL)
 const tx=await pool.connect()
 try{
   await tx.query('BEGIN')
   await tx.query('SET LOCAL search_path TO '+schema+',public')
   for(const {geometry,properties:p} of data.features){
     await tx.query(`INSERT INTO wards VALUES($1,$2,$3,ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4::text),4326)))
       ON CONFLICT(id) DO UPDATE SET name=excluded.name,population=excluded.population,boundary=excluded.boundary`,[p.id,p.name,p.population,JSON.stringify(geometry)])
     await tx.query('DELETE FROM department_routes WHERE ward=$1',[p.id])
     for(const [category,department] of Object.entries(p.routes))await tx.query('INSERT INTO department_routes VALUES($1,$2,$3)',[p.id,category,department])
   }
   await tx.query('COMMIT')
 }catch(e){await tx.query('ROLLBACK');throw e}
 finally{tx.release();await pool.end()}
}
run().catch(e=>{console.error(e.message);process.exitCode=1})
