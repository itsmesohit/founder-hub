import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {runPlan} from '../worker/plan.mjs'
import hub from '../app/local.cjs'
const origins=Array.from({length:10},(_,i)=>'https://game'+i+'.example')
const research={kind:'plan',queries:['public puzzles','daily games'],origins,target:10,limit:5,region:'ALL',cap:12,render:false,assisted:false,modelQueries:false,retain:true,grant:true,resume:false}
const goal={typed:1,goal:'Compare ten daily puzzle competitors for Demo Studio',manager:'General Manager',reviewer:'Reviewer',team:['Engineer'],budget:6,repeat:'once',expiresDays:7,authorize:true,research}
const rows=origins.map((o,i)=>({id:i+1,url:o+'/game',target:new URL(o).hostname,query:Math.floor(i/5),at:new Date().toISOString(),method:'HTTPS',failure:'',claim:'Puzzle '+i+' offers daily play.'}))
const plan={version:1,steps:[{tool:'publicResearch',after:0},{tool:'analyze',after:1},{tool:'verify',after:2}]}
const citations=rows.map(({id,claim})=>({id,claim}))
async function fixture(t,typed=1,options={}){
 const root=mkdtempSync(join(tmpdir(),'fh-typed-'))
 t.after(()=>{hub.close();rmSync(root,{recursive:true,force:true})})
 hub.init(root)
 const list=async()=> (await(await hub.dispatch(new Request('fh://workspace/api/hub'))).json()).companies
 const [a,b]=await list()
 const write=async(op,payload)=>{
  const c=(await list())[0]
  const r=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify({op,payload,rev:c.rev,business:c.id})}))
  const out=await r.json()
  assert.equal(r.status,200,out.error)
  return out.id
 }
 await write('profile',{...a.studio.profiles[2],edit:true,tools:['research']})
 const id=await write('mission',{...goal,typed,...options})
 const state=async()=>(await list())[0].studio.missions[0]
 const entry=async()=>{
  await hub.advanceMissions()
  const q=await hub.automaticQueue()
  assert.equal(q.length,1,JSON.stringify(await state()))
  return q[0]
 }
 const invoke=async(e,op,p={},business=a.id)=>{
  const r=await hub.work(business,op,p,['FH_KEY_APICLAW','FH_KEY_SEARCH'],'',e.run,undefined,e.run)
  const out=await r.json()
  assert.equal(r.status,200,JSON.stringify(out))
  return out
 }
 const model=async text=>{
  const e=await entry(),{job}=await invoke(e,'next')
  assert.equal(job.action,'model')
  await invoke(e,'check',{job:e.run,reserveModel:true})
  await invoke(e,'finish',{job:e.run,blocked:false,report:typeof text==='string'?text:JSON.stringify(text)})
  return job.agent
 }
 const sources=async (partial=false,missing='',activity=[],pages=rows)=>{
  const e=await entry(),{job}=await invoke(e,'next')
  assert.equal(job.action,'research')
  const report=await runPlan(job,{business:job.business,agents:[{name:job.agent,tools:['research']}],researchOrigins:partial?[]:origins},{
   verify:()=>invoke(e,'check',{job:e.run}),
   save:research=>invoke(e,'check',{job:e.run,research}),
   search:async q=>(activity.push(q),rows.filter(x=>x.query===research.queries.indexOf(q)&&(!partial||!x.query)).map(x=>({url:x.url,description:'snippet only'}))),
   read:async row=>{
    activity.push(row.url)
    if(row.url===missing)throw Error('page offline')
    return {extract:pages.find(x=>x.url===row.url).claim,engine:'HTTPS'}
   }
  })
  if(partial)await assert.rejects(invoke(e,'finish',{job:e.run,blocked:false,report:'PASS'}),/Incomplete research evidence/)
  await invoke(e,'finish',{job:e.run,blocked:report.startsWith('NEEDS_'),report})
 }
 return {list,state,entry,invoke,model,sources,root,write,id,b,a}
}
test('Demo Studio five snippets cannot satisfy ten sites',async t=>{
 const f=await fixture(t)
 await f.sources(true)
 await hub.advanceMissions()
 assert.match((await f.state()).issue,/0 of 10/)
 assert.deepEqual(await hub.automaticQueue(),[])
})
test('Demo Studio research, manager, analysis and distinct review survive reopen',async t=>{
 const f=await fixture(t)
 await f.sources()
 hub.close();hub.init(f.root)
 assert.equal(await f.model(plan),goal.manager)
 assert.equal(await f.model(citations),'Engineer')
 assert.equal(await f.model({decision:'PASS',ids:rows.map(x=>x.id)}),goal.reviewer)
 await hub.advanceMissions()
 assert.equal((await f.state()).phase,'decision')
 assert.match((await f.state()).receipt,/^[a-f0-9]{64}$/)
 await f.write('acceptCycle',{id:f.id})
 assert.equal((await f.state()).issue,'Completed')
 assert.deepEqual(await hub.automaticQueue(),[])
})
test('Invented PASS has no receipt',async t=>{
 const f=await fixture(t)
 await f.sources();await f.model(plan);await f.model(citations);await f.model('PASS\nAll of the evidence looks good')
 await hub.advanceMissions()
 assert.equal((await f.state()).phase,'decision')
 assert.ok(!(await f.state()).receipt)
 await assert.rejects(f.write('acceptCycle',{id:f.id}),/Evidence or authorization changed/)
 const before=await f.state()
 await f.write('retryReview',{id:f.id})
 assert.equal(await f.model({decision:'PASS',ids:rows.map(x=>x.id)}),goal.reviewer)
 await hub.advanceMissions()
 const after=await f.state()
 assert.equal(after.source,before.source)
 assert.equal(after.used,before.used+1)
 assert.ok(after.receipt)
 await assert.rejects(f.write('retryReview',{id:f.id}),/retry unavailable/)
})
test('Withdrawal prevents a queued claim',async t=>{
 const f=await fixture(t),e=await f.entry()
 await f.write('stopMission',{id:f.id})
 assert.deepEqual(await f.invoke(e,'next'),{job:null})
 assert.deepEqual(await hub.automaticQueue(),[])
})
test('Wrong company cannot claim a scoped job',async t=>{
 const f=await fixture(t),e=await f.entry()
 assert.deepEqual(await f.invoke(e,'next',{},f.b.id),{job:null})
 assert.equal((await f.invoke(e,'next')).job.id,e.run)
})
test('Interrupted claim remains unavailable after restart',async t=>{
 const f=await fixture(t),e=await f.entry()
 await f.invoke(e,'next')
 hub.close();hub.init(f.root);await hub.reconcileInterrupted();await hub.advanceMissions()
 assert.equal((await f.state()).unknown,e.run)
 assert.deepEqual(await hub.automaticQueue(),[])
})
for(const bad of [{...plan,grant:true},{...plan,steps:plan.steps.map(x=>({...x,after:2}))},{...plan,steps:plan.steps.map(()=>plan.steps[0])},{...plan,steps:[{tool:'shell',after:0}]}]){
 test('Reject untrusted manager plan '+JSON.stringify(bad),async t=>{
  const f=await fixture(t)
  await f.sources();await f.model(bad);await hub.advanceMissions()
  assert.equal((await f.state()).phase,'stopped')
  assert.deepEqual(await hub.automaticQueue(),[])
 })
}
test('A changed specialist invalidates the mandate before dispatch',async t=>{
 const f=await fixture(t)
 await f.write('profile',{...f.a.studio.profiles[2],edit:true,tools:['research'],instructions:'Changed after approval'})
 await hub.advanceMissions()
 assert.equal((await f.state()).phase,'stopped')
 assert.deepEqual(await hub.automaticQueue(),[])
})
test('Changing one quotation fails even with a complete ID list',async t=>{
 const f=await fixture(t)
 await f.sources();await f.model(plan)
 await f.model(citations.map((x,i)=>i?x:{...x,claim:'Invented text'}))
 await f.model({decision:'PASS',ids:rows.map(x=>x.id)})
 await hub.advanceMissions()
 assert.ok(!(await f.state()).receipt)
 await assert.rejects(f.write('acceptCycle',{id:f.id}),/Evidence or authorization changed/)
})
test('Pausing one company leaves the other queue runnable',async t=>{
 const f=await fixture(t)
 await f.write('pauseJobs',{paused:true})
 const {typed,research,...legacy}=goal
 const r=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify({op:'mission',payload:legacy,rev:f.b.rev,business:f.b.id})}))
 assert.equal(r.status,200)
 await hub.advanceMissions()
 assert.deepEqual((await hub.automaticQueue()).map(x=>x.business),[f.b.id])
})

