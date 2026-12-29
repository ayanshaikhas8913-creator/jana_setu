import 'reflect-metadata'
import {application,apply,decision,decide,member,departmentQueue} from './team'
import {question,help} from './desk-help'
import {citizenVision,staffVision,classify,inspectPhotos,visionEnabled} from './vision'
import {linkReport,linkRequest} from './report-links'
import {staffPreference,staffPush,pendingWork,alertRequest,citizenAlerts,deliver,preference,pushConfig,pushRequest,staffAlerts} from './alerts'
import {mediaMode} from './scan'
import {syncAsset} from './assets'
import {Get,Req,ServiceUnavailableException,type RawBodyRequest} from '@nestjs/common'
import type {Request,Response as HttpResponse,NextFunction} from 'express'
import {digest,identity,identityConfig,staffSessions} from './identity'
import {supabaseStaff,staffToken} from './supabase-auth'
import {limits} from './limits'
import {cityOverview} from './overview'
import {ownRequest,ownData,reviewRequest,reviewPrivacy} from './privacy'
import {captureInput,issueCapture} from './capture'
import {localSpeech,speechInput,transcribe,voiceKey} from './speech'
import {manage,settings} from './management'
import {assess,groqCategories,geminiKey} from './intelligence'
import {startWorker} from './jobs'
import {validSignature,waConfig,whatsapp} from './channel'
import {NestFactory} from '@nestjs/core'
import {Module,Controller,Post,Body,HttpCode,BadRequestException,ConflictException,NotFoundException,Header} from '@nestjs/common'
import {mkdirSync} from 'node:fs'
import {policies,notices,policyInput,notification} from './operations'
import {change,feedback,timeline,staff,Denied,Stale} from './work'
import {z} from 'zod'
import {credentials,localAccounts,sessions} from './auth'
import {ForbiddenException,UnauthorizedException,Headers,Res} from '@nestjs/common'
import {hash,command,Conflict,openStore} from './store'
import {indoreWards} from '../../packages/contracts/intake'
import {InvalidInput} from '../../packages/modules/intake'

