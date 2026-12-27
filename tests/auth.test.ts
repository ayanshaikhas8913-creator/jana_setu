import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sessions} from '../apps/api/auth'
import {roles,type Role} from '../packages/contracts/work'

test('throttling, staff identity, session rotation, revocation and idle timeout',()=>{
 let time=0
 const accounts=Object.fromEntries(roles.map((r,i)=>[r,String(i).repeat(32)])) as Record<Role,string>
 const auth=sessions(accounts,()=>time)
 for(let i=0;i<5;i++)assert.equal(auth.login('Dispatcher',accounts.Supervisor),undefined)
 assert.equal(auth.login('Dispatcher',accounts.Dispatcher),undefined)
 time+=60001
 const login=()=>auth.login('Dispatcher',accounts.Dispatcher)!
 const a=login()
 assert.equal(auth.resolve(a),'Dispatcher')
 const b=login()
 assert.equal(auth.resolve(a),undefined)
 auth.logout(b)
 assert.equal(auth.resolve(b),undefined)
 const c=login()
 time+=800000
 assert.equal(auth.resolve(c,false),'Dispatcher')
 time+=100000
 assert.equal(auth.resolve(c),undefined)
})
