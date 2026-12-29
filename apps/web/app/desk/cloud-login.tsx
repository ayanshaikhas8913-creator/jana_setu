import {useEffect,useRef,useState} from 'react'
import type {SupabaseClient,User} from '@supabase/supabase-js'
import type {DeskRole} from '../../../../packages/contracts/work'
import {post} from '../client'
import {generateStaffPassword} from './password'

function PasswordFields({busy,email}:{busy:boolean,email:string}){
 const [generated,setGenerated]=useState('')
 const [show,reveal]=useState(false)
 const [saved,confirm]=useState(false)
 return <>
   <p>Use this password with your staff email and authenticator. Saving signs you out on all devices. Your Google password stays the same.</p>
   <input type="hidden" autoComplete="username" value={email} name="username"/>
   <button className="sample" disabled={busy} type="button" onClick={()=>{
     setGenerated(generateStaffPassword());reveal(false);confirm(false)
   }}>{generated?'Generate another password':'Generate strong password'}</button>
   {generated?<div className="staffSecret">
     <label>Generated password<input type={show?'text':'password'} name="newPassword" autoComplete="new-password" readOnly value={generated} onFocus={e=>e.target.select()} spellCheck={false}/></label>
     <button type="button" className="deskLink" onClick={()=>reveal(!show)}>{show?'Hide password':'Show password'}</button>
     <label className="rememberStaff"><input type="checkbox" required checked={saved} onChange={e=>confirm(e.target.checked)}/> I saved this password in a secure place.</label>
     <small>You won’t be able to view it here after saving.</small>
   </div>:<>{['newPassword','repeat'].map((name,i)=><label key={name}>{i?'Confirm password':'Or enter a unique passphrase · 16+ characters'}<input name={name} type="password" autoComplete="new-password" minLength={16} maxLength={72} required/></label>)}</>}
 </>
}

export type CloudConfig={url:string,key:string}
type Challenge={client:SupabaseClient,id:string,qr?:string}

// Only the PKCE verifier crosses the redirect. Keep provider sessions in memory.
async function authClient(config:CloudConfig){
 const {createClient}=await import('@supabase/supabase-js')
 const memory=new Map<string,string>()
 const storageKey='js-desk-'+crypto.randomUUID()
 // The reset email can open in a new tab. Never persist session tokens.
 const slot=(key:string)=>key.replace(storageKey,'js-desk')
 const storage={
   getItem:(key:string)=>key.endsWith('-code-verifier')?localStorage.getItem(slot(key)):memory.get(key)??null,
   setItem(key:string,value:string){if(key.endsWith('-code-verifier'))localStorage.setItem(slot(key),value);else memory.set(key,value)},
   removeItem(key:string){if(key.endsWith('-code-verifier'))localStorage.removeItem(slot(key));else memory.delete(key)}
 }
 return createClient(config.url,config.key,{auth:{flowType:'pkce',storage,storageKey,autoRefreshToken:false,detectSessionInUrl:false}})
}

