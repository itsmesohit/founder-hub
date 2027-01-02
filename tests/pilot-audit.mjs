import test from 'node:test'
import assert from 'node:assert/strict'
import {audit} from '../buildtools/pilot-audit.mjs'
function sample(){
 const days=Array.from({length:30},(_,i)=>{
  const date='2025-01-'+String(i+1).padStart(2,'0')
  const runs=Array.from({length:5},(_,j)=>{
   const id=i+'-'+j
   return {id,company:'example',classification:'register-'+id,owner:'reviewer',human:false,risk:'routine',deadline:Date.parse(date)+600000,state:'verified',receipt:'result-'+id,finished:Date.parse(date)}
  })
  return {date,release:'test',record:'day-'+date,incidents:0,duplicates:0,lost:0,working:true,minutes:12,due:5,runs}
 })
 return {days,kind:'fixture',companies:['example'],release:'test'}
}
test('Synthetic month never qualifies and exceptions count against original deadlines',()=>{
 const log=sample(),base=audit(log)
 assert.equal(base.due,150);assert.equal(base.onTime,150)
 assert.equal(base.issues.length,1);assert.match(base.issues[0],/Synthetic/)
 for(const day of log.days.slice(0,9))Object.assign(day.runs[0],{state:'unknown',next:'check receipt'})
 log.days.at(-1).minutes=40
 log.days[0].duplicates=1
 const result=audit(log)
 assert.equal(result.onTime,141);assert.equal(result.unknown,9)
 assert.equal(result.medianMinutes,12);assert.equal(result.worstMinutes,40)
 assert.ok(result.issues.some(x=>x.includes('reliability')))
 assert.ok(result.issues.some(x=>x.includes('duplicate')))
})
test('Reject missing days, future days, omitted jobs, reused receipts, repeated runs and changed release',()=>{
 for(const edit of [d=>d.pop(),d=>d[3].date=d[5].date,d=>d[0].runs.pop(),d=>d[2].release='new',
  d=>d[3].runs[0].receipt=d[4].runs[0].receipt,d=>d[3].runs[0].id=d[4].runs[0].id]){
  const log=sample();edit(log.days);assert.throws(()=>audit(log))
 }
 assert.throws(()=>audit(sample(),Date.parse('2025-01-20')),/completed/)
})

function register(){
 const log=sample()
 log.companies.push('second')
 log.days[0].runs[1].company='second'
 log.evidence={
  drills:{restoreMinutes:60,gapMinutes:1440,secondDevice:'restore',rollback:'rollback',rotation:'rotation',incidentResponse:'incident',independentReview:'review'},
  samples:Array.from({length:50},(_,i)=>({id:'claim-'+i,passage:'archive/page-'+i,date:'2025-01-01',reviewer:'tester',supported:i<48,fabricated:false})),
  materialClaims:70,covered:70,coverageRecord:'index',
  loops:log.companies.map((company,i)=>({company,decision:'decision-'+i,intervention:'action-'+i,comparison:'comparison-'+i,result:i?'negative':'inconclusive'})),
  usage:log.companies.map((company,i)=>({company,record:'ledger-'+i,provider:'mock',account:'shared',currency:'USD',limit:100,used:40,failed:1,unknown:0,reserved:4,remaining:10})),
  trust:{record:'incident-log',crossCompany:0,unauthorizedCharges:0,unapprovedMessages:0,unapprovedDeployments:0},
  changeRegister:'changes',candidateCount:1,candidates:[{base:'a'.repeat(40),sha:'b'.repeat(40),reviewer:'QA',author:'Engineer',receipt:'candidate-1',rollback:'rollback instructions',requiredPassed:true,reproducible:true,failingReproduction:'failed-run'}]
 }
 return log
}
test('The scorecard aggregates shared spend, source support, recovery, approval and negative outcomes without qualifying fixtures',()=>{
 const log=register()
 assert.deepEqual(audit(log).detail,{sampled:50,supported:48,accounts:1,companiesMeasured:2})
 assert.equal(audit(log).issues.length,1)
 for(const change of [
  e=>e.usage[0].used++,e=>e.usage[0].unknown++,e=>e.samples[0].fabricated=true,e=>e.samples[0].supported=false,
  e=>e.loops.pop(),e=>e.covered--,e=>e.drills.restoreMinutes++,e=>e.drills.gapMinutes++,
  e=>e.trust.crossCompany++,e=>delete e.candidates[0].failingReproduction,e=>e.candidates[0].reviewer='Engineer'
 ]){
  const draft=structuredClone(log)
  change(draft.evidence)
  assert.ok(audit(draft).issues.length>1)
 }
 log.days[0].runs[0].risk='high-risk'
 assert.ok(audit(log).issues.some(x=>x.includes('approval')))
 log.days[0].runs[0].approval='decision-only-once'
 assert.equal(audit(log).issues.length,1)
 log.days[0].runs[1].state='paused';log.days[0].runs[1].next='operator'
 assert.equal(audit(log).counts.paused,1)
 log.days[1].record=log.days[0].record
 assert.throws(()=>audit(log),/Reused daily/)
})

test('Pilot rejects samples outside the IST window, repeated account totals and recycled evidence',()=>{
 const log=register()
 log.evidence.samples[0].date='2024-12-31T18:30:00Z'
 log.evidence.samples[1].date='2025-01-30T18:29:59.999Z'
 assert.equal(audit(log).issues.length,1)
 for(const date of ['2024-12-31T18:29:59Z','2024-12-31','2025-01-30T18:30:00Z','2025-01-01T08:00:00',null]){
  const v=structuredClone(log);v.evidence.samples[0].date=date
  assert.ok(audit(v).issues.some(x=>x.includes('out-of-period')))
 }
 const usage=log.evidence.usage
 usage.push({...usage[0],record:'other-ledger',used:0,failed:0,reserved:0,unknown:0})
 log.evidence.drills.secondDevice=log.days[0].runs[0].receipt
 log.evidence.candidates[0].reviewer=' engineer '
 const bad=audit(log).issues
 for(const name of ['company and provider','secondDevice','engineering proof'])assert.ok(bad.some(x=>x.includes(name)))
})
