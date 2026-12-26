import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {advance,InvalidInput} from '../packages/modules/intake'
import {command,Conflict,openStore} from '../apps/api/store'

test('unknown and ambiguous text need a selection',()=>{
  for(const text of ['something','water on road'])
    assert.equal(advance({step:'describe'},text).step,'select')
  assert.throws(()=>advance({step:'consent'},'road'),InvalidInput)
  for(const input of ['arbitrary address','Lake Road','Demo ward','Dewas'])assert.throws(()=>advance({step:'locate'},input),InvalidInput)
  assert.equal(command.safeParse({session:randomUUID(),message:randomUUID(),version:0,input:' '.repeat(501)}).success,false)
})

test('both confirmations, corrections, replay, deadline and redaction',async t=>{
  const s=await openStore()
  t.after(()=>s.db.close())
  const session=randomUUID()
  const make=(input:string,version:number)=>({session,message:randomUUID(),version,input})
  const sequence=['Yes','सड़क पर गड्ढा','No','Roads','हाँ','Chandan Nagar','No','Sirpur']
  for(const [i,input] of sequence.entries()){
    const reply=await s.send(make(input,i))
    if(i===1)assert.equal(reply.category,'Roads')
    assert.equal(reply.token,undefined)
  }
  assert.equal((await s.db.query('SELECT * FROM reports')).rows.length,0)
  const final=make('Yes',sequence.length)
  const [first,replay]=await Promise.all([s.send(final),s.send(final)])
  assert.deepEqual(first,replay)
  await assert.rejects(s.send({...final,input:'No'}),Conflict)
  await assert.rejects(s.send(make('Yes',sequence.length)),Conflict)
  assert.equal((await s.db.query('SELECT * FROM reports')).rows.length,1)
  assert.equal(await s.track('bad'),undefined)
  const receipt=await s.track(first.token!)
  assert.equal(receipt.ward,'Sirpur')
  assert.equal(receipt.code,first.code)
  assert.equal(Date.parse(receipt.due_at)-Date.parse(receipt.registered_at),48*3600000)
  assert.deepEqual(Object.keys(receipt).sort(),['category','code','department','due_at','registered_at','state','ward'])
})
