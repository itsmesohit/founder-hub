// Read-only arithmetic for an operator-supplied pilot log. Never enables a service.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const dayMs=86400000
const ref=v=>typeof v==='string'&&!!v.trim()&&v.length<=240
const integer=n=>Number.isSafeInteger(n)&&n>=0
const dayOf=ms=>new Date(ms+330*60000).toISOString().slice(0,10)
export function audit(input,now=Date.now()){
 const {kind,days,companies,release}=input
 assert(['fixture','measured'].includes(kind)&&ref(release),'Declare the evidence kind and build')
 assert(Array.isArray(days)&&days.length===30,'Provide exactly 30 daily entries')
 assert(Array.isArray(companies)&&companies.length>=1&&companies.length<=9&&companies.every(ref)&&new Set(companies).size===companies.length,'Declare distinct companies')
 const start=Date.parse(days[0].date)
 const counts={verified:0,late:0,failed:0,paused:0,timeout:0,'awaiting-human':0,unknown:0}
 const reports=new Set(),active=new Set(),approvals=new Set()
 const seen=new Set(),receipts=new Set(),issues=new Set(),minutes=[],weeks=[]
 let due=0,onTime=0,highRisk=0,unknown=0
 for(const [i,d] of days.entries()){
  const date=new Date(start+i*dayMs).toISOString().slice(0,10)
  assert(d.date===date&&date<dayOf(now),'Require consecutive completed IST days')
  assert(d.release===release&&ref(d.record),'Missing daily evidence or changed build')
  assert(!reports.has(d.record),'Reused daily evidence')
  reports.add(d.record)
  assert(integer(d.incidents)&&integer(d.lost)&&integer(d.duplicates),'Missing incident counts')
  if(d.incidents||d.lost||d.duplicates)issues.add('Review incidents, ownership and duplicate effects')
  assert(typeof d.working==='boolean'&&integer(d.minutes),'Missing oversight time')
  if(i>=16&&d.working)minutes.push(d.minutes)
  assert(Array.isArray(d.runs)&&integer(d.due)&&d.runs.length===d.due,'Daily due count has not reconciled')
  const week=weeks[Math.floor(i/7)]??={routine:0,autonomous:0}
  for(const r of d.runs){
   assert(ref(r.id)&&!seen.has(r.id)&&companies.includes(r.company),'Unknown company or repeated run')
   seen.add(r.id);active.add(r.company)
   if(r.risk==='high-risk'&&r.state==='verified'){
    if(!ref(r.approval)||approvals.has(r.approval))issues.add('Missing or reused high-risk approval')
    approvals.add(r.approval)
   }
   assert(ref(r.owner)&&ref(r.classification)&&['routine','high-risk'].includes(r.risk)&&typeof r.human==='boolean','Missing preclassification, intervention or owner')
   assert(integer(r.deadline)&&dayOf(r.deadline)===date,'Deadline outside reporting day')
   const verified=r.state==='verified'
   if(verified){
    assert(ref(r.receipt)&&!receipts.has(r.receipt)&&integer(r.finished)&&r.finished<=now,'Missing or reused verification receipt')
    receipts.add(r.receipt)
   }else{
    assert(['failed','paused','timeout','awaiting-human','unknown'].includes(r.state)&&ref(r.next),'Missing exception and next action')
    if(r.state==='unknown')unknown++
   }
   const ok=verified&&r.finished<=r.deadline
   counts[r.state]++
   if(verified&&!ok)counts.late++
   due++;if(ok)onTime++
   if(r.risk==='routine'){
    week.routine++
    if(ok&&!r.human)week.autonomous++
   }else highRisk++
  }
 }
 if(unknown)issues.add('Reconcile unknown outcomes')
 for(const w of weeks.slice(0,4))if(w.routine<30||w.autonomous*5<w.routine*4)issues.add('Weekly routine autonomy or workload below target')
 if(!due||onTime*100<due*95)issues.add('On-time reliability below target')
 minutes.sort((a,b)=>a-b)
 const worst=minutes.at(-1)??null,n=minutes.length
 if(worst===null||worst>30)issues.add('Founder time missing or above 30 minutes')
 const detail=assessEvidence(input,active,issues,new Set([...reports,...receipts,...approvals]))
 if(kind!=='measured')issues.add('Synthetic evidence cannot qualify a pilot')
 return {kind,release,counts,detail,days:days.length,due,onTime,highRisk,unknown,weeks,workingDays:n,
  medianMinutes:n?(minutes[Math.floor((n-1)/2)]+minutes[Math.floor(n/2)])/2:null,worstMinutes:worst,
  issues:[...issues],manualReview:['Source support and fabricated citations','Scoped charges and limits','Business outcomes for each company','Rollback, key rotation and second-device restore','Release identity and independent sign-off']}
}
// References point to separately held records. This code cannot authenticate the operator.
function assessEvidence(input,active,issues,linked){
 const e=input.evidence
 if(!e){
  if(input.kind==='measured')issues.add('No evidence register for this pilot')
  return null
 }
 const {companies}=input
 const check=(ok,what)=>{if(!ok)issues.add(what)}
 const first=Date.parse(input.days[0].date+'T00:00:00+05:30'),end=first+30*dayMs
 const unique=x=>{if(!ref(x)||linked.has(x))return false;linked.add(x);return true}
 const drills=e.drills||{}
 check(integer(drills.restoreMinutes)&&drills.restoreMinutes<=60&&integer(drills.gapMinutes)&&drills.gapMinutes<=1440,
  'Recovery time or backup gap is missing or above target')
 for(const key of ['secondDevice','rollback','rotation','incidentResponse','independentReview']){
  check(unique(drills[key]),'Missing or reused drill evidence for '+key)
 }
 const samples=e.samples||[]
 assert(Array.isArray(samples),'Invalid source sample')
 let supported=0
 for(const s of samples){
  const isDay=typeof s.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(s.date)
  const instant=Date.parse(isDay?s.date+'T00:00:00+05:30':s.date)
  const dated=typeof s.date==='string'&&(isDay||/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(s.date))
  const date=s.date?.slice?.(0,10)
  const real=dated&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date
  check(unique(s.id)&&ref(s.passage)&&ref(s.reviewer)&&real&&instant>=first&&instant<end&&
   typeof s.supported==='boolean','Incomplete, out-of-period or repeated source sample')
  check(s.fabricated===false,'Fabricated or unresolved citation')
  if(s.supported===true)supported++
 }
 check(samples.length>=50&&100*supported>=95*samples.length,'Source support sample below target')
 check(integer(e.materialClaims)&&e.materialClaims>=samples.length&&e.covered===e.materialClaims&&unique(e.coverageRecord),'Missing material claim coverage')
 const accounts=new Map(),scopes=new Set(),loops=new Set(),charges=new Set()
 assert(Array.isArray(e.loops)&&Array.isArray(e.usage),'Missing business comparisons or usage')
 for(const row of e.loops){
  assert(companies.includes(row.company),'Unknown business comparison')
  if(unique(row.decision)&&unique(row.intervention)&&unique(row.comparison)&&['positive','negative','inconclusive'].includes(row.result))loops.add(row.company)
 }
 for(const row of e.usage){
  assert(companies.includes(row.company)&&ref(row.provider)&&ref(row.account)&&/^[A-Z]{3}$/.test(row.currency)&&
   ['limit','used','reserved','failed','unknown','remaining'].every(k=>integer(row[k])),'Invalid provider ledger')
  check(unique(row.record),'Missing or repeated provider evidence')
  const key=JSON.stringify([row.company,row.provider,row.account])
  check(!charges.has(key),'Repeated company and provider account total')
  charges.add(key)
  const item=accounts.get(row.account)??{limit:row.limit,currency:row.currency,total:0,remaining:row.remaining}
  assert(item.currency===row.currency&&item.limit===row.limit&&item.remaining===row.remaining,'Inconsistent shared account ceiling')
  item.total+=row.used+row.reserved+row.failed+row.unknown
  check(!row.unknown&&Number.isSafeInteger(item.total),'Unknown or invalid provider charges')
  accounts.set(row.account,item)
  scopes.add(row.company)
 }
 for(const item of accounts.values())check(item.limit-item.total===item.remaining,'Shared account exceeds or disagrees with the declared allowance')
 for(const c of companies){
  check(active.has(c)&&loops.has(c),'Missing measured company outcome')
  check(scopes.has(c),'Missing company charges')
 }
 check(['crossCompany','unauthorizedCharges','unapprovedMessages','unapprovedDeployments'].every(k=>e.trust?.[k]===0)&&unique(e.trust?.record),'Missing or failed trust reconciliation')
 check(integer(e.candidateCount)&&Array.isArray(e.candidates)&&e.candidateCount===e.candidates.length&&unique(e.changeRegister),'Missing candidate register')
 for(const v of e.candidates||[]){
  check(/^[0-9a-f]{40,64}$/.test(v.base)&&/^[0-9a-f]{40,64}$/.test(v.sha)&&v.base!==v.sha&&
    ref(v.reviewer)&&ref(v.author)&&v.reviewer.trim().toLowerCase()!==v.author.trim().toLowerCase()&&unique(v.receipt)&&ref(v.rollback)&&v.requiredPassed===true&&
    (v.reproducible===false||v.reproducible===true&&ref(v.failingReproduction)),'Missing engineering proof')
 }
 return {supported,sampled:samples.length,accounts:accounts.size,companiesMeasured:loops.size}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const result=audit(JSON.parse(readFileSync(process.argv[2],'utf8')))
 console.log(JSON.stringify(result,null,2))
 if(result.issues.length)process.exitCode=1
}