test('A failed page resumes alone after restart and consumes one additional job',async t=>{
 const f=await fixture(t),missing=rows[6].url
 await f.sources(false,missing)
 await hub.advanceMissions()
 assert.match((await f.state()).issue,/9 of 10/)
 assert.equal(await hub.advanceMissions(),0)
 await assert.rejects(f.write('retrySources',{id:f.id,authorize:true,origins:['https://else.example']}))
 hub.close();hub.init(f.root)
 await f.write('retrySources',{id:f.id,authorize:true})
 const calls=[]
 await f.sources(false,'',calls)
 assert.deepEqual(calls,[missing])
 await f.model(plan);await f.model(citations);await f.model({decision:'PASS',ids:rows.map(x=>x.id)})
 await hub.advanceMissions()
 const m=await f.state()
 assert.equal(m.used,5)
 assert.ok(m.receipt)
 await f.write('acceptCycle',{id:f.id})
 const brief={id:f.id,goal:'Review the same competitors again',authorize:true}
 await assert.rejects(f.write('repeatChecked',{...brief,team:['Untrusted']}))
 await f.write('repeatChecked',brief)
 const e=await f.entry(),{job}=await f.invoke(e,'next')
 assert.deepEqual(job.params,research)
 await f.write('checkedDispatch',{enabled:false})
 await assert.rejects(f.invoke(e,'check',{job:e.run}))
 assert.equal((await f.state()).unknown,e.run)
 await assert.rejects(f.write('mission',goal),/disabled/)
 await f.write('checkedDispatch',{enabled:true})
 assert.deepEqual(await hub.automaticQueue(),[])
})
test('Checked claims atomically reserve one call, one lease and the exact task',async t=>{
 const f=await fixture(t)
 await f.sources()
 const e=await f.entry()
 const counts=()=>['job_leases','checked_claims'].map(table=>hub.database().prepare('SELECT count(*) n FROM '+table).get().n)
 assert.deepEqual(counts(),[0,0])
 const failed=await hub.work(f.a.id,'next',{},[],'',e.run,undefined,e.run)
 assert.equal(failed.status,409)
 assert.deepEqual(counts(),[0,0])
 const {job}=await f.invoke(e,'next')
 assert.deepEqual(counts(),[1,1])
 const claim=()=>hub.database().prepare('SELECT * FROM checked_claims WHERE run=?').get(e.run)
 assert.equal(claim().artifact,job.task);assert.equal(claim().reserved,1)
 await assert.rejects(f.invoke(e,'finish',{job:e.run,report:'PASS',blocked:false}),/not confirmed/)
 await f.invoke(e,'check',{job:e.run,reserveModel:true})
 assert.equal(claim().reserved,0)
 await assert.rejects(f.invoke(e,'check',{job:e.run,reserveModel:true}),/used or expired/)
 await f.invoke(e,'finish',{job:e.run,report:JSON.stringify(plan),blocked:false})
 assert.deepEqual(counts(),[0,0])
})

