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
 const seen=new Set(),receipts=new Set(),issues=new Set(),minutes=[],weeks=[]
 let due=0,onTime=0,highRisk=0,unknown=0
 for(const [i,d] of days.entries()){
  const date=new Date(start+i*dayMs).toISOString().slice(0,10)
  assert(d.date===date&&date<dayOf(now),'Require consecutive completed IST days')
  assert(d.release===release&&ref(d.record),'Missing daily evidence or changed build')
  assert(integer(d.incidents)&&integer(d.lost)&&integer(d.duplicates),'Missing incident counts')
  if(d.incidents||d.lost||d.duplicates)issues.add('Review incidents, ownership and duplicate effects')
  assert(typeof d.working==='boolean'&&integer(d.minutes),'Missing oversight time')
  if(i>=16&&d.working)minutes.push(d.minutes)
  assert(Array.isArray(d.runs)&&integer(d.due)&&d.runs.length===d.due,'Daily due count has not reconciled')
  const week=weeks[Math.floor(i/7)]??={routine:0,autonomous:0}
  for(const r of d.runs){
   assert(ref(r.id)&&!seen.has(r.id)&&companies.includes(r.company),'Unknown company or repeated run')
   seen.add(r.id)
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
 if(kind!=='measured')issues.add('Synthetic evidence cannot qualify a pilot')
 return {kind,release,days:days.length,due,onTime,highRisk,unknown,weeks,workingDays:n,
  medianMinutes:n?(minutes[Math.floor((n-1)/2)]+minutes[Math.floor(n/2)])/2:null,worstMinutes:worst,
  issues:[...issues],manualReview:['Source support and fabricated citations','Scoped charges and limits','Business outcomes for each company','Rollback, key rotation and second-device restore','Release identity and independent sign-off']}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const result=audit(JSON.parse(readFileSync(process.argv[2],'utf8')))
 console.log(JSON.stringify(result,null,2))
 if(result.issues.length)process.exitCode=1
}
