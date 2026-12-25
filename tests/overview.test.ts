import test from 'node:test'
import assert from 'node:assert/strict'
import {cityOverview} from '../apps/api/overview'

test('overview shares overlapping reads per city and refreshes after success or failure',async()=>{
  let reads=0
  const first=cityOverview({async query(){
    if(++reads===1)throw Error('offline')
    return {rows:[]}
  }})
  const second=cityOverview({async query(){return {rows:[]}}})
  const failed=first()
  assert.deepEqual(await second(),[])
  await assert.rejects(failed,/offline/)
  await Promise.all(Array.from({length:40},first))
  assert.equal(reads,2)
  await first()
  assert.equal(reads,3)
})