const brief={
 findings:rows.map(({id,claim})=>({id,quote:claim,interpretation:'Retention'})),
 proposal:{ids:[1,2],test:'Try a daily reminder in one consented group.',metric:'Seven day returns',stop:'Stop at the first unwanted notification.'},
 unknowns:['Traffic, demand and retention are unknown.']
}
const assessment={decision:'PASS',checks:rows.map(({id})=>({id,supported:true})),limitationsChecked:true,proposalIsHypothesis:true}
test('Cited experiment survives reopen and a superseded review never enters approved history',async t=>{
 const f=await fixture(t,2)
 await f.sources();await f.model(plan);await f.model(brief)
 await f.model({...assessment,checks:assessment.checks.slice(1)})
 await hub.advanceMissions()
 const rejected=(await f.state()).review
 assert.ok(!(await f.state()).receipt)
 await f.write('retryReview',{id:f.id})
 await f.model(assessment)
 hub.close();hub.init(f.root)
 await hub.advanceMissions()
 assert.match((await f.state()).receipt,/^[a-f0-9]{64}$/)
 await f.write('acceptCycle',{id:f.id})
 assert.equal((await f.list())[0].tasks.find(t=>t.id===rejected).status,'Cancelled')
 await f.write('repeatChecked',{id:f.id,goal:'Compare the same sites for retention',authorize:true})
 assert.equal((await f.state()).typed,2)
})
for(const [name,bad] of Object.entries({
 unsupportedInterpretation:{...brief,findings:brief.findings.map((f,i)=>i?f:{...f,interpretation:'Nine million people play this game every month.'})},
 invented:{...brief,findings:brief.findings.map((f,i)=>i?f:{...f,quote:'Unfounded traffic claim for this site'})},
 unrelated:{...brief,proposal:{...brief.proposal,ids:[39]}},
 missing:{...brief,unknowns:[]},
 repeated:{...brief,findings:brief.findings.map(()=>brief.findings[0])}
}))test('Cited experiment rejects '+name+' evidence despite affirmative review',async t=>{
 const f=await fixture(t,2)
 await f.sources();await f.model(plan);await f.model(bad);await f.model(assessment)
 await hub.advanceMissions()
 assert.ok(!(await f.state()).receipt)
 await assert.rejects(f.write('acceptCycle',{id:f.id}),/Evidence or authorization changed/)
})

