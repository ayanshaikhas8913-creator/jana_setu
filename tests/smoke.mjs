// Run against a local synthetic preview only. Creates one resolved sample case.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const accounts=JSON.parse(readFileSync('.local/staff.json','utf8'))
// Wait for the proxy and database instead of assuming a fixed startup delay.
const cloud=process.argv.includes('--cloud')
const url=cloud?'http://127.0.0.1:3000':'http://127.0.0.1:3105'
const deadline=Date.now()+60000
while(true){
 try{
   const response=await fetch(url+'/v1/health',{signal:AbortSignal.timeout(3000)})
   if(response.ok&&(await response.json()).status==='ok')break
 }catch(error){if(!(error instanceof TypeError||error instanceof DOMException))throw error}
 if(Date.now()>=deadline)throw Error('JanaSetu API did not become ready within 60 seconds')
 await new Promise(resolve=>setTimeout(resolve,1000))
}
let cookie=''
assert.equal((await fetch(url+'/v1/ready')).status,200)

async function post(path,body){
 const res=await fetch(url+'/v1/'+path,{method:'POST',headers:{cookie,'X-JanaSetu':'local','Content-Type':'application/json'},body:JSON.stringify(body)})
 assert.ok(res.ok,path+' returned '+res.status)
 if(path==='auth/login')cookie=res.headers.get('set-cookie').split(';')[0]
 return res.json()
}
await assert.rejects(post('staff/samples',{}),/returned 403/)
const features=await post('capabilities',{})
assert.equal(typeof features.speech,'boolean')
assert.doesNotMatch(JSON.stringify(features),/provider|groq|cloudmersive|cloudflare|whisper/i)
for(const page of ['/','/report','/desk','/track','/overview','/reports'])assert.equal((await fetch(url+page)).status,200)
async function checkQueue(role,status){
 const res=await fetch(url+'/v1/demo/queue',{method:'POST',headers:{cookie,'X-JanaSetu':'local','Content-Type':'application/json'},body:JSON.stringify({role})})
 assert.equal(res.status,status)
}
await checkQueue('Dispatcher',401)
await assert.rejects(post('staff/vision',{code:'JS-12345678',round:1,consent:true}),/returned 401/)
assert.equal((await fetch(url+'/alerts.js')).status,200)
assert.equal((await fetch(url+'/v1/staff/alerts',{method:'POST',headers:{'X-JanaSetu':'local','Content-Type':'application/json'},body:'{}'})).status,401)
await post('auth/login',{role:'Ira Sen',passcode:accounts['Ira Sen']})
await checkQueue('Dispatcher',403)
await post('auth/logout',{})
await checkQueue('Ira Sen',401)
const session=crypto.randomUUID()
let result={version:0}
const point=cloud?'gps:22.705574,75.812219':'Chandan Nagar'
for(const input of ['Yes','सड़क पर गड्ढा '+session.slice(0,6),'Yes',point,'Yes'])
 result=await post('demo/messages',{session,message:crypto.randomUUID(),input,version:result.version})
const {code,token}=result
const link=await post('citizen/link',{action:'issue',session})
assert.deepEqual(await post('citizen/link',{action:'redeem',code:link.code}),{session,token})
await assert.rejects(post('citizen/link',{action:'redeem',code:link.code}),/returned 403/)
assert.equal((await post('citizen/inbox',{session})).code,code)
assert.equal((await post('citizen/alerts',{sessions:[session]}))[0].code,code)
const pref=await post('citizen/push',{session,device:crypto.randomUUID()})
assert.equal(pref.enabled,false)
assert.ok(!('privateKey' in pref))
const overview=await post('overview',{})
assert.ok(overview.length>0)
assert.ok(overview.every(row=>!('description' in row)&&!('code' in row)))
assert.ok(token)
const officer='Dev Shah'
for(const [role,action] of [['Dispatcher','assign'],[officer,'start'],[officer,'proof'],['Supervisor','accept']]){
 await post('auth/login',{role,passcode:accounts[role]})
 const feed=await post('staff/alerts',{})
 assert.equal(feed.actor,role)
 assert.ok(feed.events.some(event=>event.code===code))
 const {version,snapshot}=await post('demo/queue',{role,code})
 assert.ok(snapshot.weights)
 if(action==='proof'){
   const location=cloud?{lat:22.705574,lng:75.812219,accuracy:10,timestamp:Date.now()}:undefined
   const capture=await post('staff/capture',{code,version,location})
   assert.ok(capture.id)
   assert.equal(capture.location,cloud?'Within 150 m':'Location unavailable')
 }
 if(role==='Supervisor')assert.ok((await post('staff/audit',{})).length)
 await post('demo/actions',{code,role,action,version,officer,note:'Synthetic repair reviewed',residentSummary:action==='accept'?'The pothole was filled and sealed.':undefined})
}
await post('auth/logout',{})
const shared=await post('tracking/timeline',{token})
assert.equal(shared.canVote,false)
assert.equal(shared.repair,undefined)
const {round,canVote,repair}=await post('tracking/timeline',{token,session})
assert.equal(repair.summary,'The pothole was filled and sealed.')
assert.ok(canVote)
await post('demo/votes',{code,round,session,answer:true})
assert.equal((await post('tracking/resolve',{token})).state,'Resolved')
console.log(code,'verified from registration through citizen-confirmed resolution')
