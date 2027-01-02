// This module runs in the desktop main process. No HTTP server, network listener or browser credentials.
import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {mkdirSync,existsSync} from 'node:fs'
import {seed} from './lib/seed'
import {vector,supportDraft} from './lib/intelligence'
import {schema,trimRuns,logPage,trackRuns,step as recordStep} from './lib/runlog'
import {automaticLane,localConfig,studio,pendingRun} from './lib/agents'
import {all,actor,bad,trimActivity} from './lib/store'
import * as hub from './app/api/hub/route'
import * as admin from './app/api/admin/route'
import * as attachment from './app/api/attachment/route'
import {device} from './app/api/worker/route'
import {prepareCopy} from './transfer'
import {modelSupportsFiles} from './lib/attachments'
import {grantInit,pendingHold,schemaGrants} from './lib/grants'
export {usePolicyVersion} from './lib/grants'
let sqlite:DatabaseSync | undefined
let generation=0
export const changes=()=>generation
let pending=Promise.resolve()
export const database=()=>{if(!sqlite)throw Error('Local storage is closed');return sqlite}
export function init(folder:string){
 if(sqlite)throw Error('Already open')
 mkdirSync(folder,{recursive:true,mode:0o700})
 const d=sqlite=new DatabaseSync(join(folder,'portfolio.sqlite'),{allowExtension:false})
 try {
 d.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA journal_size_limit=4194304; PRAGMA wal_autocheckpoint=512; PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE')
 if((d.prepare('PRAGMA user_version').get() as any).user_version>1)throw Error('Newer database version')
 d.exec('CREATE TABLE IF NOT EXISTS portfolio(id TEXT PRIMARY KEY,owner TEXT NOT NULL,revision INTEGER NOT NULL,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS blobs(id TEXT PRIMARY KEY,content BLOB NOT NULL); CREATE TABLE IF NOT EXISTS imports(source TEXT PRIMARY KEY,local TEXT NOT NULL); PRAGMA user_version=1')
 if(!d.prepare("SELECT 1 FROM portfolio WHERE id='owner'").get()){
  const add=d.prepare("INSERT INTO portfolio VALUES(?,'local',0,?)")
  add.run('owner','{}')
  for(const c of seed())add.run(c.id,JSON.stringify(c))
 }
 d.exec(schema)
 // This derived, company-scoped vector cache never contains prompts, role
 // memory, full work products or secrets. Discard it on every company edit.
 d.exec('CREATE TABLE IF NOT EXISTS knowledge_vectors(business TEXT,revision INTEGER,task TEXT,part INTEGER,terms TEXT NOT NULL,PRIMARY KEY(business,task,part)) WITHOUT ROWID')
 for(const event of ['UPDATE','DELETE']){
  d.exec('CREATE TRIGGER IF NOT EXISTS knowledge_clear_'+event+' AFTER '+event+' ON portfolio BEGIN DELETE FROM knowledge_vectors WHERE business=OLD.id; END')
 }
 d.exec('CREATE TABLE IF NOT EXISTS founder_days(day TEXT PRIMARY KEY, at TEXT NOT NULL, summary TEXT NOT NULL)')
 grantInit(d)
 d.exec('COMMIT')
 } catch(e){close();throw e}
}
export function close(){sqlite?.close();sqlite=undefined}
function serial<T>(fn:()=>Promise<T>):Promise<T>{
 const p=pending.then(fn);pending=p.then(()=>{},()=>{});return p
}
async function transaction(doIt:()=>Promise<Response>){
 const d=database()
 d.exec('BEGIN IMMEDIATE')
 try{
  const res=await doIt()
  d.exec(res.ok?'COMMIT':'ROLLBACK')
  if(res.ok)generation++
  return res
 } catch(e){if(d.isTransaction)d.exec('ROLLBACK');throw e}
}
async function archivedSearch(req:Request){
 const owner=await actor()
 if(!owner.owner||req.headers.get('x-founder-hub')!=='1')return new Response(null,{status:403})
 const input=await req.json() as {business:string,rev:number,query:string}
 if(!input||typeof input.query!=='string'||!input.query.trim()||input.query.length>240)return new Response(null,{status:400})
 const c=(await all(owner)).companies.find(v=>v.id===input.business)
 if(!c||c.rev!==input.rev)return new Response(null,{status:409})
 const d=database(),query=new Set(vector(input.query))
 const eligible=c.tasks.filter(t=>!t.diagnostic&&!t.internalCycle&&['Done','Blocked'].includes(t.status))
 const tasks=new Map(eligible.map(t=>[t.id,t]))
 if(!d.prepare('SELECT 1 FROM knowledge_vectors WHERE business=? AND revision=? LIMIT 1').get(c.id,c.rev)){
  d.exec('BEGIN IMMEDIATE')
  try{
   d.prepare('DELETE FROM knowledge_vectors WHERE business=?').run(c.id)
   const write=d.prepare('INSERT INTO knowledge_vectors VALUES(?,?,?,?,?)')
   for(const t of eligible){
    const text=t.status==='Done'?t.evidence:t.reason
    for(let offset=0;offset<Math.max(1,text.length);offset+=460){
     const tokens=vector(t.title+' '+text.slice(offset,offset+520))
     write.run(c.id,c.rev,t.id,offset,JSON.stringify(tokens))
    }
   }
   d.exec('COMMIT')
  }catch(e){if(d.isTransaction)d.exec('ROLLBACK');throw e}
 }
 const best=new Map<string,{id:string,score:number,offset:number}>()
 if(query.size)for(const row of d.prepare('SELECT task,part,terms FROM knowledge_vectors WHERE business=? AND revision=?').iterate(c.id,c.rev)){
  const id=String(row.task)
  if(!tasks.has(id))continue
  const terms:number[]=JSON.parse(String(row.terms))
  const overlap=terms.reduce((sum,n)=>sum+Number(query.has(n)),0)
  const score=overlap/Math.sqrt(query.size*Math.max(terms.length,1))
  if(score>(best.get(id)?.score||0))best.set(id,{id,score,offset:Number(row.part)})
 }
 const results=[...best.values()].sort((a,b)=>b.score-a.score||tasks.get(b.id)!.updated.localeCompare(tasks.get(a.id)!.updated)).slice(0,20)
 return Response.json({total:tasks.size,results},{headers:{'cache-control':'no-store'}})
}
export function dispatch(req:Request){
 return serial(async()=>{
  try{
   const u=new URL(req.url)
   if(u.protocol!=='fh:'||u.host!=='workspace'||u.username||u.password) return new Response(null,{status:403})
   if(u.pathname==='/api/knowledge'&&req.method==='POST')return await archivedSearch(req)
   if(u.pathname==='/api/briefings'&&req.method==='GET'){
    if(!(await actor()).owner)return new Response(null,{status:403})
    const days=database().prepare('SELECT day,at,summary FROM founder_days ORDER BY day DESC LIMIT 31').all()
    return Response.json(days.map(row=>({...row,summary:JSON.parse(String(row.summary))})),{headers:{'cache-control':'no-store'}})
   }
   if(u.pathname==='/api/runs'&&req.method==='GET')return logPage(u)
   const route=u.pathname==='/api/hub'?hub:u.pathname==='/api/attachment'?attachment:u.pathname==='/api/admin'?admin:null
   if(!route)return new Response(null,{status:404})
   if(req.method==='GET')return route.GET(req)
   if(req.method!=='POST')return new Response(null,{status:405})
   return await transaction(()=>route.POST(req))
  }catch(e){return bad(e)}
 })
}
// The private worker entry is never in the renderer route table. The main process
// checks each child message against the business and allowed mode before calling.
export function work(business:string,op:string,extra:Record<string,unknown>={},keys:string[]=[],clawBlocker='',draftOnly:boolean|string=false,localAccess?:(name:string,tools:string[])=>string,expected?:string){
 return serial(async()=>transaction(()=>{
  return device(business,op,extra,keys,clawBlocker,draftOnly,localAccess,expected,op==='next'&&automaticPaused())
 }))
}
// Only internal callers can append phase codes. No request bodies or tool
// parameters are stored in the log. Preserve past runs across profile restarts.
export const progress=(business:string,run:string,code:string)=>serial(async()=>recordStep(business,run,code))
export const automaticPaused=()=>!!database().prepare("SELECT paused FROM run_settings WHERE id=1").get()?.paused
export const pauseAutomatic=(paused:boolean)=>serial(async()=>database().prepare('UPDATE run_settings SET paused=? WHERE id=1').run(Number(paused)))
import {due,belongs} from './lib/missions'
import {reconciliation} from './lib/settlements'
import {assessment,operatingPlan,planningDue,type Assessment} from './lib/insights'
// One actual snapshot on the first available turn. Missed days remain gaps.
export function captureBriefing(at=Date.now()){
 return serial(async()=>{
  if(automaticPaused())return false
  const ist=new Date(at+330*60000)
  if(ist.getUTCHours()*60+ist.getUTCMinutes()<8*60+30)return false
  const day=ist.toISOString().slice(0,10)
  const d=database()
  if(d.prepare('SELECT 1 FROM founder_days WHERE day=?').get(day))return false
  const owner=await actor()
  if(!owner.owner)return false
  const companies=(await all(owner)).companies
  const monday=new Date(Date.parse(day)-((new Date(day).getUTCDay()+6)%7)*86400000).toISOString().slice(0,10)
  const weekly=!d.prepare('SELECT 1 FROM founder_days WHERE day>=? AND day<=? LIMIT 1').get(monday,day)
  const last=d.prepare('SELECT summary FROM founder_days WHERE day<? ORDER BY day DESC LIMIT 1').get(day)
  const prior:{id:string,assessment?:Assessment}[]=last?JSON.parse(String(last.summary)):[]
  const summary=companies.map(c=>{
   const s=studio(c),score=pulse(c,day)
   const live=c.tasks.filter(t=>!['Done','Cancelled'].includes(t.status))
   const exceptions=live.filter(t=>!t.assignee||t.status==='Blocked'||t.due&&t.due<day||t.status==='In review'&&!t.internalCycle).map(t=>({
    id:t.id,owner:!t.assignee||t.status==='In review'?'Founder':t.assignee,
    reason:!t.assignee?'Assign owner':t.status==='Blocked'?'Clear blocker':t.status==='In review'?'Review outcome':'Overdue',
    due:t.due||day
   }))
   const trials=(s.experiments||[]).filter(t=>!t.result||t.recorded&&Date.parse(t.recorded)>at-7*86400000)
    .map(t=>({id:t.id,owner:t.owner,end:t.end,outcome:trialStatus(t,day)}))
   const utc=new Date(at).toISOString().slice(0,10)
   const carried=s.carry?.day===utc?s.carry.tasks.reduce((sum,r)=>sum+r.used,0):0
   const used=Number(d.prepare('SELECT sum(attempts) n FROM model_attempts WHERE business=? AND day=?').get(c.id,utc)!.n)+carried
   const reserved=Number(d.prepare('SELECT count(*) n FROM checked_claims WHERE business=? AND day=? AND reserved=1').get(c.id,utc)!.n)
   const allowance={utc,used,reserved,remaining:Math.max(0,(s.dailyLimit??250)-used-reserved)}
   const capacity=weekly?{
    week:monday,waiting:s.runs.filter(r=>!r.started).length,active:s.runs.filter(r=>r.started).length,
    limit:s.dailyLimit??250,roles:s.profiles.map(p=>({name:p.name,open:live.filter(t=>t.assignee===p.name).length,
     blocked:live.filter(t=>t.assignee===p.name&&t.status==='Blocked').length}))
   }:undefined
   const goals=(s.missions||[]).map(m=>{
    const current=[m.source,m.plan,...m.steps.map(t=>t.id),m.review].map(id=>live.find(t=>t.id===id&&t.status!=='In review')).filter(Boolean)
    return {
    id:m.id,owner:m.unknown||m.phase==='decision'?'Founder':m.phase==='review'?m.reviewer:current[0]?.assignee||m.manager,
    reviewAt:new Date(Math.min(m.expires,m.phase==='sleep'?m.next:at+86400000)).toISOString(),
    phase:m.phase,jobs:m.used,receipt:!!m.receipt,unknown:!!m.unknown,
    next:m.unknown?'Reconcile interrupted request':m.phase==='decision'?'Review evidence':
     m.phase==='stopped'?m.issue==='Completed'||m.issue==='Internal review passed'?'Closed':'Inspect blocker':
     m.phase==='sleep'?'Wait for schedule':'Check next assignment'
   }})
   return {id:c.id,name:c.name,plan:operatingPlan(c,day),assessment:assessment(c,day,prior.find(row=>row.id===c.id)?.assessment),reconciliation:reconciliation(s.metrics,s.book,day).summary,allowance,exceptions,trials,capacity,paused:c.stage==='Paused'||!!s.paused,metrics:score.summary,
    sources:(s.observations||[]).map(x=>({name:x.source,at:x.at,end:x.end})),goals}
  })
  const result=await transaction(async()=>{
   d.prepare('INSERT INTO founder_days VALUES(?,?,?)').run(day,new Date(at).toISOString(),JSON.stringify(summary))
   d.prepare('DELETE FROM founder_days WHERE day NOT IN (SELECT day FROM founder_days ORDER BY day DESC LIMIT 31)').run()
   return Response.json({ok:true})
  })
  return result.ok
 })
}
export function advanceMissions(){
 return serial(async()=>{
  if(automaticPaused())return 0
  const owner=await actor()
  let n=0
  for(let c of (await all(owner)).companies){
   if(c.stage==='Paused'||studio(c).paused)continue
   if(planningDue(c)){
    const schedule=async(op:string)=>transaction(async()=>{
     const out=await mutate({...owner,name:'Portfolio planner'},op,c.id,c.rev,{})
     c=out.company
     return Response.json({ok:true})
    })
    try{await schedule('advancePlanning');n++}
    catch{await schedule('planningHold');n++}
   }
   for(const m of studio(c).missions||[]){
    if(!due(c,m))continue
    try{
     await transaction(async()=>{
      const out=await mutate(owner,'advanceMission',c.id,c.rev,{id:m.id})
      c=out.company
      return Response.json({ok:true})
     })
     n++
    }catch{
     // Failed creation must not retry indefinitely. Revoke the mandate atomically.
     await transaction(async()=>{
      const out=await mutate(owner,'stopMission',c.id,c.rev,{id:m.id,systemFailure:true})
      c=out.company
      return Response.json({ok:true})
     })
     n++
    }
   }
  }
  return n
 })
}
export function automaticQueue(){
 return serial(async()=>{
  if(automaticPaused()||!database().prepare("SELECT 1 FROM run_log WHERE automatic=1 AND started='' AND closed='' LIMIT 1").get())return []
  const companies=(await all(await actor())).companies
  return companies.flatMap(c=>automaticLane(c).map(r=>{
   const p=studio(c).profiles.find(a=>a.name===r.agent)!
   return {business:c.id,run:r.id,secret:r.action==='model'||r.analyse?p.secret:'',...(r.toolAuto&&(r.action==='research'||r.action==='code'&&!!r.params.query)&&r.params.engine!=='openhuman'?{research:true}:{})}
  }))
 })
}
// Expiring permission is a business-state change, separate from log retention.
export function releaseExpired(){
 return serial(async()=>{
  const d=database(),at=Date.now()
  const queued=d.prepare(`SELECT l.business,l.run FROM run_log l LEFT JOIN run_grants g
   ON g.run=l.run AND g.business=l.business
   WHERE l.started='' AND l.closed='' AND (g.run IS NULL OR g.expires<=?)`).all(at)
  if(!queued.length)return 0
  const service={...await actor(),agent:true,device:true}
  let count=0
  d.exec('BEGIN IMMEDIATE')
  try{
   for(const key of new Set(queued.map(x=>String(x.business)))){
    const c=await read(service,key)
    const runs=studio(c).runs.filter(r=>r.device&&!r.started&&queued.some(x=>x.business===key&&x.run===r.id)).map(r=>r.id)
    if(!runs.length)continue
    await mutate(service,'expireWaiting',key,c.rev,{runs})
    count+=runs.length
   }
   d.exec('COMMIT')
   if(count)generation++
   return count
  }catch(e){if(d.isTransaction)d.exec('ROLLBACK');throw e}
 })
}
export function cleanup(){
 return serial(async()=>{
  const d=database()
  d.exec('BEGIN IMMEDIATE')
  try{
   trimRuns()
   await trimActivity(d)
   d.exec('COMMIT')
  }catch(e){if(d.isTransaction)d.exec('ROLLBACK');throw e}
 })
}
export function restoreJournal(){
 return serial(async()=>{
  const companies=(await all(await actor())).companies
  for(const c of companies)trackRuns(c,[],true)
 })
}
export function draftBusinesses(){
 return serial(async()=>(await all(await actor())).companies.filter(c=>pendingRun(c,true,automaticPaused())).map(c=>c.id))
}
export function configurations(){
 return serial(async()=>(await all(await actor())).companies.map(c=>({name:c.name,paused:!!studio(c).paused,stagePaused:c.stage==="Paused",policy:localConfig(c)})))
}
export async function sanitizeSnapshot(d:DatabaseSync){
 d.exec(schema+schemaGrants)
 if(d.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='knowledge_vectors'").get())d.exec('DELETE FROM knowledge_vectors')
 // SQLite copies may not have foreign-key cascades enabled. Keep usage counters.
 d.exec('DELETE FROM job_leases; DELETE FROM checked_claims; DELETE FROM run_grants; DELETE FROM run_log; DELETE FROM local_identity; UPDATE run_settings SET paused=1 WHERE id=1')
 await trimActivity(d,true)
}
export function backup(dest:string){
 return serial(async()=>{
  if(existsSync(dest))throw Error('Choose a new filename')
  database().prepare('VACUUM INTO ?').run(dest)
  const d=new DatabaseSync(dest,{allowExtension:false})
  try{
   d.exec('PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON; DELETE FROM run_log')
   await sanitizeSnapshot(d)
   if(d.prepare('PRAGMA integrity_check').get()?.integrity_check!=='ok')throw Error('Backup incomplete')
  }finally{d.close()}
 })
}
export async function importOnline(data:unknown,getFile:(company:string,file:string)=>Promise<Uint8Array>){
 // Pull and validate before starting the local write. The network reader is injected by the host.
 const records=await prepareCopy(data,getFile)
 return serial(async()=>{
  const d=database()
  let count=0
  d.exec('BEGIN IMMEDIATE')
  try{
   for(const {source,copy,files} of records){
    if(d.prepare('SELECT 1 FROM imports WHERE source=?').get(source)) continue
    const next=JSON.stringify(copy)
    if(Buffer.byteLength(next)>3800000)throw Error('Oversize record')
    d.prepare("INSERT INTO portfolio VALUES(?,'local',0,?)").run(copy.id,next)
    for(const f of files)d.prepare('INSERT INTO blobs VALUES(?,?)').run(copy.id+'/'+f.id,f.bytes)
    d.prepare('INSERT INTO imports VALUES(?,?)').run(source,copy.id)
    count++
   }
   d.exec(schema)
 d.exec('COMMIT')
   return count
  }catch(e){if(d.isTransaction)d.exec('ROLLBACK');throw e}
 })
}

import {createPortable,inspectPortable,restorePortable} from './recovery'
export const encryptedBackup=(dest:string,pass:string)=>serial(async()=>{
 const d=database()
 const companies=(await all(await actor())).companies
 return createPortable(d,companies,dest,pass)
})
export async function openBackup(file:string,pass:string){
 const saved=await inspectPortable(file,pass)
 return {date:saved.date,summary:saved.summary,restore:()=>serial(async()=>{
  const receipt=await restorePortable(database(),saved)
  generation++
  return receipt
 })}
}

// Scope is calculated on the main process. The claim rechecks exact identity
// in its own transaction. Never silently select the next run after a race.
import {waiting} from './lib/model'
import {read,mutate} from './lib/store'
import {currentNotice,reviewerFor} from './lib/agents'
// Internal only. The renderer receives a single fixed code from the main process.
export function queueStatus(id:string,run:string){
 return serial(async()=>{
  const c=await read(await actor(),id),s=studio(c)
  const r=s.runs.find(x=>x.device&&x.id===run)
  if(!r)return {code:'gone'}
  if(r.started)return {code:'active'}
  if(s.paused||c.stage==='Paused')return {code:'business_paused'}
  const automatic=!!(r.automatic||r.toolAuto)
  if(automatic&&automaticPaused())return {code:'auto_paused'}
  const t=c.tasks.find(x=>x.id===r.task),p=s.profiles.find(x=>x.name===r.agent)
  if(!p||!t||t.assignee!==p.name||t.status!=='To do')return {code:'assignment'}
  if(waiting(t,c))return {code:'dependency'}
  const code=pendingHold(c,r)
  if(code)return {code}
  const usesModel=r.action==='model'||r.analyse
  if(usesModel&&!r.diagnostic&&!modelSupportsFiles(c,t,p))return {code:'file_type'}
  const review=r.action==='code'&&r.params.reviewer
  const reviewer=review?reviewerFor(c,t,r.params.reviewer):undefined
  if(review&&!reviewer)return {code:'reviewer'}
  const search=r.action==='research'||r.action==='code'&&!!r.params.query
  const core=r.action==='openhuman'||search&&r.params.engine==='openhuman'
  const keys:Record<string,string>={brave:'FH_KEY_SEARCH',serper:'FH_KEY_SERPER',tavily:'FH_KEY_TAVILY',reach:'FH_KEY_REACH'}
  const providers:string[]|undefined=r.action==='research'?r.params.providers:undefined
  return {code:'',automatic,action:r.action,agent:r.agent,secrets:[usesModel?p.secret:'',reviewer?.secret,...(providers||[]).map(k=>keys[k])].filter(Boolean),
   search:search&&!core&&!providers,core,delegate:r.action==='openhuman'&&r.params.mode==='delegate'}
 })
}
export function nextScope(id:string,drafts:boolean|string){
 return serial(async()=>{
  return pendingRun(await read(await actor(),id),drafts,automaticPaused())
 })
}
export const holdBusiness=(id:string,paused:boolean)=>serial(async()=>transaction(async()=>{
 const owner=await actor(),c=await read(owner,id)
 await mutate(owner,'pauseJobs',id,c.rev,{paused})
 return Response.json({ok:true})
}))
export const reconcileInterrupted=(id?:string,onlyRun?:string,readHeld?:(business:string,run:string)=>string,onStop?:()=>void)=>serial(async()=>transaction(async()=>{
 const owner=await actor()
 let interrupted=0
 for(let c of (await all(owner)).companies){
  if(id&&c.id!==id)continue
  for(const n of studio(c).alerts||[]){
   if(!onlyRun&&n.status==='Sending'&&currentNotice(c,n)){
    c=(await mutate({...owner,agent:true,device:true},'alertResult',c.id,c.rev,{id:n.id,ok:false})).company
    interrupted++
   }
  }
  for(const job of studio(c).runs){
   if(!job.device||!job.started||onlyRun&&job.id!==onlyRun)continue
   const report=job.diagnostic?'':readHeld?.(c.id,job.id)||''
   c=(await mutate({...owner,held:{run:job.id,report}},'cancelJob',c.id,c.rev,{id:job.task})).company
   interrupted++
  }
 }
 if(interrupted&&onStop){onStop();database().exec('UPDATE run_settings SET paused=1 WHERE id=1')}
 return Response.json({interrupted})
}))

// No write or control endpoints are exported to a separate review process.
import {pulse,trialStatus} from './lib/insights'
type Teammate={user:string,role:'operator'|'reviewer'|'contributor',companies:string[],email?:string}
type Company=import('./lib/model').Business
type Assignment=import('./lib/model').Task
const personal=(c:Company,u:Teammate,t:Assignment)=>!!u.email&&c.members.some(p=>p.email===u.email)&&u.email===t.assignee
const shared=(c:Company,u:Teammate,t:Assignment)=>!t.internalCycle&&!t.diagnostic&&(u.role!=='contributor'||personal(c,u,t))
const acceptable=(c:Company,u:Teammate,t:Assignment)=>u.role==='operator'&&t.status==='In review'&&!!t.evidence.trim()&&!t.candidate&&!t.queued&&!personal(c,u,t)&&c.members.some(p=>p.email===t.assignee)
function mobileJobs(c:Company,u:Teammate){
 if(u.role!=='operator')return undefined
 const s=studio(c)
 return s.runs.flatMap(r=>{
  const t=c.tasks.find(t=>t.id===r.task)
  if(!t||!shared(c,u,t)||r.diagnostic)return []
  const removable=!r.started&&r.action==='model'&&r.device&&r.automatic===true&&t.status==='To do'&&!s.missions?.some(m=>belongs(m,t.id))
  return [{id:r.id,task:t.id,title:t.title,agent:r.agent,operation:r.action,started:r.started,created:r.created,removable}]
 })
}
const triage=(t:Assignment)=>['Blocked','In review','In progress','To do','Done','Cancelled'].indexOf(t.status)
export const teamView=(u:Teammate)=>serial(async()=>(await all(await actor())).companies.filter(c=>u.companies.includes(c.id)).map(c=>({
 id:c.id,name:c.name,rev:c.rev,paused:!!c.studio?.paused,summary:u.role==='contributor'?'Your assignments':pulse(c).summary,
 assignees:u.role==='operator'?['Founder',...c.members.map(p=>p.email),...studio(c).profiles.map(p=>p.name)]:[],
 jobs:mobileJobs(c,u),
 status:c.studio?.paused?'Paused':u.role==='operator'?studio(c).runs.length+' jobs in the queue or running':'Team workspace',
 tasks:c.tasks.filter(t=>shared(c,u,t)).sort((a,b)=>triage(a)-triage(b)).slice(0,200).map(t=>({id:t.id,title:t.title,assignee:t.assignee,status:t.status,due:t.due,details:t.details,evidence:t.evidence,reason:t.reason,comments:t.comments||[],mine:personal(c,u,t),accept:acceptable(c,u,t)}))
})))
export const teamChange=(u:Teammate,p:any)=>serial(async()=>transaction(async()=>{
 try{
  const owner=await actor(),c=await read(owner,p.business)
  const no=()=>Response.json({error:'Denied'},{status:403})
  if(!u.companies.includes(c.id)||p.rev!==c.rev)return no()
  const act=async(op:string,data:unknown)=>mutate({...owner,name:u.user},op,c.id,c.rev,data)
  if(p.op==='pause'&&u.role==='operator')await act('pauseJobs',{paused:true})
  else if(p.op==='unqueue'&&u.role==='operator'){
   const job=mobileJobs(c,u)?.find(j=>j.id===p.job&&j.removable)
   if(!job)return no()
   await act('cancelJob',{id:job.task})
  }
  else if(p.op==='assign'&&u.role==='operator')await act('task',{title:p.title,assignee:p.assignee})
  else{
   const t=c.tasks.find(x=>x.id===p.task)
   if(!t||!shared(c,u,t))return no()
   if(p.op==='comment')await act('discussion',{task:t.id,text:p.text,by:u.user})
   else if(p.op==='accept'&&acceptable(c,u,t))await act('move',{id:t.id,status:'Done'})
   else if(p.op==='submit'&&personal(c,u,t)&&['To do','In progress'].includes(t.status)&&typeof p.text==='string'&&p.text.trim())await act('move',{id:t.id,status:'In review',evidence:p.text})
   else return no()
  }
  return Response.json({ok:true})
 }catch(e){return bad(e)}
}))
export const conversation=(business:string)=>serial(async()=>{
 const c=await read(await actor(),business)
 return (c.studio?.inbox||[]).map(m=>{
  const faq=!m.task&&!m.status?supportDraft(c,m.text).source:undefined
  return {...m,faq:faq?.version,draft:faq?.passage||c.tasks.find(t=>t.id===m.task)?.evidence?.slice(0,2800)}
 })
})
export const chatWrite=(business:string,op:'incoming'|'replyState',payload:{id:string})=>serial(async()=>transaction(async()=>{
 const owner=await actor(),c=await read(owner,business)
 if(op==='incoming'){
  const db=database()
  db.exec('CREATE TABLE IF NOT EXISTS seen_messages(company TEXT,id TEXT,PRIMARY KEY(company,id))')
  if(!db.prepare('INSERT OR IGNORE INTO seen_messages VALUES (?,?)').run(business,payload.id).changes)return Response.json({duplicate:true})
 }
 await mutate(owner,op,business,c.rev,payload)
 return Response.json({ok:true})
}))
export const recordTotals=(business:string,payload:unknown)=>serial(async()=>transaction(async()=>{
 const owner=await actor(),c=await read(owner,business)
 await mutate(owner,'observations',business,c.rev,payload)
 return Response.json({ok:true})
}))
export const receiveFeedback=(business:string,payload:unknown)=>serial(async()=>transaction(async()=>{
 try{
  const owner=await actor(),c=await read(owner,business)
  await mutate(owner,'feedback',business,c.rev,payload)
  return Response.json({ok:true})
 }catch(e){return bad(e)}
}))
export const reviewFeed=(totals=false)=>serial(async()=>(await all(await actor())).companies.map(c=>({
 id:c.id,name:c.name,...(totals===true?{overview:{
  summary:pulse(c).summary,files:c.files.length,members:c.members.length,roles:studio(c).profiles.length,
  active:(studio(c).missions||[]).filter(m=>m.phase!=='stopped').length,
  paused:!!studio(c).paused||c.stage==='Paused',
  experiments:(studio(c).experiments||[]).slice(0,5).map(e=>({end:e.end,result:trialStatus(e)}))
 }}:{}),items:c.tasks.filter(t=>t.status==='Blocked'||t.status==='In review'&&!t.internalCycle)
  .map(({id,title,status,priority,updated})=>({id,title,status,priority,updated}))
})))
export async function restoreDrill(file:string,pass:string){
 const snapshot=await inspectPortable(file,pass)
 const d=new DatabaseSync(':memory:',{allowExtension:false})
 try{
  d.exec('CREATE TABLE portfolio(id TEXT PRIMARY KEY,owner TEXT,revision INTEGER,data TEXT);CREATE TABLE blobs(id TEXT PRIMARY KEY, content BLOB);CREATE TABLE imports(source TEXT PRIMARY KEY,local TEXT)')
  d.exec(schemaGrants)
  const receipt=await restorePortable(d,snapshot)
  for(const {copy} of snapshot.records){
   if(copy.stage!=='Paused'||!studio(copy).paused||studio(copy).runs.length||copy.members.length||studio(copy).profiles.some(p=>p.secret||p.endpoint||p.tools.length))throw Error('Unsafe restored identity')
  }
  if(d.prepare('PRAGMA integrity_check').get()?.integrity_check!=='ok')throw Error('Restore validation failed')
  return receipt
 }finally{d.close()}
}