export function CloudLogin({config,onLogin}:{config:CloudConfig,onLogin:(actor:DeskRole)=>void}){
 const [challenge,setChallenge]=useState<Challenge>()
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [google,setGoogle]=useState<boolean>()
 const [mode,setMode]=useState<'login'|'forgot'|'sent'|'reset'|'done'>('login')
 const [reset,setReset]=useState<SupabaseClient>()
 const [email,setEmail]=useState('')
 const started=useRef(false)
 async function verify(client:SupabaseClient,user:User){
   setEmail(user.email??'')
   const factor=user.factors?.find(f=>f.factor_type==='totp'&&f.status==='verified')
   if(factor)return setChallenge({client,id:factor.id})
   const {data,error}=await client.auth.mfa.enroll({factorType:'totp',issuer:'JanaSetu',friendlyName:'JanaSetu '+Date.now()})
   if(error)throw error
   setChallenge({client,id:data.id,qr:data.totp.qr_code})
 }
 async function start(form:FormData){
   const client=await authClient(config)
   const login=await client.auth.signInWithPassword({email:String(form.get('email')),password:String(form.get('password'))})
   if(login.error)throw login.error
   await verify(client,login.data.user)
 }
 async function googleLogin(){
   setBusy(true);setError('')
   try{
     const client=await authClient(config)
     const {error}=await client.auth.signInWithOAuth({provider:'google',options:{
       redirectTo:location.origin+'/desk',queryParams:{hd:'indoreinstitute.com',prompt:'select_account'}
     }})
     if(error)throw error
   }catch{setBusy(false);setError('Google sign-in could not start. Please try again.')}
 }
 useEffect(()=>{
   if(started.current)return
   started.current=true
   fetch(config.url+'/auth/v1/settings',{headers:{apikey:config.key},cache:'no-store'})
     .then(r=>r.json()).then(data=>setGoogle(data.external?.google===true)).catch(()=>setGoogle(false))
   const query=new URLSearchParams(location.search)
   const code=query.get('code')
   if(!code&&!query.has('error')&&!location.hash.includes('error='))return
   history.replaceState(history.state,'',location.pathname)
   if(!code){setError('Google sign-in was cancelled. You can try again.');return}
   setBusy(true)
   void (async()=>{
     try{
       const client=await authClient(config)
       const {data,error}=await client.auth.exchangeCodeForSession(code,{flowId:query.get('sb_flow_id')??undefined})
       if(error)throw error
       if('redirectType' in data&&data.redirectType==='recovery'){
         setEmail(data.user.email??'');setReset(client)
         if(data.user.factors?.some(f=>f.status==='verified'&&f.factor_type==='totp'))await verify(client,data.user)
         else setMode('reset')
         return
       }
       if(!data.user.email?.toLowerCase().endsWith('@indoreinstitute.com')){
         await client.auth.signOut({scope:'local'})
         setError('Choose your @indoreinstitute.com Google account.')
         return
       }
       await verify(client,data.user)
     }catch{setError('This link could not be verified. Start again in the same browser.')}
     finally{setBusy(false)}
   })()
 },[config])
 return <article>
  <div className="bar">{mode==='login'?'Staff sign in':'Staff password'}</div>
  <form className="body desk" onSubmit={async event=>{
    event.preventDefault()
    if(busy)return
    const setup=(event.nativeEvent as SubmitEvent).submitter?.getAttribute('name')==='setup'
    const form=new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try{
      if(mode==='forgot'){
        const client=await authClient(config)
        const {error}=await client.auth.resetPasswordForEmail(String(form.get('email')),{redirectTo:location.origin+'/desk'})
        if(error)throw error
        setMode('sent');return
      }
      if(mode==='reset'&&reset){
        const password=String(form.get('newPassword'))
        if(password.trim().length<16||new TextEncoder().encode(password).length>72)return setError('Use at least 16 characters and at most 72 bytes.')
        if(form.has('repeat')&&password!==form.get('repeat'))return setError('Passwords do not match.')
        const {error}=await reset.auth.updateUser({password})
        if(error)throw error
        try{
          const {data}=await reset.auth.getSession()
          await post('auth/end-sessions',{accessToken:data.session?.access_token})
          const logout=await reset.auth.signOut({scope:'global'})
          if(logout.error)throw logout.error
        }catch{setError('Password saved. Sign out on your other devices because we could not confirm all sessions ended.')}
        setReset(undefined);setMode('done');return
      }
      if(!challenge)return await start(form)
      const {data,error}=await challenge.client.auth.mfa.challengeAndVerify({
        factorId:challenge.id,code:String(form.get('code'))
      })
      if(error)throw error
      if(reset){setChallenge(undefined);setMode('reset');return}
      if(setup){
        const {approved}=await post<{approved:boolean}>('auth/supabase',{accessToken:data.access_token,preparePassword:true})
        if(!approved){
          setError('Staff approval is required. Use a fresh code and Verify and sign in to check your application.')
          return
        }
        setReset(challenge.client);setChallenge(undefined);setMode('reset')
        return
      }
      const result=await post<{role:DeskRole}>('auth/supabase',{accessToken:data.access_token,remember:form.has('remember')})
      onLogin(result.role)
    }catch{
      setError(mode==='forgot'?'Could not request a link. Wait a minute and retry.':mode==='reset'?'Generate a new password or start again with a fresh sign-in or recovery link.':challenge?'Check your code and staff access, or sign in again.':'Check your email and password.')
    }finally{setBusy(false)}
  }}>
   {mode==='forgot'?<><p>For staff password accounts, open the email link in this browser. This only changes your JanaSetu password.</p><label>Staff email<input type="email" name="email" autoComplete="email" required/></label></>
   :mode==='sent'?<p role="status">If your account supports recovery, check your inbox. Open the link in this browser.</p>
   :mode==='done'?<p role="status">Password updated. Sign in again.</p>
   :mode==='reset'?<PasswordFields busy={busy} email={email}/>
   :challenge?<section>
     {challenge.qr&&<><p>Scan this QR code with your authenticator app.</p><img src={challenge.qr} width="200" height="200" alt="Authenticator setup QR code"/></>}
     <label>Authenticator code<input autoComplete="one-time-code" name="code" inputMode="numeric" pattern="[0-9]{6}" required/></label>

     {!reset&&<label className="rememberStaff"><input name="remember" type="checkbox"/> Keep me signed in on this private device
       <small>Up to 7 days, or 24 hours for supervisors. Inactive sessions expire sooner.</small></label>}
   </section>:<>
     <button type="button" className="googleLogin" disabled={busy||!google} onClick={googleLogin}>
       <span aria-hidden="true">G</span> Continue with Google
     </button>
     <p className="googleNote">{google===false?'Google sign-in is awaiting setup.':'Use your @indoreinstitute.com account. Approved staff can set a password at the authenticator step.'}</p>
     <div className="loginDivider">or use a staff password</div>
     <label>Staff email<input type="email" name="email" autoComplete="username" required/></label>
     <label>Password<input type="password" name="password" autoComplete="current-password" required/></label>
   </>}
   {error&&<p role="alert">{error}</p>}
   {mode!=='sent'&&mode!=='done'&&<button type="submit" disabled={busy}>{mode==='forgot'?'Send reset link':mode==='reset'?'Save password':challenge&&!reset?'Verify and sign in':'Continue'}</button>}
   {challenge&&!reset&&<button type="submit" className="sample" name="setup" disabled={busy}>Verify and set staff password</button>}
   <button type="button" className="deskLink" disabled={busy} onClick={()=>{
     setError('');setChallenge(undefined);setReset(undefined);setMode(mode==='login'&&!challenge?'forgot':'login')
   }}>{challenge?'Start over':mode==='login'?'Forgot password?':'Back to sign in'}</button>
  </form>
 </article>
}
