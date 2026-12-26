import {readFileSync} from 'node:fs'
import {poolFor,tenant,migrations} from './database'

async function migrate(){
 const city=tenant(process.env.CITY_ID??'')
 const role=city+'_app'
 const db=poolFor(process.env.MIGRATION_URL!)
 const client=await db.connect()
 try{
   await client.query('BEGIN')
   await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',[city])
   await client.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC')
   for(const ext of ['postgis','vector','pg_trgm'])await client.query('CREATE EXTENSION IF NOT EXISTS '+ext+' WITH SCHEMA public')
   const check=await client.query('SELECT rolsuper,rolbypassrls,rolcreaterole FROM pg_roles WHERE rolname=$1',[role])
   if(!check.rowCount||Object.values(check.rows[0]).some(Boolean))throw Error('Provision a restricted login named '+role)
   await client.query('CREATE SCHEMA IF NOT EXISTS '+city)
   await client.query('SET LOCAL search_path TO '+city+',public')
   await client.query('CREATE TABLE IF NOT EXISTS migration_history(name text PRIMARY KEY,applied_at timestamptz DEFAULT now())')
   for(const {name,sql} of migrations()){
     if((await client.query('SELECT 1 FROM migration_history WHERE name=$1',[name])).rowCount)continue
     await client.query(sql)
     await client.query('INSERT INTO migration_history(name) VALUES($1)',[name])
   }
   await client.query(readFileSync('db/spatial.sql','utf8'))
   await client.query('ALTER VIEW cases SET (security_invoker=true)')
   await client.query('GRANT USAGE ON SCHEMA '+city+' TO '+role)
   await client.query('GRANT SELECT ON cases TO '+role)
   await client.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA '+city+' TO '+role)
   const tables=await client.query("SELECT tablename FROM pg_tables WHERE schemaname=$1 AND tablename<>'migration_history'",[city])
   for(const {tablename:t} of tables.rows){
     if(!/^[a-z_]+$/.test(t))throw Error('Unexpected table name')
     await client.query('ALTER TABLE '+t+' ENABLE ROW LEVEL SECURITY')
     await client.query('DROP POLICY IF EXISTS city_boundary ON '+t)
     await client.query(`CREATE POLICY city_boundary ON ${t} TO ${role} USING (current_user='${role}') WITH CHECK (current_user='${role}')`)
     const immutable=['audit_reads','problem_status_events','snapshots','votes','repair_disputes','evidence','clips','inbox','memberships']
     const permissions=['wards','department_routes'].includes(t)?'SELECT':immutable.includes(t)?'SELECT,INSERT':'SELECT,INSERT,UPDATE'
     await client.query('GRANT '+permissions+' ON '+t+' TO '+role)
   }
   await client.query('GRANT DELETE ON clips TO '+role)
   await client.query('GRANT UPDATE(comment,photo) ON votes TO '+role)
   await client.query('GRANT UPDATE(comment,photo) ON repair_disputes TO '+role)
   await client.query('COMMIT')
 }catch(e){await client.query('ROLLBACK');throw e}
 finally{client.release();await db.end()}
}
if(!process.env.MIGRATION_URL)throw Error('Missing MIGRATION_URL')
migrate().catch(e=>{console.error(e.message);process.exitCode=1})
