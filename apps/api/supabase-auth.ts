import {createClient,type User} from '@supabase/supabase-js'
import {UnauthorizedException} from '@nestjs/common'
import {z} from 'zod'
import {staffClaims} from './identity'

export const staffToken=z.object({accessToken:z.string().min(32).max(8192),remember:z.boolean().optional(),preparePassword:z.boolean().optional()}).strict()

export function instituteAccount(user:Pick<User,'email'|'email_confirmed_at'|'identities'>){
  const email=user.email?.toLowerCase()
  if(!email||!user.email_confirmed_at||!/^[^@\s]+@indoreinstitute\.com$/.test(email))return false
  return !!user.identities?.some(i=>i.provider==='google'&&i.identity_data?.email_verified===true&&
    String(i.identity_data.email).toLowerCase()===email)
}

// Called only after both the MFA token and the current user have been verified.
export function resolveStaffIdentity(user:Pick<User,'id'|'email'|'email_confirmed_at'|'identities'|'app_metadata'>,methods:string[],city:string){
  if(!methods.includes('oauth')&&!methods.includes('password'))return
  if(methods.includes('oauth')||user.identities?.some(i=>i.provider==='google')){
    if(city!=='indore'||!instituteAccount(user)||user.identities?.some(i=>!['email','google'].includes(i.provider)))return
    if(!user.app_metadata.janasetu_role&&!user.app_metadata.janasetu_city){
      return {actor:'Viewer' as const,subject:user.id,email:user.email!.toLowerCase(),passwordLogin:!methods.includes('oauth')}
    }
  }
  return staffClaims({...user.app_metadata,sub:user.id,acr:'aal2'},city,'aal2')
}

export function supabaseStaff(url:string,key:string,city:string){
  const {auth}=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  async function resolve(token:string){
    if(!token)return
    const {data,error}=await auth.getClaims(token)
    if(error||!data||data.claims.aal!=='aal2'||data.claims.iss!==url+'/auth/v1')return
    const result=await auth.getUser(token)
    const user=result.data.user
    if(!user||user.id!==data.claims.sub||!user.factors?.some(f=>f.factor_type==='totp'&&f.status==='verified'))return
    const methods=data.claims.amr?.map(m=>typeof m==='string'?m:m.method)??[]
    return resolveStaffIdentity(user,methods,city)
  }
  return {
    config:{url,key},
    async subjectForLogout(token:string){
      const {data,error}=await auth.getUser(token)
      if(error||!data.user)throw new UnauthorizedException()
      return data.user.id
    },
    async login(token:string){
      const staff=await resolve(token)
      if(!staff)throw new UnauthorizedException()
      return staff
    }
  }
}