async function main(){
  mkdirSync('.local',{recursive:true})
  const hosted=process.env.JANASETU_MODE==='hosted'
  if(hosted&&(!process.env.DATABASE_URL||!process.env.REDIS_URL||!process.env.CITY_ID))throw Error('Hosted mode requires PostgreSQL, a city and Redis')
  const [store,rate]=await Promise.all([
    openStore('.local/indore-postgres',process.env.DATABASE_URL),
    limits(process.env.REDIS_URL)
  ])
  const readOverview=cityOverview(store.db)
  const provider=z.enum(['supabase','oidc','local']).default(hosted?'oidc':'local').parse(process.env.STAFF_AUTH)
  if(hosted&&provider==='local')throw Error('Hosted access requires an identity provider')
  const cloud=provider==='supabase'
    ?supabaseStaff(z.url().startsWith('https://').parse(process.env.SUPABASE_URL),
      z.string().startsWith('sb_publishable_').parse(process.env.SUPABASE_PUBLISHABLE_KEY),
      z.string().min(2).parse(process.env.CITY_ID)):null
  const sso=provider==='oidc'?await identity(store.db,identityConfig.parse(process.env)):null
  const auth=sso||cloud?null:sessions(localAccounts('.local/staff.json'))
  const config=process.env.WA_SECRET?waConfig.parse(process.env):null
  const channel=config?whatsapp(store,config):null
  const push=pushConfig()
  let workerSeen=Date.now()
  startWorker(store.db,async job=>{
    if(job.kind==='push')return deliver(store.db,job,push)
    if(job.kind==='media')return syncAsset(store.db,job)
    if(job.kind==='assess')return assess(store.db,job)
    if(channel)return channel.handle(job)
    if(job.kind!=='notify')throw Error('Channel offline')
  },()=>{workerSeen=Date.now()})
  type Response={setHeader:(name:string,value:string)=>void}
  function cookie(raw=''){return raw.match(/(?:^|; *)js_staff=([\w-]{32})(?:;|$)/)?.[1]??''}
  const session=cloud?staffSessions(store.db):sso??auth!
  const resolve=(raw:string)=>session.resolve(cookie(raw))
  async function current(raw:string){
    const role=await resolve(raw)
    if(!role)throw new UnauthorizedException()
    if(role==='Viewer')throw new ForbiddenException()
    return role
  }
  const accounts=staffSessions(store.db)
  async function applicant(raw:string){
    if(!cloud||await resolve(raw)!=='Viewer')throw new ForbiddenException()
    const account=await accounts.account(cookie(raw))
    if(!account.email)throw new ForbiddenException()
    return {...account,email:account.email}
  }
  async function approved(raw:string,position:'Head'|'Viewer'){
    const account=await applicant(raw)
    const row=await member(store.db,account.subject)
    if(row?.state!=='Approved'||row.position!==position)throw new ForbiddenException()
    return row
  }
  async function inboxActor(raw:string){
    const token=cookie(raw)
    if(auth){
      const role=auth.resolve(token,false)
      if(!role)throw new UnauthorizedException()
      return {role,scope:role,department:undefined,enabled:false}
    }
    const account=await accounts.account(token)
    const {actor,enabled}=account
    const head=actor==='Viewer'?await member(store.db,account.subject):null
    if(actor==='Viewer'&&(head?.position!=='Head'||head.state!=='Approved'))throw new ForbiddenException()
    return {role:actor==='Viewer'?'Head' as const:actor,department:head?.department,scope:digest(account.subject),enabled}
  }
  const work=store.work
  // Deadline checks can involve many database round trips. Don't hold the
  // public listener closed while refreshing every existing case after sleep.
  async function sweep(){
    try{await work.sweep()}
    catch{console.error('SLA sweep failed')}
    finally{setTimeout(sweep,60000).unref()}
  }
  async function validated<T,R>(schema:z.ZodType<T>,body:unknown,run:(value:T)=>Promise<R>){
    const parsed=schema.safeParse(body)
    if(!parsed.success)throw new BadRequestException()
    try{return await run(parsed.data)}
    catch(e){
      if(e instanceof InvalidInput)throw new BadRequestException()
      if(e instanceof Denied)throw new ForbiddenException()
      if(e instanceof Stale)throw new ConflictException()
      throw e
    }
  }
  @Controller('v1')
  class IntakeController {
    @Post('capabilities') @HttpCode(200)
    capabilities(){
      const media=mediaMode()
      const pcm=media!=='disabled'&&localSpeech()
      return {media:media==='cloudmersive'?'external':media,vision:visionEnabled(),suggestions:groqCategories()||!!geminiKey(),speech:pcm||!!voiceKey(),pcm,spatial:!!process.env.DATABASE_URL,hosted}
    }
    @Get('health')
    async health(){await store.db.query('SELECT 1');return {status:'ok'}}
    @Get('ready')
    async ready(){
      try{
        await store.db.query('SELECT report_id FROM report_links LIMIT 0')
        await rate('readiness',Number.MAX_SAFE_INTEGER)
        if(Date.now()-workerSeen>180000)throw Error()
        return {status:'ready'}
      }catch{throw new ServiceUnavailableException('Service not ready')}
    }
    @Get('auth/start')
    async begin(@Res() res:HttpResponse){
      if(!sso)throw new NotFoundException()
      const flow=await sso.begin()
      res.cookie('js_flow',flow.state,{path:'/v1/auth',secure:true,httpOnly:true,sameSite:'lax',maxAge:300000})
      res.redirect(flow.url)
    }
    @Get('auth/callback')
    async callback(@Req() req:Request,@Res() res:HttpResponse){
      if(!sso)throw new NotFoundException()
      const state=req.headers.cookie?.match(/(?:^|; *)js_flow=([\w-]+)/)?.[1]??''
      const token=await sso.finish(req.originalUrl.split('?')[1]??'',state)
      res.clearCookie('js_flow',{path:'/v1/auth'})
      res.cookie('js_staff',token,{path:'/v1',httpOnly:true,sameSite:'strict',secure:true,maxAge:28800000})
      res.redirect('/desk')
    }
    @Get('webhooks/whatsapp')
    challenge(@Req() req:Request){
      if(!config||req.query['hub.mode']!=='subscribe'||req.query['hub.verify_token']!==config.WA_VERIFY)throw new ForbiddenException()
      return String(req.query['hub.challenge']??'')
    }
    @Post('webhooks/whatsapp') @HttpCode(200)
    async receive(@Req() req:RawBodyRequest<Request>,@Body() body:unknown){
      if(!channel||!config||!req.rawBody||!validSignature(req.rawBody,String(req.headers['x-hub-signature-256']??''),config.WA_SECRET))throw new ForbiddenException()
      await channel.accept(body)
      return {received:true}
    }
    @Post('staff/jobs') @HttpCode(200)
    async jobs(@Headers('cookie') raw:string,@Body() body:unknown){
      if(await current(raw)!=='Supervisor')throw new ForbiddenException()
      const op=z.object({retry:z.uuid().optional()}).strict().safeParse(body)
      if(!op.success)throw new BadRequestException()
      if(op.data.retry)await store.db.query("UPDATE jobs SET status='queued',attempt=0,available_at=now() WHERE id=$1 AND status='dead'",[op.data.retry])
      return (await store.db.query("SELECT id,kind,status,attempt,created_at FROM jobs WHERE status<>'done' ORDER BY created_at LIMIT 100")).rows
    }
    @Post('auth/login') @HttpCode(200) @Header('Cache-Control','no-store')
    login(@Body() body:unknown,@Headers('cookie') raw:string,@Res({passthrough:true}) res:Response){
      if(!auth)throw new ForbiddenException()
      const parsed=credentials.safeParse(body)
      if(!parsed.success)throw new UnauthorizedException()
      const {role,passcode}=parsed.data
      const token=auth.login(role,passcode)
      if(!token)throw new UnauthorizedException()
      auth.logout(cookie(raw))
      res.setHeader('Set-Cookie','js_staff='+token+'; Path=/v1; HttpOnly; SameSite=Strict; Max-Age=28800')
      return {role}
    }
    @Post('auth/supabase') @HttpCode(200)
    async exchange(@Body() body:unknown,@Res({passthrough:true}) res:HttpResponse){
      const parsed=staffToken.safeParse(body)
      if(!cloud||!parsed.success)throw new UnauthorizedException()
      const login=await cloud.login(parsed.data.accessToken)
      const {subject}=login
      const employee=login.actor==='Viewer'?await member(store.db,subject):null
      const approved=login.actor!=='Viewer'||employee?.state==='Approved'
      if(parsed.data.preparePassword)return {approved}
      if(!approved&&'passwordLogin' in login&&login.passwordLogin)throw new ForbiddenException()
      const actor=employee?.state==='Approved'&&employee.position==='Officer'?`Officer #${employee.id}` as const:login.actor
      const remember=parsed.data.remember===true
      const token=await accounts.issue(actor,subject,'email' in login?login.email:undefined,remember)
      if(employee?.state==='Approved'&&employee.position==='Officer'&&
        !(await store.db.query("SELECT 1 FROM staff_requests WHERE id=$1 AND state='Approved'",[employee.id])).rows.length){
        await accounts.logout(token)
        throw new ForbiddenException()
      }
      res.cookie('js_staff',token,{path:'/v1',secure:hosted,httpOnly:true,sameSite:'strict',maxAge:remember?(actor==='Supervisor'?1:7)*86400000:28800000})
      return {role:actor}
    }
    @Post('auth/end-sessions') @HttpCode(200)
    async endSessions(@Body() body:unknown){
      const input=staffToken.pick({accessToken:true}).safeParse(body)
      if(!cloud||!input.success)throw new UnauthorizedException()
      const subject=await cloud.subjectForLogout(input.data.accessToken)
      await accounts.logoutAll(subject)
      return {ok:true}
    }
    @Post('auth/me') @HttpCode(200) @Header('Cache-Control','no-store')
    async me(@Headers('cookie') raw:string){return {role:(await resolve(raw))??null,sso:!!sso,supabase:cloud?.config}}
    @Post('auth/logout') @HttpCode(200)
    async logout(@Headers('cookie') raw:string,@Res({passthrough:true}) res:Response){
      await session.logout(cookie(raw))
      res.setHeader('Set-Cookie','js_staff=; Path=/v1; HttpOnly; SameSite=Strict; Max-Age=0')
      return {ok:true}
    }
    @Post('citizen/vision') @HttpCode(200)
    vision(@Body() body:unknown){
      return validated(citizenVision,body,data=>classify(store.db,data))
    }
    @Post('staff/vision') @HttpCode(200)
    async compare(@Body() body:unknown,@Headers('cookie') raw:string){
      const actor=await current(raw)
      return validated(staffVision,body,async data=>{
        const detail=await work.detail(actor,data.code)
        const before=detail.reports[0]?.photo
        const after=detail.proof.find(p=>p.round===data.round)?.photo
        if(!before||!after)throw new BadRequestException()
        return inspectPhotos([before,after])
      })
    }
    @Post('citizen/transcribe') @HttpCode(200)
    speech(@Body() body:unknown){
      return validated(speechInput,body,data=>{
        const provider=data.provider??(mediaMode()!=='disabled'&&localSpeech()?'local':'groq')
        return transcribe(store.db,{...data,provider},provider==='local'?'':voiceKey())
      })
    }
    @Post('wards') @HttpCode(200)
    async wards(){
      if(!process.env.DATABASE_URL)return []
      return (await store.db.query("SELECT ST_AsGeoJSON(boundary)::json AS geometry FROM wards WHERE id LIKE 'indore-%' AND name=ANY($1::text[])",[indoreWards])).rows
    }
    @Post('heatmap') @HttpCode(200) @Header('Cache-Control','no-store')
    async heatmap(){
      if(!process.env.DATABASE_URL)return []
      // Public cells are roughly 500 m across. Smaller groups remain in ward totals only.
      return (await store.db.query(`SELECT p.ward,
        round(ST_Y(r.point::geometry)*200)/200 AS lat,
        round(ST_X(r.point::geometry)*200)/200 AS lng, count(*)::int AS weight
        FROM problems p JOIN reports r ON r.id=p.report_id
        WHERE p.state<>'Resolved' AND r.point IS NOT NULL AND p.ward=ANY($1::text[])
        GROUP BY 1,2,3 HAVING count(*)>=3`,[indoreWards])).rows
    }
    @Post('overview') @HttpCode(200) @Header('Cache-Control','no-store')
    overview(){return readOverview()}
    @Post('staff/profile') @HttpCode(200)
    async profile(@Headers('cookie') raw:string){
      const {subject,email}=await applicant(raw)
      const row=await member(store.db,subject)
      return {email,state:row?.state,department:row?.department,position:row?.position}
    }
    @Post('staff/apply') @HttpCode(200)
    async requestAccess(@Headers('cookie') raw:string,@Body() body:unknown){
      const {subject,email}=await applicant(raw)
      return validated(application,body,input=>apply(store.db,subject,email,input))
    }
    @Post('staff/team') @HttpCode(200)
    async team(@Headers('cookie') raw:string){
      if(await current(raw)!=='Supervisor')throw new ForbiddenException()
      return (await store.db.query("SELECT id,name,email,department,position,state FROM staff_requests WHERE state IN ('Pending','Approved') ORDER BY id DESC")).rows
    }
    @Post('staff/decision') @HttpCode(200)
    async reviewStaff(@Headers('cookie') raw:string,@Body() body:unknown){
      if(await current(raw)!=='Supervisor')throw new ForbiddenException()
      const admin=auth?'Supervisor':(await accounts.account(cookie(raw))).subject
      return validated(decision,body,input=>decide(store.db,admin,input))
    }
    @Post('staff/department') @HttpCode(200)
    async department(@Headers('cookie') raw:string){
      return departmentQueue(store.db,(await approved(raw,'Head')).department)
    }
    @Post('staff/assign') @HttpCode(200)
    async assign(@Headers('cookie') raw:string,@Body() body:unknown){
      const head=await approved(raw,'Head')
      return validated(change.pick({code:true,version:true,officer:true,note:true}),body,async input=>{
        await work.change({...input,role:'Dispatcher',action:'assign'},head.id)
        return {ok:true}
      })
    }
    @Post('staff/help') @HttpCode(200)
    async assistant(@Headers('cookie') raw:string,@Body() body:unknown){
      if(await resolve(raw)==='Viewer')await approved(raw,'Head')
      else await current(raw)
      return validated(question,body,input=>help(input.message))
    }
    @Post('staff/samples') @HttpCode(200)
    async samples(@Headers('cookie') raw:string){
      await approved(raw,'Viewer')
      return (await store.db.query(`SELECT c.code,c.ward,c.category,c.state,c.registered_at,c.escalated,c.description,
        (SELECT score FROM snapshots WHERE code=c.code ORDER BY id DESC LIMIT 1) AS score
        FROM cases c JOIN reports r ON r.id=c.report_id
        WHERE r.consent_version='synthetic-preview-v1' ORDER BY c.registered_at DESC`)).rows
    }
    @Post('staff/audit') @HttpCode(200) @Header('Cache-Control','no-store')
    async audit(@Headers('cookie') raw:string){
      if(await current(raw)!=='Supervisor')throw new ForbiddenException()
      return (await store.db.query('SELECT code,actor,at FROM audit_reads ORDER BY id DESC LIMIT 100')).rows
    }
    @Post('staff/capture') @HttpCode(200)
    async capture(@Body() body:unknown,@Headers('cookie') raw:string){
      const actor=await current(raw)
      return validated(captureInput,body,c=>issueCapture(store.db,actor,c,!!process.env.DATABASE_URL))
    }
    @Post('staff/media') @HttpCode(200) @Header('Cache-Control','no-store')
    async media(@Body() body:unknown,@Headers('cookie') raw:string){
      const actor=await current(raw)
      return validated(z.object({id:z.uuid(),code:z.string().max(24)}).strict(),body,c=>work.media(actor,c.code,c.id))
    }
    @Post('citizen/link') @HttpCode(200)
    link(@Body() body:unknown){return validated(linkRequest,body,input=>linkReport(store.db,input))}
    @Post('citizen/privacy') @HttpCode(200)
    privacy(@Body() body:unknown){return validated<z.infer<typeof ownRequest>,unknown>(ownRequest,body,c=>ownData(store.db,c))}
    @Post('staff/privacy') @HttpCode(200)
    async review(@Body() body:unknown,@Headers('cookie') raw:string){
      if(await current(raw)!=='Supervisor')throw new ForbiddenException()
      return validated(reviewRequest,body,c=>reviewPrivacy(store.db,c))
    }
    @Post('staff/settings') @HttpCode(200)
    async settings(@Body() body:unknown,@Headers('cookie') raw:string){
      const actor=await current(raw)
      return validated(settings,body,c=>manage(store.db,actor,c))
    }
    @Post('staff/policies') @HttpCode(200) @Header('Cache-Control','no-store')
    async policies(@Body() body:unknown,@Headers('cookie') raw:string){
      const role=await current(raw)
      return validated(policyInput,body,c=>policies(store.db,role,c))
    }
    @Post('staff/alerts') @HttpCode(200)
    async alerts(@Headers('cookie') raw:string){
      const {role:actor,department,scope,enabled}=await inboxActor(raw)
      const [events,pending]=await Promise.all([staffAlerts(store.db,actor,department),pendingWork(store.db,actor,department)])
      const applications=actor==='Supervisor'?(await store.db.query<{id:number}>("SELECT id FROM staff_requests WHERE state='Pending' ORDER BY id DESC")).rows.map(r=>r.id):[]
      return {actor,events,pending,applications,scope,enabled,publicKey:auth?undefined:push?.publicKey}
    }
    @Post('staff/push') @HttpCode(200)
    async staffDevice(@Headers('cookie') raw:string,@Body() body:unknown){
      if(auth)throw new ForbiddenException()
      await inboxActor(raw)
      return validated(staffPush,body,input=>staffPreference(store.db,digest(cookie(raw)),input,push?.publicKey))
    }
    @Post('citizen/alerts') @HttpCode(200)
    updates(@Body() body:unknown){
      return validated(alertRequest,body,data=>citizenAlerts(store.db,data.sessions))
    }
    @Post('citizen/push') @HttpCode(200)
    pushSettings(@Body() body:unknown){
      return validated(pushRequest,body,data=>preference(store.db,data,push?.publicKey))
    }
    @Post('citizen/inbox') @HttpCode(200) @Header('Cache-Control','no-store')
    inbox(@Body() body:unknown){
      return validated(notification,body,c=>notices(store.db,c))
    }
    @Post('demo/queue') @HttpCode(200) @Header('Cache-Control','no-store')
    async queue(@Body() body:unknown,@Headers('cookie') raw:string){
      const actor=await current(raw)
      return validated<z.infer<typeof staff>,unknown>(staff,body,async c=>{if(c.role!==actor)throw new Denied();if(!c.code)return work.list(actor)
        const detail=await work.detail(actor,c.code)
        return cloud&&actor==='Dispatcher'?{...detail,headDispatch:true,choices:[]}:detail})
    }
    @Post('demo/actions') @HttpCode(200)
    async action(@Body() body:unknown,@Headers('cookie') raw:string){
      const actor=await current(raw)
      return validated(change,body,async c=>{if(c.role!==actor||cloud&&c.action==='assign')throw new Denied();await work.change({...c,role:actor});return {ok:true}})
    }
    @Post('tracking/timeline') @HttpCode(200) @Header('Cache-Control','no-store')
    timeline(@Body() body:unknown){
      return validated(timeline,body,c=>work.timeline(hash(c.token),c.session))
    }
    @Post('demo/votes') @HttpCode(200)
    vote(@Body() body:unknown){
      return validated(feedback,body,c=>work.vote(c))
    }
    @Post('demo/messages') @HttpCode(200) @Header('Cache-Control','no-store')
    async send(@Body() body:unknown){
      const parsed=command.safeParse(body)
      if(!parsed.success) throw new BadRequestException()
      try{return await store.send(parsed.data)}
      catch(e){
        if(e instanceof Conflict) throw new ConflictException()
        if(e instanceof InvalidInput) throw new BadRequestException()
        throw e
      }
    }
    @Post('tracking/resolve') @HttpCode(200) @Header('Cache-Control','no-store')
    async track(@Body() body:{token?:string}){
      if(typeof body?.token!=='string'||!/^([a-f0-9]{64})$/.test(body.token)) throw new BadRequestException()
      const result=await store.track(body.token)
      if(!result) throw new NotFoundException()
      return result
    }
  }
  @Module({controllers:[IntakeController]})
  class AppModule {}
  const app=await NestFactory.create<import('@nestjs/platform-express').NestExpressApplication>(AppModule,{rawBody:true})
  app.useBodyParser('json',{limit:'4mb'})
  app.use(async(req:Request,res:HttpResponse,next:NextFunction)=>{
    res.setHeader('Cache-Control','no-store')
    const webhook=req.path==='/v1/webhooks/whatsapp'
    if(req.method==='GET'||webhook)return next()
    const origin=req.headers.origin
    if(origin&&(hosted?origin!==process.env.PUBLIC_ORIGIN:!/^https?:\/\/(127\.0\.0\.1|localhost):(3000|3105)$/.test(origin)))return res.sendStatus(403)
    if(req.headers['x-janasetu']!=='local')return res.sendStatus(403)
    const key=hosted?req.headers['x-forwarded-for']?.toString().split(',').at(-1)?.trim():req.socket.remoteAddress
    try{
      if(req.body?.photo||req.body?.clip){
        if(mediaMode()==='cloudmersive'&&!['external','cloudmersive'].includes(String(req.headers['x-media-scan'])))return res.sendStatus(403)
        if(!await rate(String(key)+':attachments',8))return res.sendStatus(429)
      }
      const login=req.path.endsWith('/login')||req.path.endsWith('/supabase')||req.path.endsWith('/link')||req.path.endsWith('/end-sessions')
      if(!await rate(String(key)+req.path,/\/(transcribe|vision|help)/.test(req.path)?6:login?15:180))return res.sendStatus(429)
    }catch{return res.sendStatus(503)}
    next()
  })
  await app.listen(4310,process.env.CONTAINER==='1'?'0.0.0.0':'127.0.0.1')
  void sweep()
}
main().catch(e=>{console.error(e);process.exit(1)})
