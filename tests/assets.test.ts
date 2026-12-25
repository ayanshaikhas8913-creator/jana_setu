import test from 'node:test'
import assert from 'node:assert/strict'
import {database} from '../apps/api/database'
import {readAsset,stage} from '../apps/api/assets'
import {wav} from './fixture'

test('a failed submission leaves no upload, pending media is readable and withdrawal denies access',async t=>{
 const db=await database()
 t.after(()=>db.close())
 const original=process.env.MEDIA_EMAIL
 t.after(()=>{
   if(original===undefined)delete process.env.MEDIA_EMAIL
   else process.env.MEDIA_EMAIL=original
 })
 process.env.MEDIA_EMAIL='fixture@example.invalid'
 const content=wav()
 await assert.rejects(db.transaction(async tx=>{
   await stage(tx,content,'audio/wav')
   throw Error('rollback')
 }),/rollback/)
 assert.equal((await db.query('SELECT id FROM media_assets')).rows.length,0)
 assert.equal((await db.query("SELECT id FROM jobs WHERE kind='media'")).rows.length,0)
 const ref=await db.transaction(tx=>stage(tx,content,'audio/wav'))
 assert.equal(await readAsset(db,ref),content)
 assert.equal(await readAsset(db,content),content)
 await db.query('UPDATE media_assets SET withdrawn=true,pending=null')
 await assert.rejects(readAsset(db,ref),/Service Unavailable/)
})
