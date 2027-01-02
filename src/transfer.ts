import {factRecord} from './lib/intelligence'
import {bookSchema} from './lib/settlements'
import {ledger,experimentRecord,correction} from './lib/insights'
import {z} from 'zod'
import {memories} from './lib/role-memory'
import {artifactSchema,planSchema} from './lib/research'
import {priorities,tags,statuses,type Business} from './lib/model'
import {profile} from './lib/agents'
const id=z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)
const text=z.string().max(100000)
const when=z.string().min(8).max(50).refine(v=>Number.isFinite(Date.parse(v)))
const file=z.object({id,name:z.string().min(1).max(180),size:z.number().int().positive().max(25*1024*1024),by:text,created:when})
const person=z.object({entries:memories.optional(),name:z.string().trim().min(1).max(48).regex(/^[^@\x00-\x1f]+$/),parent:text,instructions:text,memory:text,history:z.array(text).max(6),skills:z.array(z.object({name:text,body:text})).max(12).optional()})
// Whitelist records only. Neither provider configuration nor runnable jobs are copied.
const business=z.object({
 id,name:z.string().min(1).max(45),about:text,color:z.number().int().min(0).max(7),goal:text,measure:text,limits:text,
 ideas:z.array(z.object({id,title:text,details:text,state:z.enum(['Inbox','Planned','Parked']),created:when})),
 notes:z.array(z.object({id,title:text,details:text,tag:z.enum(tags),updated:when,by:text})),
 files:z.array(file),
 log:z.array(z.object({time:when,by:text,what:text,ref:text})),
 tasks:z.array(z.object({recovered:z.object({text:z.string().max(17500),at:text,run:text}).optional(),decision:z.object({operation:text,where:text,cost:text,expires:text,identity:text}).optional(),fileReads:z.array(z.object({file:text,run:text,digest:z.string().regex(/^[a-f0-9]{64}$/),time:text})).max(12).optional(),planStep:z.object({kind:z.enum(['draft','manual','review']),check:text,evidence:text}).optional(),research:z.object({agent:text,run:text,plan:planSchema,artifact:artifactSchema}).optional(),id,title:text,details:text,assignee:text,due:text,priority:z.enum(priorities),status:z.enum(statuses),depends:text,idea:text,created:when,updated:when,evidence:text,reason:text,author:text,by:text,requestType:z.enum(['clarification','approval']).optional(),attachments:z.array(id).max(12).optional(),answers:z.array(z.object({question:text,answer:text,by:text,when:when})).optional(),queued:z.unknown().optional()})),
 studio:z.object({facts:z.array(factRecord).max(500).optional(),book:bookSchema.optional(),metrics:ledger.optional(),experiments:z.array(experimentRecord).max(260).optional(),corrections:z.array(correction).max(3650).optional(),profiles:z.array(person).min(1).max(32)})
})
export async function prepareCopy(input:unknown,getFile:(company:string,file:string)=>Promise<Uint8Array>){
 const {companies}=z.object({owner:z.literal(true),companies:z.array(business).min(1).max(100)}).parse(input)
 if(companies.flatMap(c=>c.files).reduce((n,f)=>n+f.size,0)>160*1024*1024)throw Error('Large import')
 const result=[]
 for(const c of companies){
  const source=c.id
  const files:{id:string,bytes:Uint8Array}[]=[]
  for(const f of c.files){
   const bytes=await getFile(source,f.id)
   if(bytes.byteLength!==f.size)throw Error('Attachment size mismatch')
   files.push({id:f.id,bytes})
  }
  const profiles=c.studio.profiles.map(p=>({...profile(p.name),...p,entries:p.entries?.map(x=>({...x,include:false})),skills:p.skills?.map(k=>({...k,enabled:false}))}))
  const tasks=c.tasks.map(({queued,...t})=>{
   if(t.attachments?.some(id=>!files.some(f=>f.id===id)))throw Error('Missing attachment')
   if(queued||t.status==='In progress'){t.status='Blocked';t.reason='Check the original workspace for activity before restarting this task. '+t.reason}
   if(!profiles.some(p=>p.name===t.assignee))t.assignee='Founder'
   return t
  })
  const copy:Business={...c,name:('Copy · '+c.name).slice(0,45),id:crypto.randomUUID(),rev:0,stage:'Paused',members:[],tasks,studio:{profiles,facts:c.studio.facts,experiments:c.studio.experiments,corrections:c.studio.corrections,book:c.studio.book,runs:[],paused:true,...(c.studio.metrics?{metrics:c.studio.metrics}:{})}}
  copy.log=[]
  copy.log.unshift({by:'Local import',what:'Created a paused copy. Check memory, model, permissions and task history before resuming.',time:new Date().toISOString(),ref:''})
  result.push({source,copy,files})
 }
 return result
}
