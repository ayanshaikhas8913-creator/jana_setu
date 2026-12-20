export const departments=['Public Works','Water supply','Sanitation','Streetlights','Sewerage','Parks','Traffic','Electricity','Public buildings','General triage'] as const
export const baseline={severity:40,reports:25,age:15,impact:20}
export type Weights=typeof baseline
export type Policy={department:string,revision:number,weights:Weights,reason:string,state:'Approved'|'Rejected'|'Pending',proposed_at:string}
export type Snapshot={revision:number,weights:Weights,parts:Weights,score:number,at:string}
export type Notice={code:string,category:string,state:string,ward:string,due_at:string,kind:string,at:string,seq:number,unread:number,needs_vote:boolean}
export const impact:Record<string,number>={'Ward 01':4500,'Ward 02':1500,'Ward 03':3000}
export function calculate(c:{severity:number,reporters:number,registered_at:string,ward:string},weights:Weights,now:number){
 const parts={
   severity:Math.round(weights.severity*c.severity/5),
   reports:Math.round(weights.reports*Math.min(1,c.reporters/5)),
   age:Math.floor(weights.age*Math.min(1,Math.max(0,(now-Date.parse(c.registered_at))/172800000))),
   impact:Math.round(weights.impact*(impact[c.ward]??0)/5000)
 }
 return {parts,score:Object.values(parts).reduce((a,b)=>a+b,0)}
}
