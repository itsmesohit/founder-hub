import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {normalizeReport,researchAnswer} from '../worker/report.mjs'
import {runPlan} from '../worker/plan.mjs'
import {canonical,permittedIP,publicPage,readApproved} from '../worker/public-page.mjs'
import {research,brave} from '../worker/research.mjs'
import hub from '../app/local.cjs'
const actor='Product & Growth'
const origins=Array.from({length:10},(_,i)=>'https://game'+i+'.example')
const queries=Array.from({length:8},(_,i)=>'approved public words '+i)
const params={kind:'plan',grant:true,retain:true,render:false,assisted:false,modelQueries:false,resume:false,target:10,region:'ALL',cap:24,limit:5,origins,queries}
const job={params,action:'research',agent:actor,business:'fixture',brief:'private memory sent only to model'}
const policy={agents:[{name:actor,tools:['research']}],business:job.business,researchOrigins:origins}
const verify=async()=>{}
const search=async(q,n,region)=>{
 assert(queries.includes(q));assert.equal(n,5);assert.equal(region,'ALL')
 const i=queries.indexOf(q)
 return [i,i+1,i+2,i,i].map((k,z)=>({url:origins[k]+'/home?utm_source='+z+'#section',description:'ephemeral'}))
}
const read=async x=>({extract:x.target+' lets you solve one puzzle daily.',engine:'Chromium'})
const run=(p={},overrides={})=>runPlan({...job,params:{...params,...p}},policy,{verify,save:verify,search,read,...overrides})
test('Research blocker markers and evidence survive ASCII and full-width punctuation, with or without a useful question',()=>{
 for(const kind of ['INPUT','APPROVAL'])for(const sep of [':','：'])for(const question of ['','Which sites?']){
  const value=normalizeReport(researchAnswer('**NEEDS_'+kind+sep+'** '+question,{pages:0,snippets:5,sources:'[1] https://example.org'}))
  assert(value.startsWith('NEEDS_'+kind+': '))
  assert(value.includes(question||'5 snippet(s) only'))
  assert(value.endsWith('Sources\n[1] https://example.org'))
 }
 for(const raw of ['','：','NEEDS_UNKNOWN','**NEEDS_INPUT：**'])assert.match(normalizeReport(raw),/^NEEDS_INPUT:/)
})
test('Search plan uses only approved public queries, hides snippets, deduplicates pages and keeps the original five-result ceiling',async()=>{
 let report,calls=0
 await run({},{save:x=>{report=x},search:async(...args)=>{calls++;return search(...args)}})
 assert.equal(calls,8);assert.equal(report.rows.length,10);assert.equal(report.reads,10)
 assert.equal(report.failure,'')
 assert(!JSON.stringify(report).includes('ephemeral'))
 await assert.rejects(run({assisted:true}),/Invalid/)
 await assert.rejects(run({grant:false}),/Invalid/)
 await assert.rejects(run({queries:[...queries,'one more']}),/Invalid/)
 await assert.rejects(research({...job,params:{query:'test',limit:6}},policy,{verify}),/1–5/)
 await run({cap:3},{save:x=>{report=x}})
 assert.equal(report.reads,3);assert.equal(report.failure,'budget')
 process.env.FH_KEY_SEARCH='fixture'
 try{
  await brave(queries[1],5,'US',async(url,opts)=>{
   assert.equal(new URL(url).searchParams.get('country'),'US')
   assert.equal(new URL(url).searchParams.get('q'),queries[1])
   assert(!url.includes('private'));assert.equal(opts.redirect,'error')
   return Response.json({web:{results:[]}})
  })
 }finally{delete process.env.FH_KEY_SEARCH}
})
test('A private or mixed answer, unapproved origin, HTTP redirect and query credentials cannot reach a second request',async()=>{
 for(const ip of ['127.0.0.1','169.254.169.254','10.0.0.2','172.18.2.4','100.64.0.1','192.168.1.1','::1','198.18.0.1','192.0.2.1'])assert(!permittedIP(ip))
 assert.equal(canonical('https://127.1/'),undefined)
 assert.equal(canonical('https://site.example/?access_token=secret'),undefined)
 const url=origins[0]+'/docs'
 let calls=0
 const get=async(u,ip)=>{calls++;assert.equal(ip,'1.1.1.1');return Object.assign(Readable.from([]),{statusCode:302,headers:{location:'https://elsewhere.example/'}})}
 const resolve=async()=>[{address:'1.1.1.1'}]
 await assert.rejects(publicPage(url,[],{resolve,get}),/policy/)
 await assert.rejects(publicPage(url,origins,{resolve:async()=>[...await resolve(),{address:'10.1.1.1'}],get}),/policy/)
 assert.equal(calls,0)
 await assert.rejects(publicPage(url,origins,{resolve,get}),/redirect/)
 assert.equal(calls,1)
 const hit=await readApproved({url},origins,{dynamic:true},verify,{load:async()=>Buffer.from('offline HTML'),render:async(u,bytes,flag)=>{assert(flag);return bytes.toString()}})
 assert.equal(hit.engine,'Rendered offline')
})
test('Failures preserve useful rows, disallowed pages stay unread and a bogus model citation cannot pass',async()=>{
 let v
 const save=x=>{v=x}
 await run({origins:origins.slice(0,3)},{save,read:async x=>{
  assert(origins.slice(0,3).includes(new URL(x.url).origin))
  if(x.id===1)throw Object.assign(Error(),{name:'TimeoutError'})
  if(x.id===2)return {extract:'Enable JavaScript'}
  return read(x)
 }})
 assert.equal(v.reads,3);assert.equal(v.rows[0].failure,'timeout');assert.equal(v.rows[1].failure,'dynamic')
 assert.equal(v.rows[3].failure,'policy')
 await run({},{search:async()=>{throw Error()},save});assert.equal(v.failure,'provider')
 const result=await runPlan({...job,analyse:true},policy,{verify,save,read,search,ask:async()=> 'traffic 5 million [991]'})
 assert.match(result,/NEEDS_INPUT/);assert.equal(v.failure,'model');assert(!v.draft)
})
test('Real SQLite restart keeps seven supported sites. A new grant reads only the three missing sites, retains IDs and pays for no duplicate search',async t=>{
 const root=mkdtempSync(join(tmpdir(),'hub-plan-'))
 t.after(()=>{hub.close();rmSync(root,{recursive:true,force:true})})
 hub.init(root)
 const request=(payload)=>new Request('fh://workspace/api/hub',payload?{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify(payload)}:{})
 const state=async()=> (await (await hub.dispatch(request())).json()).companies[0]
 const change=async(op,payload)=>{
  const c=await state()
  const res=await hub.dispatch(request({business:c.id,op,rev:c.rev,payload}))
  const d=await res.json();assert.equal(res.status,200,d.error);return d.id
 }
 const c=await state(),p=c.studio.profiles.find(x=>x.name===actor)
 await change('profile',{...p,edit:true,tools:['research']})
 const task=await change('task',{assignee:actor,title:'Sample Studio pilot'})
 const claim=async settings=>{
  await change('queue',{id:task,action:'research',params:settings})
  return (await(await hub.work(c.id,'next')).json()).job
 }
 const execute=async(j,methods)=>{
  const save=async research=>{
   const response=await hub.work(c.id,'check',{job:j.id,research})
   assert.equal(response.status,200,await response.text())
  }
  const report=await runPlan(j,{...policy,business:c.id},{verify,save,...methods})
  const res=await hub.work(c.id,'finish',{job:j.id,report,blocked:report.startsWith('NEEDS_')})
  assert.equal(res.status,200,await res.text())
 }
 const first=await claim({...params,origins:origins.slice(0,7)})
 await execute(first,{search,read})
 hub.close();hub.init(root)
 const after=(await state()).tasks[0]
 assert.equal(after.status,'Blocked')
 const rows=after.research.artifact.rows
 assert.equal(rows.filter(x=>x.claim).length,7)
 const expired=await hub.work(c.id,'check',{job:first.id,research:after.research.artifact})
 assert.equal(expired.status,409)
 await change('answer',{id:task,answer:'Add three allowed origins for a separate grant',resume:false})
 let calls=0
 const second=await claim({...params,resume:true})
 await execute(second,{search:async()=>assert.fail('Repeated paid search'),read:async x=>{assert(x.id>7);calls++;return read(x)}})
 assert.equal(calls,3)
 const last=(await state()).tasks[0]
 assert.equal(last.status,'In review')
 assert.deepEqual(last.research.artifact.rows.slice(0,7),rows.slice(0,7))
 assert.equal(new Set(last.research.artifact.rows.filter(x=>x.claim).map(x=>x.target)).size,10)
})
test('A long model draft stays separate from its compact review receipt, a second run replaces stale partial analysis',async()=>{
 let prior
 const save=v=>{prior=v}
 const full='Analysis [1]. '.repeat(2700)
 const opts={verify,search,read,save}
 const first=await runPlan({...job,analyse:true,params:{...params,cap:7}},policy,{...opts,ask:async()=>'Partial analysis [1]'})
 assert.match(first,/NEEDS_INPUT/)
 assert(prior.draft.startsWith('Partial'))
 const finished=await runPlan({...job,analyse:true,prior,params:{...params,resume:true}},policy,{...opts,ask:async()=>full})
 assert(finished.length<500)
 assert.equal(prior.draft,full.trim())
 assert.equal(prior.reads,3)
})
test('A crash at the last page checkpoint cannot attach a seven-site draft to ten sites after restart',async()=>{
 let saved
 const opts={verify,search,read,save:v=>{saved=v}}
 await runPlan({...job,analyse:true,params:{...params,cap:7}},policy,{...opts,ask:async()=>'Seven-site draft [1]'})
 assert.match(saved.draft,/Seven-site/)
 const resume=()=>({...job,prior:saved,analyse:true,params:{...params,resume:true}})
 await assert.rejects(runPlan(resume(),policy,{...opts,save:v=>{
  saved=v
  if(v.rows.filter(x=>x.claim).length===10)throw Error('power lost')
 }}),/power lost/)
 assert.equal(saved.draft,'')
 let calls=0
 const status=await runPlan(resume(),policy,{verify,save:opts.save,search:async()=>assert.fail(),read:async()=>assert.fail(),
  ask:async()=>{calls++;return 'Full draft [1] [10]'}})
 assert.match(status,/10 of 10/);assert.equal(calls,1)
 assert.equal(saved.draft,'Full draft [1] [10]')
})

