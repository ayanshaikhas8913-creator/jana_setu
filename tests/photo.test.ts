import {test} from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {cleanPhoto} from '../apps/api/photo'

test('reject corrupt and blank photos, strip metadata from valid photos',async()=>{
 const url=(data:Buffer)=>'data:image/jpeg;base64,'+data.toString('base64')
 const blank=sharp({create:{width:80,height:80,channels:3,background:'black'}})
 await assert.rejects(cleanPhoto(url(Buffer.from('broken'))))
 await assert.rejects(cleanPhoto(url(await blank.jpeg().toBuffer())))
 const good=await blank.composite([{input:{create:{width:30,height:30,channels:3,background:'red'}}}]).withMetadata().jpeg().toBuffer()
 const result=await cleanPhoto(url(good))
 assert.ok(result)
 assert.equal((await sharp(Buffer.from(result.split(',')[1],'base64')).metadata()).exif,undefined)
})