test('Weekly monitoring requires separate consent and a fresh receipt each time, with no catch-up burst',async t=>{
 const f=await fixture(t,2,{repeat:'weekly',expiresDays:24,monitor:true})
 await assert.rejects(f.write('mission',{...goal,typed:2,repeat:'weekly',goal:'Another research brief'}),/explicitly authorize/)
 const cycle=async()=>{
  await f.sources();await f.model(plan);await f.model(brief);await f.model(assessment)
  await hub.advanceMissions()
  assert.equal((await f.state()).phase,'decision')
 }
 await cycle()
 const time=Date.now()
 t.mock.method(Date,'now',()=>time+8*86400000)
 assert.equal(await hub.advanceMissions(),0)
 await f.write('acceptCycle',{id:f.id})
 const first=await f.state()
 assert.equal(first.accepted.length,1)
 assert.equal(await hub.advanceMissions(),0)
 hub.close();hub.init(f.root)
 Date.now.mock.mockImplementation(()=>time+16*86400000)
 await hub.advanceMissions()
 assert.equal((await f.state()).receipt,undefined)
 assert.equal((await hub.automaticQueue()).length,1)
 await cycle()
 await f.write('acceptCycle',{id:f.id})
 const second=await f.state()
 assert.equal(second.accepted.length,2)
 assert.notEqual(second.accepted[0].receipt,second.accepted[1].receipt)
 Date.now.mock.mockImplementation(()=>time+25*86400000)
 await hub.advanceMissions()
 assert.equal((await f.state()).issue,'Mandate expired')
 assert.deepEqual(await hub.automaticQueue(),[])
})

test('Two approved research cycles link a changed passage to a dated controlled experiment and its outcome',async t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-03-07T04:00Z')})
 const f=await fixture(t,2,{repeat:'weekly',expiresDays:25,monitor:true})
 for(let cycle=0;cycle<2;cycle++){
  const pages=structuredClone(rows),report=structuredClone(brief)
  if(cycle){
   t.mock.timers.tick(7*86400000)
   pages[0].claim=report.findings[0].quote='Puzzle zero offers a new weekly challenge.'
  }
  await f.sources(false,'',[],pages);await f.model(plan);await f.model(report);await f.model(assessment)
  await hub.advanceMissions()
  await f.write('acceptCycle',{id:f.id})
 }
 const [first,second]=(await f.state()).accepted
 assert.equal(first.opportunity,undefined)
 assert.equal(second.opportunity.previous,rows[0].claim)
 assert.equal(second.opportunity.site,rows[0].url)
 const trial={proposal:second.opportunity.proposal,start:'2026-03-15',receipt:second.receipt}
 await assert.rejects(f.write('planTrial',trial),/metrics/)
 const csv=Array.from({length:14},(_,i)=>'2026-03-'+String(i+1).padStart(2,'0')+',USD,20,8,200,5').join('\n')
 await f.write('metrics',{csv})
 await assert.rejects(f.write('planTrial',{...trial,receipt:first.receipt}),/observation/)
 const id=await f.write('planTrial',trial)
 const read=async()=> (await f.list())[0].studio.experiments[0]
 assert.equal((await read()).signal.receipt,second.receipt)
 assert.equal((await read()).baseline,'2.50%')
 t.mock.timers.tick(8*86400000)
 await f.write('measureTrial',{id,result:{control:{visits:200,orders:5,net:2000},variant:{visits:200,orders:6,net:2100},incident:false,reference:'cohort-lab'}})
 hub.close();hub.init(f.root)
 await hub.captureBriefing()
 const result=await(await hub.dispatch(new Request('fh://workspace/api/briefings'))).json()
 assert.match(result[0].summary[0].trials[0].outcome,/Observed target met/)
 assert.equal((await read()).signal.prior,first.source)
})

test('A corrected draft needs two new jobs and a new review while retaining the exact research grant',async t=>{
 const f=await fixture(t,2)
 const bad=structuredClone(brief)
 bad.findings[0].interpretation='Reaches a million daily players.'
 await f.sources();await f.model(plan);await f.model(bad);await f.model(assessment)
 await hub.advanceMissions()
 const before=await f.state()
 assert.ok(!before.receipt)
 await assert.rejects(f.write('retryAnalysis',{id:f.id}))
 await f.write('retryAnalysis',{id:f.id,authorize:true})
 hub.close();hub.init(f.root)
 assert.equal(await f.model(brief),'Engineer')
 assert.equal(await f.model(assessment),'Reviewer')
 await hub.advanceMissions()
 const after=await f.state()
 assert.equal(after.source,before.source);assert.equal(after.plan,before.plan)
 assert.equal(after.used,6);assert.ok(after.receipt)
 await f.write('acceptCycle',{id:f.id})
 const company=(await f.list())[0]
 for(const id of [before.steps[0].id,before.review])assert.equal(company.tasks.find(t=>t.id===id).status,'Cancelled')
 assert.equal((await f.state()).issue,'Completed')
})
