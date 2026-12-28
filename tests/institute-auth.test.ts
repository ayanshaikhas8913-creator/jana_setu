import {test} from 'node:test'
import assert from 'node:assert/strict'
import {instituteAccount} from '../apps/api/supabase-auth'

test('institute sign-in requires an exact domain and matching verified Google identity',()=>{
 const email='preview@indoreinstitute.com'
 const identity={id:'user',identity_id:'test',user_id:'user',provider:'google',identity_data:{email,email_verified:true}}
 const user={email,email_confirmed_at:'2026-01-01',identities:[identity]}
 assert.equal(instituteAccount(user),true)
 assert.equal(instituteAccount({...user,email:email.toUpperCase()}),true)
 for(const other of ['student@gmail.com','staff@sub.indoreinstitute.com',email+'.example.org','x@'+email]){
   assert.equal(instituteAccount({...user,email:other,identities:[{...identity,identity_data:{email:other,email_verified:true}}]}),false)
 }
 assert.equal(instituteAccount({...user,email_confirmed_at:undefined}),false)
 assert.equal(instituteAccount({...user,identities:[{...identity,provider:'email'}]}),false)
 assert.equal(instituteAccount({...user,email:'other@indoreinstitute.com'}),false)
 assert.equal(instituteAccount({...user,identities:[{...identity,identity_data:{email,email_verified:false}}]}),false)
})
