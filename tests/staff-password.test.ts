import assert from 'node:assert/strict'
import test from 'node:test'
import {generateStaffPassword} from '../apps/web/app/desk/password'
import {resolveStaffIdentity,staffToken} from '../apps/api/supabase-auth'
import {staffSessions} from '../apps/api/identity'
import {openStore} from '../apps/api/store'

test('generated passwords use all four character classes and do not repeat',()=>{
 const values=new Set(Array.from({length:128},generateStaffPassword))
 assert.equal(values.size,128)
 for(const value of values){
   assert.equal(value.length,24)
   for(const group of [/[A-Z]/,/[a-z]/,/[0-9]/,/[!@]/])assert.ok(group.test(value))
 }
})

test('password and Google map to the same verified institute identity without inferring privileges',()=>{
 const email='staff@indoreinstitute.com'
 const identity={id:'user',identity_id:'test',user_id:'user',provider:'google',identity_data:{email,email_verified:true}}
 const user={id:'id1',email,email_confirmed_at:'2026-01-01',identities:[identity],app_metadata:{}}
 const password=resolveStaffIdentity(user,['password','totp'],'indore')
 assert.equal(password?.actor,'Viewer')
 assert.ok(password&&'passwordLogin' in password&&password.passwordLogin)
 assert.equal(password.subject,resolveStaffIdentity(user,['oauth','totp'],'indore')?.subject)
 assert.equal(resolveStaffIdentity({...user,email:'other@indoreinstitute.com'},['password'],'indore'),undefined)
 assert.equal(resolveStaffIdentity(user,['otp','totp'],'indore'),undefined)
 assert.equal(resolveStaffIdentity(user,['password'],'other'),undefined)
 assert.equal(resolveStaffIdentity({...user,app_metadata:{janasetu_role:'Supervisor',janasetu_city:'indore'}},['password'],'indore')?.actor,'Supervisor')
 assert.equal(staffToken.safeParse({accessToken:'a'.repeat(45),password:'rejected'}).success,false)
})

test('password update ends remembered desk sessions only for the verified subject',async t=>{
 const {db}=await openStore()
 t.after(()=>db.close())
 const sessions=staffSessions(db)
 const first=await sessions.issue('Supervisor','test',undefined,true)
 const second=await sessions.issue('Viewer','test')
 const other=await sessions.issue('Viewer','different')
 await sessions.logoutAll('test')
 assert.equal(await sessions.resolve(first),undefined)
 assert.equal(await sessions.resolve(second),undefined)
 assert.equal(await sessions.resolve(other),'Viewer')
})
