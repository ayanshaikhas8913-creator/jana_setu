import {geminiKey} from './intelligence'
import {z} from 'zod'
export const question=z.object({message:z.string().trim().min(2).max(400)}).strict()
const guide=[
 'Supervisors review Staff access requests. Check the verified email and department against the staff directory before approval.',
 'Dispatchers correct the department on a registered complaint. Department heads choose an available officer in their team. Reassignment needs a handover reason.',
 'Officers open Case queue, start their assigned work and submit repair evidence for review. Supervisors review evidence and extension requests.',
 'Roads go to Public Works, rubbish to Sanitation, leaking supply pipes to Water supply, blocked drains to Sewerage and broken street lamps to Streetlights. Check ownership before referring utility or traffic matters.'
]
export async function help(message:string,key=geminiKey()){
 if(/@|\d{4}|https?:|JS-\w+|\+\d|(?:\d[\s.-]*){7}/i.test(message))return {answer:'Please remove contact details, codes and links. Ask a general workflow question.'}
 const fallback=guide[/rout|road|water|drain|light|garbage/i.test(message)?3:/assign|head|dispatch/i.test(message)?1:/proof|repair|start|evidence/i.test(message)?2:0]
 if(key)try{
   const model=process.env.GEMINI_CHAT_MODEL||'gemini-3.1-flash-lite'
   const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{
     method:'POST',headers:{'x-goog-api-key':key,'Content-Type':'application/json'},signal:AbortSignal.timeout(9000),
     body:JSON.stringify({systemInstruction:{parts:[{text:'Answer only JanaSetu workflow questions using the guide below. Plain text, under 70 words, in the user language. You cannot see cases or perform actions. Never request personal data or credentials. Refer unknowns to the supervisor. '+guide.join(' ')}]},
       contents:[{role:'user',parts:[{text:message}]}],generationConfig:{maxOutputTokens:512}})
   })
   if(response.ok){
     const answer=(await response.json()).candidates?.[0]?.content?.parts?.find((p:{thought?:boolean})=>!p.thought)?.text
     if(typeof answer==='string'&&answer.trim())return {answer:answer.slice(0,900),ai:true}
   }
 }catch{/* Keep workflow help available during outages. */}
 return {answer:fallback,ai:false}
}
