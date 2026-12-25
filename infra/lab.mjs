import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {roles} from '../packages/contracts/work.ts'

const dir='.local/lab'
const origin='https://127.0.0.1:3000'
const issuer='https://127.0.0.1:8443/realms/lab'
const secret=()=>randomBytes(24).toString('hex')
const write=(name,value)=>writeFileSync(dir+'/'+name,value,{flag:'wx',mode:0o600})
mkdirSync(dir+'/tls',{recursive:true,mode:0o700})
if(!existsSync(dir+'/tls/cert.pem')){
 const gitSSL='C:/Program Files/Git/usr/bin/openssl.exe'
 execFileSync(existsSync(gitSSL)?gitSSL:'openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','90',
   '-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1,DNS:localhost',
   '-keyout',dir+'/tls/key.pem','-out',dir+'/tls/cert.pem'],{stdio:'pipe'})
}
if(!existsSync(dir+'/services.env')){
 const admin=secret(),app=secret(),cache=secret(),client=secret()
 const accounts=roles.map(role=>({role,username:role.toLowerCase().replaceAll(' ','.'),password:secret()}))
 write('accounts.json',JSON.stringify(accounts,null,2))
 write('init.sql',`CREATE ROLE city_lab_app LOGIN PASSWORD '${app}';\n`)
 write('migration.env',`CITY_ID=lab
MIGRATION_URL=postgres://postgres:${admin}@127.0.0.1:55432/postgres
`)
 write('api.env',`JANASETU_MODE=hosted
CITY_ID=lab
DATABASE_URL=postgres://city_lab_app:${app}@127.0.0.1:55432/postgres
REDIS_URL=redis://:${cache}@127.0.0.1:56379
CLAMD_URL=tcp://127.0.0.1:53310
PUBLIC_ORIGIN=${origin}
OIDC_ISSUER=${issuer}
OIDC_CLIENT_ID=janasetu
OIDC_CLIENT_SECRET=${client}
OIDC_MFA_ACR=1
NODE_EXTRA_CA_CERTS="${resolve(dir+'/tls/cert.pem').replaceAll('\\','/')}"
`)
 write('realm.json',JSON.stringify({
   realm:'lab',enabled:true,registrationAllowed:false,browserFlow:'lab login',
   authenticationFlows:[{alias:'lab login',providerId:'basic-flow',topLevel:true,builtIn:false,
     authenticationExecutions:['auth-username-password-form','auth-otp-form'].map((authenticator,i)=>({
       authenticator,requirement:'REQUIRED',priority:10+i*10,authenticatorFlow:false,userSetupAllowed:true
     }))}],
   clients:[{clientId:'janasetu',enabled:true,publicClient:false,secret:client,protocol:'openid-connect',
     redirectUris:[origin+'/v1/auth/callback'],standardFlowEnabled:true,directAccessGrantsEnabled:false,
     protocolMappers:['janasetu_city','janasetu_role'].map(name=>({name,protocol:'openid-connect',
       protocolMapper:'oidc-usermodel-attribute-mapper',config:{'user.attribute':name,'claim.name':name,'jsonType.label':'String','id.token.claim':'true'}}))}],
   users:accounts.map(({role,username,password},i)=>({username,enabled:true,email:'staff'+i+'@example.invalid',
     emailVerified:true,firstName:role,lastName:'Lab',requiredActions:['CONFIGURE_TOTP'],
     attributes:{janasetu_role:[role],janasetu_city:['lab']},credentials:[{type:'password',value:password,temporary:false}]}))
 },null,2))
 write('services.env',`DB_ADMIN=${admin}\nCACHE_PASSWORD=${cache}\n`)
}
console.log('Local configuration ready. Staff credentials are in .local/lab/accounts.json')
