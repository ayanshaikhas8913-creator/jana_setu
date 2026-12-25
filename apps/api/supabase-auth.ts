import {createClient} from '@supabase/supabase-js'
import {UnauthorizedException} from '@nestjs/common'
import {z} from 'zod'
import {staffClaims} from './identity'

export const staffToken=z.object({accessToken:z.string().min(32).max(8192)}).strict()

export function supabaseStaff(url:string,key:string,city:string){
  const {auth}=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
  async function resolve(token:string){
    if(!token)return
    const {data,error}=await auth.getClaims(token)
    if(error||!data||data.claims.aal!=='aal2'||data.claims.iss!==url+'/auth/v1')return
    const result=await auth.getUser(token)
    const user=result.data.user
    if(!user||user.id!==data.claims.sub||!user.factors?.some(f=>f.factor_type==='totp'&&f.status==='verified'))return
    return staffClaims({...user.app_metadata,sub:user.id,acr:data.claims.aal},city,'aal2')
  }
  return {
    config:{url,key},
    async login(token:string){
      const staff=await resolve(token)
      if(!staff)throw new UnauthorizedException()
      return staff
    }
  }
}
