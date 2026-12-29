import type {Snapshot} from './operations'
import type {Tracking} from './intake'
export const officers=['Asha Rao','Dev Shah','Ira Sen'] as const
export const roles=['Dispatcher','Supervisor',...officers] as const
export type Role=typeof roles[number]|`Officer #${number}`
export type DeskRole=Role|'Viewer'
export type Entry={kind:string,at:string,actor?:string,note?:string}
export type Summary=Tracking & {
 version:number,owner_name:string|null,severity:number,round:number,extension_reason:string|null,
 escalated:boolean,previous_code:string|null,excluded:string|null,location:string,description:string,
 reporters:number,score:number,snapshot:Snapshot
}
export type PreviewCase=Pick<Summary,'code'|'ward'|'category'|'state'|'registered_at'|'escalated'|'score'|'description'>
export type Detail=Summary & {headDispatch?:boolean,review?:{confirmed:number,eligible:number},urgencyHint?:string,photoHint?:string,similarCase?:string,choices:{name:string,count:number,capacity:number,specialty:string,resources:string}[],extension_hours:number,history:Snapshot[],feedback:{round:number,comment:string,photo:string|null}[],events:Entry[],proof:{source:string,captured_at:string|null,distance_m:number|null,accuracy_m:number|null,round:number,verdict:string|null,reason:string|null,notes:string,clip:string|null,photo:string|null}[],reports:{latitude:number|null,longitude:number|null,description:string,clip:string|null,pin_x:number|null,pin_y:number|null,match_reason:string|null,photo:string|null}[]}
export type Timeline={events:Entry[],round:number,canVote:boolean,voted:boolean,canDispute:boolean,repair?:{summary:string|null,reminder:string}}
export const actions=['route','assign','start','proof','accept','reject','reinspect','extend','approve','deny','severity','escalate'] as const
export type Action=typeof actions[number]
export function factors(c:Pick<Summary,'severity'|'registered_at'|'reporters'>,now=Date.now()){
  return {severity:c.severity*10,reports:Math.min(30,c.reporters*6),age:Math.min(20,Math.max(0,Math.floor((now-Date.parse(c.registered_at))/8640000)))}
}
