import type {DatabaseSync} from 'node:sqlite'
import {indexCompany} from './intelligence'
import {activeEntries} from './role-memory'
import {bindGrants} from './grants'
import {trackRuns,cutoff} from './runlog'
import {studio,visible} from './agents'
import {Buffer} from 'node:buffer'
import {env} from '@/lib/bindings'

import {seed} from './seed'
import {apply,createCompany,Problem,requireIt,type Actor} from './work'
import type {Business,Data} from './model'
import {ZodError} from 'zod'

const db=()=>{if(!env.DB)throw new Problem('Storage is unavailable',503);return env.DB}
export function message(e:unknown){
 if(e instanceof ZodError)return e.issues.map(i=>(i.path.join(' / ')||'Field')+' · '+i.message).slice(0,3).join('\n')
 if(e instanceof Problem)return e.message
 return 'Could not access the workspace. Refresh and try again.'
}
export function bad(e:unknown){return Response.json({error:message(e)},{status:e instanceof Problem?e.code:e instanceof ZodError?400:500,headers:{'cache-control':'no-store'}})}
export function json(d:unknown){return Response.json(d,{headers:{'cache-control':'private, no-store'}})}
export function safeRequest(req:Request){
 requireIt(!['cross-site','same-site'].includes(req.headers.get('sec-fetch-site')||''),'Use the workspace directly',403)
 requireIt(req.headers.get('x-founder-hub')==='1','Unrecognised request',403)
}
export async function actor():Promise<Actor>{
 return {name:'Founder',email:'This Windows account',owner:true}
}
// Keep old records readable and compress larger records before the D1 row limit.
async function unpack(data:string,keepRaw=false):Promise<Business>{
 if(data.startsWith('gz:')){
  const raw=Buffer.from(data.slice(3),'base64')
  data=await new Response(new Response(raw).body!.pipeThrough(new DecompressionStream('gzip'))).text()
 }
 const c=JSON.parse(data) as Business
 if(!keepRaw){
  c.log=recent(c)
  for(const p of c.studio?.profiles||[])if(p.entries)p.entries=activeEntries(p.entries)
 }
 return c
}
export async function pack(c:Business){
 const raw=JSON.stringify(c)
 const bytes=new TextEncoder().encode(raw).length
 requireIt(bytes<4000000,'Business record reached its capacity. Store large material as attachments.',413)
 if(bytes<300000)return raw
 const compressed=await new Response(new Response(raw).body!.pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
 const data='gz:'+Buffer.from(compressed).toString('base64')
 requireIt(data.length<1780000,'Compressed business record reached its limit. Use file attachments.',413)
 return data
}
function recent(c:Business){
 const oldest=Date.parse(cutoff())
 return c.log.filter(e=>Date.parse(e.time)>oldest).slice(0,100)
}
export async function trimActivity(d:DatabaseSync,clear=false){
 const save=d.prepare('UPDATE portfolio SET data=? WHERE id=? AND revision=?')
 const rows=d.prepare("SELECT id,revision FROM portfolio WHERE id<>'owner'").all()
 for(const {id,revision} of rows){
  const row=d.prepare('SELECT data FROM portfolio WHERE id=?').get(id!)
  if(!row)continue
  const c=await unpack(String(row.data),true)
  const logs=clear?[]:recent(c)
  let changed=false
  if(clear){
   // Rollback is data recovery. Do not revive schedules or dispatchable authority.
   const s=c.studio=studio(c)
   const assigned=new Set(s.runs.map(r=>r.task))
   for(const task of c.tasks){
    if(task.queued||assigned.has(task.id)){
     if(!['Done','Cancelled'].includes(task.status)){
      task.status='Blocked'
      task.reason='Restored from a snapshot. Check prior receipts before issuing a new authorization.'
     }
     delete task.queued
    }
    delete task.candidate
   }
   delete s.pilot
   delete s.planning
   Object.assign(s,{runs:[],missions:[],alerts:[],channels:[],paused:true,paired:false})
   changed=true
  }
  for(const p of c.studio?.profiles||[])if(p.entries){
   const current=activeEntries(p.entries)
   if(current.length!==p.entries.length){changed=true;p.entries=current}
  }
  if(logs.length===c.log.length&&!changed)continue
  c.log=logs
  save.run(await pack(c),id!,revision!)
 }
}
const allowed=(a:Actor,c:Business)=>a.owner||c.members.some(m=>m.email===a.email)
export async function read(a:Actor,key:string){
 requireIt(key&&key!=='owner','Select a business')
 const row=await db().prepare('SELECT data FROM portfolio WHERE id=?').bind(key).first<{data:string}>()
 const c:Business|null=row?await unpack(row.data):null
 requireIt(c&&allowed(a,c),'Business unavailable',403)
 return c
}
export async function all(a:Actor):Promise<Data>{
 const q=await db().prepare("SELECT data FROM portfolio WHERE id<>'owner' ORDER BY rowid").all<{data:string}>()
 const companies:Business[]=(await Promise.all(q.results.map(r=>unpack(r.data)))).filter(c=>allowed(a,c))
 return {companies,owner:a.owner,me:a.name,email:a.email}
}
export async function mutate(a:Actor,op:string,business:string,rev:number,payload:unknown,uploads:import("./model").DocumentFile[]=[]){
 if(op==='create'){
  const c=createCompany(payload,a)
  await db().prepare("INSERT INTO portfolio(id,owner,revision,data) SELECT ?,owner,0,? FROM portfolio WHERE id='owner'").bind(c.id,JSON.stringify(c)).run()
  return {company:c,id:c.id}
 }
 const c=await read(a,business)
 const conflict='This business changed in another window. Refresh and check the latest version before saving.'
 requireIt(c.rev===rev,conflict,409)
 for(const f of uploads)apply(c,'file',f,a)
 const before=studio(c).runs.map(r=>({...r}))
 const id=apply(c,op,payload,a)
 if(c.studio)c.studio.index=indexCompany(c)
 bindGrants(c,before,a)
 c.rev++
 const snapshot=op==='snapshot'||c.rev%25===0
 const snapshotId=snapshot?crypto.randomUUID():''
 const key='snapshots/'+c.id+'/'+snapshotId
 let oldKey=''
 if(snapshot){
  const s=c.studio??=studio(c)
  s.snapshots=[{rev:c.rev,time:new Date().toISOString(),id:snapshotId},...(s.snapshots||[])]
  if(s.snapshots.length>10)oldKey='snapshots/'+c.id+'/'+s.snapshots.pop()!.id
 }
 const data=await pack(c)
 if(snapshot){
  const safe=visible(c,true)
  const copy={...safe,log:[],tasks:safe.tasks.map(({queued,...t})=>t),studio:{...safe.studio,planning:undefined,missions:[],channels:[],alerts:[],runs:[],paired:false,paused:true,snapshots:[]}}
  requireIt(env.BUCKET,'Backup storage unavailable',503)
  await env.BUCKET.put(key,new TextEncoder().encode(JSON.stringify(copy)))
 }
 const result=await db().prepare("UPDATE portfolio SET revision=?,data=? WHERE id=? AND revision=?").bind(c.rev,data,c.id,rev).run()
 if(snapshot&&result.meta.changes!==1)await env.BUCKET?.delete(key).catch(()=>{})
 requireIt(result.meta.changes===1,conflict,409)
 trackRuns(c,before)
 if(oldKey)await env.BUCKET?.delete(oldKey).catch(()=>{})
 return {company:c,id}
}

// Copy only an immutable, server-listed snapshot. Never import arbitrary client JSON.
// The original is untouched. Immutable file blobs can be shared without copying secrets.
export async function recover(a:Actor,key:string,rev:number,id:string,name:string){
 requireIt(a.owner&&!a.agent,'Only the founder can recover a business',403)
 const current=await read(a,key)
 requireIt(current.rev===rev,'Refresh before recovering this business',409)
 const item=studio(current).snapshots?.find(x=>x.id===id)
 requireIt(item&&name===current.name,'Confirm the business and snapshot first')
 const blob=await env.BUCKET?.get('snapshots/'+current.id+'/'+item.id)
 requireIt(blob,'Recovery record unavailable',404)
 const copy=await new Response(blob.body as any).json() as Business
 requireIt(copy?.id===current.id&&copy.rev===item.rev&&copy.studio?.paused&&!copy.studio.runs.length,'Snapshot mismatch')
 const restoredStudio=studio(copy)
 const when=new Date().toISOString()
 copy.name=('Recovered · '+copy.name).slice(0,45)
 copy.id=item.id
 copy.rev=0
 copy.stage='Paused'
 copy.members=[]
 copy.studio={paused:true,dailyLimit:restoredStudio.dailyLimit,carry:restoredStudio.carry,facts:restoredStudio.facts,experiments:restoredStudio.experiments,corrections:restoredStudio.corrections,book:restoredStudio.book,metrics:restoredStudio.metrics,runs:[],profiles:restoredStudio.profiles.map(p=>({...p,
  checkedAt:undefined,tools:[],secret:'',endpoint:'',format:'ChatGPT',model:'',skills:p.skills?.map(k=>({...k,enabled:false}))}))}
 for(const f of copy.files){
  const original=current.files.find(x=>x.id===f.id)
  requireIt(original&&original.size===f.size,'File reference missing. Resolve attachments before recovery.')
  f.sourceBusiness=original.sourceBusiness||current.id
 }
 for(const t of copy.tasks){
  const uncertain=t.queued||t.status==='In progress'
  delete t.internalCycle
  delete t.queued
  if(t.assignee.includes('@'))t.assignee='Founder'
  if(uncertain){t.status='Blocked';t.reason='Check previous activity before restarting restored work.'}
  t.updated=when
 }
 copy.log=[]
 copy.log.unshift({time:when,by:a.name,what:'Recovered revision '+item.rev+' into a paused copy. Verify files, people and settings before resuming.',ref:''})

 const data=await pack(copy)
 const result=await db().prepare('INSERT OR IGNORE INTO portfolio(id,owner,revision,data) SELECT ?,owner,0,? FROM portfolio WHERE id=? AND revision=?').bind(copy.id,data,key,rev).run()
 requireIt(result.meta.changes===1,'This snapshot was already recovered or the business changed. Refresh and check the portfolio.',409)
 return visible(copy,true)
}
