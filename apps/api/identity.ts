import {createHash,randomBytes} from 'node:crypto'
import {ForbiddenException,UnauthorizedException} from '@nestjs/common'
import {z} from 'zod'
import type {Database} from './database'
import {roles,type DeskRole} from '../../packages/contracts/work'

export const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
export const identityConfig=z.object({
 PUBLIC_ORIGIN:z.url().startsWith('https://'),OIDC_ISSUER:z.url().startsWith('https://'),
 OIDC_CLIENT_ID:z.string().min(1),OIDC_CLIENT_SECRET:z.string().min(12),CITY_ID:z.string().min(2),
 OIDC_MFA_ACR:z.string().min(1)
})
export function staffClaims(claims:Record<string,unknown>,city:string,acr:string){
 const role=z.enum(roles).safeParse(claims.janasetu_role)
 if(!role.success||claims.janasetu_city!==city||claims.acr!==acr||typeof claims.sub!=='string'||!claims.sub)throw new ForbiddenException()
 return {actor:role.data,subject:claims.sub}
}
export async function identity(db:Database,config:z.infer<typeof identityConfig>){
 const oidc=await import('openid-client')
 const provider=await oidc.discovery(new URL(config.OIDC_ISSUER),config.OIDC_CLIENT_ID,config.OIDC_CLIENT_SECRET)
 const redirect=config.PUBLIC_ORIGIN+'/v1/auth/callback'
 return {
  async begin(){
    const state=oidc.randomState(),nonce=oidc.randomNonce(),verifier=oidc.randomPKCECodeVerifier()
    await db.query('INSERT INTO oidc_flows(state,nonce,verifier) VALUES($1,$2,$3)',[state,nonce,verifier])
    return {state,url:oidc.buildAuthorizationUrl(provider,{redirect_uri:redirect,scope:'openid',state,nonce,
      acr_values:config.OIDC_MFA_ACR,code_challenge:await oidc.calculatePKCECodeChallenge(verifier),code_challenge_method:'S256'}).href}
  },
  async finish(query:string,state:string){
    const callback=new URL(redirect)
    callback.search=query
    if(!state||callback.searchParams.get('state')!==state)throw new UnauthorizedException()
    const flow=(await db.query<{verifier:string,nonce:string}>("UPDATE oidc_flows SET used=true WHERE state=$1 AND NOT used AND created>now()-interval '5 minutes' RETURNING verifier,nonce",[state])).rows[0]
    if(!flow)throw new UnauthorizedException()
    const tokens=await oidc.authorizationCodeGrant(provider,callback,{expectedState:state,expectedNonce:flow.nonce,pkceCodeVerifier:flow.verifier,idTokenExpected:true})
    const {actor,subject}=staffClaims(tokens.claims()??{},config.CITY_ID,config.OIDC_MFA_ACR)
    return staffSessions(db).issue(actor,subject)
  },
  ...staffSessions(db)
 }
}

export function staffSessions(db:Database){
 return {
  async issue(actor:DeskRole,subject:string,email?:string,remembered=false){
    const token=randomBytes(24).toString('base64url')
    await db.query('INSERT INTO access_sessions(digest,actor,subject,email,remembered) VALUES($1,$2,$3,$4,$5)',[digest(token),actor,subject,email??null,remembered])
    return token
  },
  async account(token:string){
    const row=(await db.query<{actor:DeskRole,subject:string,email:string|null,enabled:boolean}>(`SELECT actor,subject,email,subscription IS NOT NULL AS enabled FROM access_sessions WHERE digest=$1 AND staff_active(access_sessions)`,[digest(token)])).rows[0]
    if(!row)throw new UnauthorizedException()
    return row
  },
  async resolve(token:string,touch=true){
    if(!token)return
    if(!touch)return (await db.query<{actor:DeskRole}>(`SELECT actor FROM access_sessions WHERE digest=$1 AND staff_active(access_sessions)`,[digest(token)])).rows[0]?.actor
    return (await db.query<{actor:DeskRole}>(`UPDATE access_sessions SET seen=now() WHERE digest=$1 AND staff_active(access_sessions) RETURNING actor`,[digest(token)])).rows[0]?.actor
  },
  async logoutAll(subject:string){
    await db.query('UPDATE access_sessions SET revoked=true,subscription=null,push_id=null WHERE subject=$1 AND NOT revoked',[subject])
  },
  async logout(token:string){
    await db.query('UPDATE access_sessions SET revoked=true,subscription=null,push_id=null WHERE digest=$1',[digest(token)])
  }
 }
}
