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
