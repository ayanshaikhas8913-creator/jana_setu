import {application,decision} from './team'
import {question} from './desk-help'
import {writeFileSync} from 'node:fs'
import {z} from 'zod'
import {credentials} from './auth'
import {staffToken} from './supabase-auth'
import {command} from './store'
import {change,feedback,staff,timeline} from './work'
import {notification,policyInput} from './operations'
import {settings} from './management'
import {reviewRequest,ownRequest} from './privacy'
import {captureInput} from './capture'
import {staffPush,alertRequest,pushRequest} from './alerts'
import {speechInput} from './speech'
import {linkRequest} from './report-links'
import {citizenVision,staffVision} from './vision'

const paths:Record<string,unknown>={}
function endpoint(path:string,summary:string,body?:z.ZodType,security?:string){
 const verb=body?'post':'get'
 const callback=path==='auth/callback'||path==='auth/start'
 const schema=body?z.toJSONSchema(body,{io:'input',unrepresentable:'any'}):undefined
 paths['/v1/'+path]={[verb]:{
  summary,
  security:security?[{[security]:[]}]:[],
  parameters:verb==='post'&&path!=='webhooks/whatsapp'?[{name:'X-JanaSetu',in:'header',required:true,schema:{type:'string',const:'local'}}]:[],
  requestBody:body?{required:true,content:{'application/json':{schema}}}:undefined,
  responses:{[callback?'302':'200']:{description:callback?'Redirect':'Success'},400:{description:'Invalid request'},401:{description:'Session required'},403:{description:'Forbidden'},409:{description:'Version or state conflict'},429:{description:'Rate limit'},503:{description:'Provider unavailable'}}
 }}
}
const empty=z.object({})
endpoint('health','Database health')
endpoint('citizen/vision','Suggest a category for a scanned photo with consent',citizenVision)
endpoint('staff/vision','Compare case photos for an authorized staff reviewer',staffVision,'session')
endpoint('ready','Database schema, rate limiter and worker readiness')
endpoint('citizen/link','Issue, cancel or redeem a one-use report access code valid for ten minutes',linkRequest)
endpoint('auth/start','Start OIDC flow')
endpoint('auth/callback','Exchange OIDC code with PKCE, state and nonce validation')
endpoint('auth/login','Local staff login',credentials)
endpoint('auth/supabase','Exchange a verified MFA token for a staff session or check password setup eligibility without creating a session',staffToken)
endpoint('auth/end-sessions','End all desk sessions for the authenticated account',staffToken.pick({accessToken:true}))
endpoint('staff/profile','My staff application',empty,'session')
endpoint('staff/apply','Request staff access',application,'session')
endpoint('staff/team','Supervisor staff directory',empty,'session')
endpoint('staff/decision','Review or revoke staff access',decision,'session')
endpoint('staff/department','Department head queue',empty,'session')
endpoint('staff/assign','Assign within department',change.pick({code:true,version:true,officer:true,note:true}),'session')
endpoint('staff/help','Employee workflow assistant',question,'session')
endpoint('staff/samples','Read-only synthetic cases for approved institute viewers',empty,'session')
endpoint('auth/me','Session and sign-in mode',empty)
endpoint('auth/logout','Revoke session',empty)
endpoint('capabilities','Reporting options. For external media, disclose scanning and send X-Media-Scan=external with attachments.',empty)
endpoint('heatmap','Approximate open-case clusters with at least three cases per grid cell',empty)
endpoint('overview','Aggregate city counts',empty)
endpoint('wards','Public map boundaries for the configured city',empty)
endpoint('citizen/transcribe','Transcribe with consent. Omit provider for automatic selection. When pcm is true supply 16 kHz mono 16-bit PCM WAV.',speechInput)
endpoint('demo/messages','Advance a single intake session',command)
endpoint('demo/queue','Ranked queue or individual case with active reporter confirmation counts during review',staff,'session')
endpoint('demo/actions','Version-checked case command. Reassignment requires a handover note. Acceptance requires a resident summary. Evidence cancels a pending extension.',change,'session')
endpoint('demo/votes','Linked reporter decision',feedback)
endpoint('tracking/resolve','Resolve public tracking link',z.object({token:z.string().regex(/^[a-f0-9]{64}$/)}))
endpoint('tracking/timeline','Read redacted case events and optional personal voting status',timeline)
endpoint('citizen/privacy','Request withdrawal, status or export',ownRequest)
endpoint('citizen/alerts','Latest updates for up to 100 private report sessions',alertRequest)
endpoint('citizen/push','Read, enable or disable browser push for one device and report. Send null to disable.',pushRequest)
endpoint('staff/push','Manage work notifications for this staff session',staffPush,'session')
endpoint('staff/alerts','Recent updates and pending work scoped to the staff account',empty,'session')
endpoint('citizen/inbox','Read notifications and update read position',notification)
endpoint('staff/settings','Roster and SLA rules',settings,'session')
endpoint('staff/privacy','Review requests for content redaction',reviewRequest,'session')
endpoint('staff/policies','Priority proposal and approval workflow',policyInput,'session')
endpoint('staff/capture','Issue location-bound evidence capture challenge',captureInput,'session')
endpoint('staff/media','Retrieve assigned case attachment',z.object({id:z.uuid(),code:z.string().max(24)}),'session')
endpoint('staff/audit','Supervisor access log',empty,'session')
endpoint('staff/jobs','Supervisor job monitoring and retry',z.object({retry:z.uuid().optional()}),'session')
endpoint('webhooks/whatsapp','Signed Meta event',z.object({entry:z.array(z.unknown())}),'signature')
const hook=paths['/v1/webhooks/whatsapp'] as Record<string,unknown>
hook.get={summary:'Verify webhook subscription',parameters:['hub.mode','hub.verify_token','hub.challenge'].map(name=>({name,in:'query',required:true,schema:{type:'string'}})),responses:{200:{description:'Echo challenge'},403:{description:'Invalid verification token'}}}
const spec={openapi:'3.1.0',info:{title:'JanaSetu API',version:'1.0.0'},paths,components:{securitySchemes:{
 session:{type:'apiKey',in:'cookie',name:'js_staff'},signature:{type:'apiKey',in:'header',name:'X-Hub-Signature-256'}
}}}
writeFileSync('docs/openapi.json',JSON.stringify(spec,null,2)+'\n')
console.log(Object.keys(paths).length+' API paths')
