import {z} from 'zod'
import {env} from '@/lib/bindings'
import {attachmentList,readPart,modelSupportsFiles} from '@/lib/attachments'
import {read,mutate,bad,json} from '@/lib/store'
import {requireIt,type Actor} from '@/lib/work'
import {pendingRun,agents,studio,promptFor,reviewerFor,canNotify,decisionLabel} from '@/lib/agents'
import {checkGrant} from '@/lib/grants'
export const dynamic='force-dynamic'
const service:Actor={name:'Device',email:'',owner:true,agent:true,device:true}
// This is a main-process function, not an HTTP route. Scope is fixed by the parent process.
export async function device(business:string,op:string,extra:Record<string,unknown>,keys:string[],clawBlocker='',draftOnly:boolean|string=false,localAccess?:(name:string,tools:string[])=>string,expected?:string,paused=false){
 try{
  requireIt(JSON.stringify(extra).length<125000,'Worker message too large')
  const {job,report,blocked,file,channels,ok,candidate,catalog}=extra as any
  requireIt(typeof business==='string'&&business.length<=100,'Select a business')
  const c=await read(service,business)
  const s=studio(c)
  if(op==='ping'){
   const safe=z.array(z.object({server:z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,47}$/),agents:z.array(z.string().min(1).max(48)).max(32),tools:z.array(z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/)).max(40)})).max(24).parse(catalog||[])
   await env.BUCKET?.put('workers/'+c.id,JSON.stringify({catalog:safe,time:new Date().toISOString()}))
   return json({name:c.name,paused:!!s.paused})
  }
  if(draftOnly&&['notice','noticeResult'].includes(op))return json({notice:null})
  if(op==='notice'){
   const item=[...(s.alerts||[])].reverse().find(n=>n.status==='Pending'&&Array.isArray(channels)&&channels.includes(n.channel)&&canNotify(c,n))
   if(!item)return json({notice:null})
   const task=c.tasks.find(t=>t.id===item.task)!
   await mutate(service,'alertClaim',business,c.rev,{id:item.id})
   return json({notice:{id:item.id,channel:item.channel,task:task.id,business,company:c.name,agent:task.assignee.includes('@')?'Team member':task.assignee,label:decisionLabel(task)}})
  }
  if(op==='noticeResult'){
   await mutate(service,'alertResult',business,c.rev,{id:job,ok})
   return json({ok:true})
  }
  if(op==='finish'&&s.receipts?.includes(job))return json({ok:true,alreadyReceived:true})
  if(op==='next'&&(s.paused||c.stage==='Paused'))return json({job:null})
  const r=op==='next'?pendingRun(c,draftOnly,paused):s.runs.find(j=>j.device&&j.id===job)
  if(op==='next'&&!r)return json({job:null})
  if(op==='next'&&expected!==undefined)requireIt(r?.id===expected,'Queue changed. Check again.',409)
  requireIt(r,'Job unavailable',409)
  const t=c.tasks.find(t=>t.id===r.task),p=agents(c).find(x=>x.name===r.agent)
  requireIt(t&&p&&t.assignee===p.name,'Assignment changed',409)
  if(op!=='finish'||!blocked)checkGrant(c,r,op==='check'&&extra.reserveModel===true,op==='finish')
  const checkCode='HUB-'+r.id.replaceAll('-','').slice(0,12)
  if(r.diagnostic)requireIt(t.diagnostic&&r.action==='model'&&r.automatic&&r.device&&!r.analyse&&!t.attachments?.length,'Invalid agent check',409)
  if(op==='next'){
   const reviewer=r.action==='code'&&r.params.reviewer?reviewerFor(c,t,r.params.reviewer):undefined
   requireIt(r.action!=='code'||!r.params.reviewer||reviewer,'Reviewer unavailable',409)
   for(const role of [(r.action==='model'||r.analyse)?p:null,reviewer]){
    if(role?.secret==='FH_KEY_APICLAW'&&clawBlocker)requireIt(false,clawBlocker+' The job remains queued.',409)
    if(role?.secret)requireIt(keys.includes(role.secret),'Save '+role.secret+' under Connections before running. The job remains queued.',409)
   }
   if(!r.diagnostic&&(r.action==='model'||r.analyse))requireIt(modelSupportsFiles(c,t,p),'Unsupported attachment for this role and protocol. Change the file or choose a compatible model.',409)
   await mutate(service,'move',c.id,c.rev,{id:t.id,status:'In progress'})
   return json({job:{task:t.id,...(r.action==='code'?{focus:t.title}:{}),...(r.action==='research'&&r.params.kind==='plan'&&r.params.resume?{prior:t.research?.artifact}:{}),reviewer,id:r.id,business,agent:r.agent,action:r.action,params:r.params,analyse:r.analyse,...(['computer','send','draft'].includes(r.action)?{attachments:attachmentList(c,t)}:{}),
    ...((r.action==='model'||r.analyse)?{format:p.format,model:p.model,endpoint:p.endpoint,secret:p.secret,brief:r.diagnostic?'Return exactly this code with no other text: '+checkCode:promptFor(c,t,r.action),attachments:r.diagnostic?[]:attachmentList(c,t)}:{})}})
  }
  requireIt(r.started&&t.status==='In progress','Claim the job first',409)
  if(op==='file'){requireIt(!r.diagnostic&&!s.paused&&(r.action==='model'||['computer','send','draft'].includes(r.action)||r.analyse),'Cannot fetch files',403);const part=await readPart(c,t,file) as any
   await mutate(service,'fileReceipt',business,c.rev,{id:t.id,run:r.id,file,digest:part.digest})
   return json(part)}
  if(op==='check'){
   requireIt(!s.paused&&c.stage!=='Paused','Worker paused',409)
   if(extra.research)await mutate(service,'researchStep',business,c.rev,{id:t.id,run:r.id,artifact:extra.research})
   return json({ok:true})
  }
  requireIt(op==='finish'&&typeof report==='string','Unsupported operation')
  if(r.diagnostic){
   const match=!blocked&&report.trim()===checkCode
   const summary=match?'Model check passed. The selected agent returned the exact one-time code.':
    blocked?'Model check blocked. Check Connections, the model settings and Agent logs.':
    'The model responded but did not return the expected code. Check the selected model and its response format.'
   const result=summary+'\n\n'+(localAccess?.(r.agent,p.tools)||'Local tool settings were not available.')+'\n\nNo tool was executed. To test one, save a separate task and choose Run agent.'
   await mutate(service,'move',c.id,c.rev,{id:t.id,...(match?{status:'In review',evidence:result}:{status:'Blocked',reason:result})})
   return json({ok:true,blocked:!match})
  }
  if(!blocked&&r.action==='research'&&r.params.kind==='plan'){
   const state=t.research
   requireIt(state?.run===r.id&&!state.artifact.failure&&state.artifact.rows.filter(x=>x.claim).length>=state.plan.target&&(!r.analyse||state.artifact.draft.trim()&&state.artifact.draftSites===state.artifact.rows.filter(x=>x.claim).length),'Incomplete research evidence',409)
  }
  await mutate(service,'move',c.id,c.rev,{id:t.id,...(blocked?{status:'Blocked',reason:report}:{status:'In review',evidence:report,candidate})})
  return json({ok:true})
 }catch(e){return bad(e)}
}
