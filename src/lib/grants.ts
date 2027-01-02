// Desktop broker. The renderer and the worker cannot issue or expand a permit.
// Bound to the owner transaction, task revision inputs and local policy at queue time.
import {createHash,randomUUID} from 'node:crypto'
import type {DatabaseSync} from 'node:sqlite'
import {roleId} from './role-memory'
import {database} from '../local'
import type {Business} from './model'
import {studio,type Run} from './agents'
import {requireIt,type Actor} from './work'
type Version=(business:string,role:string,action:string)=>string
let policy:Version=()=> 'local'
export function usePolicyVersion(resolver:Version){policy=resolver}
export const schemaGrants=`
 CREATE TABLE IF NOT EXISTS role_attempts(day TEXT NOT NULL,business TEXT NOT NULL,role TEXT NOT NULL,attempts INTEGER NOT NULL,PRIMARY KEY(day,business,role));
 CREATE TABLE IF NOT EXISTS model_attempts(day TEXT NOT NULL,business TEXT NOT NULL,task TEXT NOT NULL,attempts INTEGER NOT NULL,PRIMARY KEY(day,business,task));
 CREATE TABLE IF NOT EXISTS job_leases(run TEXT PRIMARY KEY,resource TEXT NOT NULL UNIQUE,until_ms INTEGER NOT NULL,FOREIGN KEY(run) REFERENCES run_grants(run) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS checked_claims(
  run TEXT PRIMARY KEY REFERENCES run_grants(run) ON DELETE CASCADE,
  business TEXT NOT NULL, mission TEXT NOT NULL, artifact TEXT NOT NULL UNIQUE,
  day TEXT NOT NULL, reserved INTEGER NOT NULL CHECK(reserved IN (0,1))
 );
 CREATE TABLE IF NOT EXISTS local_identity(id INTEGER PRIMARY KEY,device TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS run_grants(run TEXT PRIMARY KEY,business TEXT NOT NULL,agent TEXT NOT NULL,task TEXT NOT NULL,action TEXT NOT NULL,device TEXT NOT NULL,issuer TEXT NOT NULL,grant_hash TEXT NOT NULL,expires INTEGER NOT NULL,turns INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0);
`
export function grantInit(d:DatabaseSync,resolver?:Version){
 policy=resolver||(()=> 'local')
 d.exec(schemaGrants)
 d.prepare('INSERT OR IGNORE INTO local_identity VALUES(1,?)').run(randomUUID())
}
function deviceId(){return database().prepare('SELECT device FROM local_identity WHERE id=1').get()!.device as string}
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
function limit(r:Run){
 if(r.action==='openhuman')return r.params.mode==='delegate'?1:0
 if(r.action==='model')return 1
 if(!r.analyse)return 0
 if(r.action==='code')return Math.min(31,Number(r.params.turns)+(r.params.reviewer?1:0))
 if(r.action==='computer')return Math.min(12,Number(r.params.steps))
 return 1
}
function fingerprint(c:Business,r:Run){
 const t=c.tasks.find(x=>x.id===r.task)
 const actor=studio(c).profiles.find(a=>a.name===r.agent)
 requireIt(t&&actor&&t.assignee===r.agent&&r.device,'Task no longer belongs to this role',409)
 requireIt(r.action==='model'||r.action==='computer'||actor.tools.includes(r.action),'Tool no longer permitted',403)
 const linked=studio(c).missions?.find(m=>m.engineering?.run===r.id)
 const reviewer=r.action==='code'&&r.params.reviewer?studio(c).profiles.find(p=>p.name===r.params.reviewer):undefined
 if(r.action==='code'&&r.params.reviewer)requireIt(reviewer&&reviewer.name!==actor.name&&reviewer.tools.includes('review'),'Independent reviewer unavailable',409)
 if(linked)requireIt(linked.engineering?.task===r.task&&linked.receipt===linked.engineering.receipt&&
  r.action==='code'&&reviewer?.tools.includes('review')&&engineeringBasis(c,linked),'Engineering source or review permission changed',409)
 const grants=policy(c.id,r.agent,r.action)
 requireIt(grants,'Local policy is missing. Check this business in Local workers.',409)
 const files=(t.attachments||[]).map(id=>{
  const file=c.files.find(f=>f.id===id)
  requireIt(file,'Missing attachment. Check the assignment.',409)
  const bytes=database().prepare('SELECT content FROM blobs WHERE id=?').get((file.sourceBusiness||c.id)+'/'+id)?.content
  requireIt(bytes instanceof Uint8Array&&bytes.length===file.size,'Attachment size changed. Review the file again.',409)
  return [id,file.name,file.size,createHash('sha256').update(bytes).digest('hex')]
 })
 return hash([c.id,deviceId(),roleId(c.id,actor.name),r.id,t.id,t.title,t.details,files,r.agent,actor.format,actor.model,actor.endpoint,actor.secret,r.action,r.params,!!r.analyse,!!r.diagnostic,!!r.toolAuto,actor.inputTypes,actor.dataClass,actor.jobLimit,...(actor.roleLimit===undefined?[]:[actor.roleLimit]),'scope-v2',!!r.automatic,actor.instructions,actor.skills,...(reviewer?[linked?.engineering,reviewer.name,reviewer.format,reviewer.model,reviewer.endpoint,reviewer.secret,reviewer.instructions,reviewer.skills]:[]),grants])
}
export function bindGrants(c:Business,before:Run[],a:Actor){
 const d=database(),runs=studio(c).runs
 for(const old of before)if(!runs.some(r=>r.id===old.id))d.prepare('DELETE FROM run_grants WHERE run=? AND business=?').run(old.id,c.id)
 for(const r of runs){
  if(!r.device)continue
  const previous=before.find(x=>x.id===r.id)
  if(previous){
   if(!!previous.automatic!==!!r.automatic){
    requireIt(a.owner&&!a.agent&&!a.device&&r.action==='model'&&r.automatic&&!r.started,'Only the founder may promote a waiting draft',403)
    // Check the previous permit before changing just the dispatch mode. Never renew it.
    verifyGrant(c,previous)
    requireIt(d.prepare('UPDATE run_grants SET grant_hash=? WHERE run=? AND used=0 AND expires>?').run(fingerprint(c,r),r.id,Date.now()).changes===1,'Review the original authorization',409)
   }
   continue
  }
  requireIt(a.owner&&!a.agent&&!a.device,'Only the local operator can authorize work',403)
  const end=r.action==='app'&&r.toolAuto?r.params.publishAt+900000:Date.now()+86400000
  const turns=limit(r)
  requireIt(Number.isInteger(turns)&&turns>=0,'Invalid turn limit')
  d.prepare('INSERT INTO run_grants(run,business,agent,task,action,device,issuer,grant_hash,expires,turns) VALUES(?,?,?,?,?,?,?,?,?,?)')
   .run(r.id,c.id,r.agent,r.task,r.action,deviceId(),'owner',fingerprint(c,r),end,turns)
 }
}
function allowanceHold(c:Business,r:Run,day:string){
 const profile=studio(c).profiles.find(x=>x.name===r.agent)!
 const usage=database().prepare('SELECT sum(attempts) total,sum(CASE WHEN business=? THEN attempts ELSE 0 END) company,sum(CASE WHEN business=? AND task=? THEN attempts ELSE 0 END) task FROM (SELECT business,task,attempts FROM model_attempts WHERE day=? UNION ALL SELECT business,artifact,1 FROM checked_claims WHERE reserved=1 AND day=?)').get(c.id,c.id,r.task,day,day)!
 const carry=studio(c).carry
 const prior=carry?.day===day?carry:undefined
 const company=prior?.tasks.reduce((sum,item)=>sum+item.used,0)??0
 if(Number(usage.total)>=1000)return 'device_limit'
 if(Number(usage.company)+company>=(studio(c).dailyLimit??250))return 'business_limit'
 if(profile.roleLimit!==undefined){
  const count=database().prepare(`SELECT
   coalesce((SELECT attempts FROM role_attempts WHERE day=? AND business=? AND role=?),0)+
   (SELECT count(*) FROM checked_claims x JOIN run_grants g ON g.run=x.run
     WHERE x.reserved=1 AND x.day=? AND x.business=? AND g.agent=?) n`).get(day,c.id,r.agent,day,c.id,r.agent)!
  if(Number(count.n)+(prior?.roles.find(x=>x.name===r.agent)?.used??0)>=profile.roleLimit)return 'role_limit'
 }
 if(Number(usage.task)+(prior?.tasks.find(x=>x.id===r.task)?.used??0)>=(profile.jobLimit??40))return 'task_limit'
 return ''
}
import {belongs,invalidMission,engineeringBasis} from './missions'
function verifyGrant(c:Business,r:Run){
 if(r.action==='app'&&r.toolAuto)requireIt(Date.now()>=r.params.publishAt&&Date.now()<r.params.publishAt+900000,'Outside scheduled window',409)
 const m=studio(c).missions?.find(m=>belongs(m,r.task))
 if(m)requireIt(m.phase!=='stopped'&&!invalidMission(c,m),'This goal has stopped or expired',409)
 const d=database()
 const g=d.prepare("SELECT * FROM run_grants WHERE run=? AND business=? AND task=? AND agent=? AND action=? AND device=? AND issuer='owner'").get(r.id,c.id,r.task,r.agent,r.action,deviceId())
 requireIt(g&&Number(g.expires)>Date.now()&&Number(g.expires)<=Date.now()+86400000+60000&&g.grant_hash===fingerprint(c,r)&&Number(g.turns)===limit(r),'Grant expired or local access changed. Cancel this job and authorize it again.',409)
}
function resourceId(c:Business,r:Run){
 const target=r.params.project||r.params.target||r.params.server||r.params.file||r.task
 return hash([c.id,target])
}
// Snapshot only. Never allocate a lease or reserve a model call here.
export function pendingHold(c:Business,r:Run){
 try{verifyGrant(c,r)}catch{return 'authorization'}
 if(database().prepare('SELECT 1 FROM job_leases WHERE resource=?').get(resourceId(c,r)))return 'leased'
 return limit(r)>0?allowanceHold(c,r,new Date().toISOString().slice(0,10)):''
}
export function checkGrant(c:Business,r:Run,charge=false,finishing=false){
 const goal=studio(c).missions?.find(m=>m.typed&&belongs(m,r.task))
 verifyGrant(c,r)
 const d=database()
 const tic=Date.now(),day=new Date(tic).toISOString().slice(0,10)
 if(!r.started){
  const resource=resourceId(c,r)
  requireIt(!d.prepare('SELECT 1 FROM job_leases WHERE resource=?').get(resource),'This resource is already in use. Inspect the running job.',409)
  d.prepare('INSERT INTO job_leases VALUES(?,?,?)').run(r.id,resource,tic+1800000)
  if(goal){
   // The artifact is the same company task the worker must finish. Its grant owns
   // the reservation, so revoking an unconsumed claim releases capacity too.
   const reserve=r.action==='model'
   if(reserve)requireIt(!allowanceHold(c,r,day),'No remaining model capacity',409)
   d.prepare('INSERT INTO checked_claims VALUES(?,?,?,?,?,?)').run(r.id,c.id,goal.id,r.task,day,Number(reserve))
  }
 }else{
  requireIt(d.prepare('UPDATE job_leases SET until_ms=? WHERE run=? AND until_ms>?').run(tic+1800000,r.id,tic).changes===1,'Worker lease expired. Reconcile the result before retrying.',409)
 }
 if(goal&&r.started){
  const claim=d.prepare('SELECT reserved,day FROM checked_claims WHERE run=? AND business=? AND mission=? AND artifact=?').get(r.id,c.id,goal.id,r.task)
  requireIt(claim,'Missing checked job reservation. Reconcile the job.',409)
  if(charge){
   requireIt(claim.reserved===1&&claim.day===day,'Reservation used or expired. Review the assignment.',409)
   d.prepare('UPDATE checked_claims SET reserved=0 WHERE run=?').run(r.id)
  }
  if(finishing&&r.action==='model')requireIt(claim.reserved===0,'Model attempt not confirmed',409)
 }
 if(charge){
  d.prepare('DELETE FROM model_attempts WHERE day<?').run(day)
  const hold=allowanceHold(c,r,day)
  requireIt(hold!=='device_limit','Daily model allowance exhausted for this device.',409)
  requireIt(hold!=='business_limit','Company daily model allowance exhausted.',409)
  requireIt(hold!=='role_limit','Daily allowance exhausted for this role.',409)
  requireIt(hold!=='task_limit','Daily allowance exhausted for this task.',409)
  d.prepare('DELETE FROM role_attempts WHERE day<?').run(day)
  d.prepare('INSERT INTO role_attempts VALUES(?,?,?,1) ON CONFLICT(day,business,role) DO UPDATE SET attempts=attempts+1').run(day,c.id,r.agent)
  d.prepare('INSERT INTO model_attempts VALUES(?,?,?,1) ON CONFLICT(day,business,task) DO UPDATE SET attempts=attempts+1').run(day,c.id,r.task)
  const used=d.prepare('UPDATE run_grants SET used=used+1 WHERE run=? AND used<turns AND expires>?').run(r.id,Date.now())
  requireIt(used.changes===1,'This job has used its model allowance. Review the task before another attempt.',409)
 }
}