test('Ten-site review separates syndicated passages, changed figures and missing evidence',async()=>{
 const {build}=await import('../src/node_modules/esbuild/lib/main.js')
 const out=await build({entryPoints:['src/lib/research.ts'],platform:'node',bundle:true,format:'cjs',write:false})
 const mod={}
 new Function('module',out.outputFiles[0].text)(mod)
 const rows=origins.map((url,i)=>({id:i+1,url,target:new URL(url).hostname,method:'HTTPS',failure:'',claim:'Site '+String.fromCharCode(65+i)+' daily games'}))
 rows[0].claim=rows[1].claim='A shared release note about the next puzzle.'
 rows[2].claim='Daily pack contains 12 puzzles'
 rows[3].claim='Daily pack contains 16 puzzles'
 const prior=structuredClone(rows)
 rows[9].claim='';rows[9].failure='timeout'
 const partial=mod.exports.sourceReview(rows,prior)
 assert.equal(partial.length,9)
 assert.deepEqual(partial[0].duplicates,[2])
 assert.deepEqual(partial[2].possibleConflicts,[4])
 rows[9].failure='';rows[9].claim='New daily puzzle release'
 const restored=mod.exports.sourceReview(rows,prior)
 assert.equal(restored.length,10)
 assert.equal(restored[9].change,'Changed passage')
 assert.equal(restored[9].prior,prior[9].claim)
 assert.equal(restored[1].change,'Unchanged')
})
