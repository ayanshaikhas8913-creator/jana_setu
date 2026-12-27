import {PGlite} from '@electric-sql/pglite'
import {pg_trgm} from '@electric-sql/pglite/contrib/pg_trgm'
import {vector} from '@electric-sql/pglite/vector'
import {Pool} from 'pg'
import {readFileSync,readdirSync} from 'node:fs'

export interface Query {
 query<T=Record<string,unknown>>(sql:string,args?:unknown[]):Promise<{rows:T[]}>
}
export interface Database extends Query {
 transaction<T>(run:(tx:Query)=>Promise<T>):Promise<T>
 exec(sql:string):Promise<unknown>
 close():Promise<void>
}
export function tenant(value:string){
 if(!/^[a-z][a-z0-9_]{1,30}$/.test(value))throw Error('Invalid municipality slug')
 return 'city_'+value
}
export const migrations=()=>readdirSync('db/migrations').filter(x=>/^\d+_.*\.sql$/.test(x)).sort().map(name=>({name,sql:readFileSync('db/migrations/'+name,'utf8')}))
export function poolFor(url:string){
 const dest=new URL(url)
 if([...dest.searchParams.keys()].some(k=>k.startsWith('ssl')))throw Error('Set DB_CA_PATH instead of connection-string SSL options')
 const local=['localhost','127.0.0.1','[::1]'].includes(dest.hostname)
 const pool=new Pool({connectionString:url,max:8,connectionTimeoutMillis:5000,idleTimeoutMillis:30000,statement_timeout:20000,
   ssl:local&&!process.env.DB_CA_PATH&&!process.env.DB_CA_PEM?false:{rejectUnauthorized:true,ca:process.env.DB_CA_PATH?readFileSync(process.env.DB_CA_PATH,'utf8'):process.env.DB_CA_PEM?.replaceAll('\\n','\n')}})
 // An idle socket or a checked-out client can disconnect between queries.
 pool.on('error',()=>console.error('Database pool lost an idle connection'))
 pool.on('connect',client=>client.on('error',()=>console.error('Database connection interrupted')))
 return pool
}
export async function database(path?:string,connection?:string):Promise<Database>{
 if(!connection){
   const db=new PGlite({dataDir:path,extensions:{pg_trgm,vector}})
   await db.exec('CREATE EXTENSION IF NOT EXISTS pg_trgm; CREATE EXTENSION IF NOT EXISTS vector;')
   for(const {sql} of migrations())await db.exec(sql)
   return db
 }
 const schema=tenant(process.env.CITY_ID??'')
 const pool=poolFor(connection)
 const identity=await pool.query('SELECT current_user AS name,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user')
 const role=identity.rows[0]
 if(role?.name!==schema+'_app'||role.rolsuper||role.rolbypassrls){
   await pool.end()
   throw Error('Database role does not match assigned municipality')
 }
 async function transaction<T>(run:(tx:Query)=>Promise<T>){
   const client=await pool.connect()
   let discard=false
   try{
     await client.query('BEGIN')
     await client.query('SET LOCAL search_path TO '+schema+',public')
     const result=await run({async query<T>(sql:string,args?:unknown[]){
       const res=await client.query(sql,args)
       return {rows:res.rows as T[]}
     }})
     await client.query('COMMIT')
     return result
   }catch(e){
     try{await client.query('ROLLBACK')}catch{discard=true}
     throw e
   }finally{client.release(discard)}
 }
 return {transaction,query:<T>(sql:string,args?:unknown[])=>transaction(tx=>tx.query<T>(sql,args)),
    exec:sql=>transaction(tx=>tx.query(sql)),close:()=>pool.end()}
}
