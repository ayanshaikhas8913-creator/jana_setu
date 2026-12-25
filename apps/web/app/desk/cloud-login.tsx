import {useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {Role} from '../../../../packages/contracts/work'
import {post} from '../client'

export type CloudConfig={url:string,key:string}
type Challenge={client:SupabaseClient,id:string,qr?:string}

export function CloudLogin({config,onLogin}:{config:CloudConfig,onLogin:(actor:Role)=>void}){
 const [challenge,setChallenge]=useState<Challenge>()
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 async function start(form:FormData){
   const {createClient}=await import('@supabase/supabase-js')
   const client=createClient(config.url,config.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
   const login=await client.auth.signInWithPassword({email:String(form.get('email')),password:String(form.get('password'))})
   if(login.error)throw login.error
   const factor=login.data.user.factors?.find(f=>f.factor_type==='totp'&&f.status==='verified')
   if(factor)return setChallenge({client,id:factor.id})
   const {data,error}=await client.auth.mfa.enroll({factorType:'totp',issuer:'JanaSetu'})
   if(error)throw error
   setChallenge({client,id:data.id,qr:data.totp.qr_code})
 }
 return <article>
  <div className="bar">Staff sign in</div>
  <form className="body desk" onSubmit={async event=>{
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try{
      if(!challenge)return await start(form)
      const {data,error}=await challenge.client.auth.mfa.challengeAndVerify({
        factorId:challenge.id,code:String(form.get('code'))
      })
      if(error)throw error
      const result=await post<{role:Role}>('auth/supabase',{accessToken:data.access_token})
      onLogin(result.role)
    }catch{
      setError(challenge?'Check your code and staff access, or sign in again.':'Check your email and password.')
    }finally{setBusy(false)}
  }}>
   {challenge?<section>
     {challenge.qr&&<><p>Scan this QR code with your authenticator app.</p><img src={challenge.qr} width="200" height="200" alt="Authenticator setup QR code"/></>}
     <label>Authenticator code<input autoComplete="one-time-code" name="code" inputMode="numeric" pattern="[0-9]{6}" required/></label>
     <button type="button" disabled={busy} onClick={()=>{setChallenge(undefined);setError('')}}>Start over</button>
   </section>:<>
     <label>Staff email<input type="email" name="email" autoComplete="username" required/></label>
     <label>Password<input type="password" name="password" autoComplete="current-password" required/></label>
   </>}
   {error&&<p role="alert">{error}</p>}
   <button disabled={busy}>{challenge?'Verify and sign in':'Continue'}</button>
  </form>
 </article>
}
