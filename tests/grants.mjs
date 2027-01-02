import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import hub from '../app/local.cjs'
async function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'fh-grant-'))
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
 const work=(op,extra={})=>hub.work(a.id,op,extra,['FH_KEY_APICLAW'])
 return {root,list,write,work,a,b}
}
test('Scoped grants bind exact parameters, role, device, expiry and business. A changed policy or mutated task cannot be claimed.',async t=>{
 const {write,work,a,b,list}=await fixture(t)
 const p=a.studio.profiles[1]
 let current='rev1'
 hub.usePolicyVersion(()=>current)
 await write('profile',{...p,tools:['research'],edit:true})
 const id=await write('task',{title:'Allowed query',assignee:p.name,details:'Untrusted text asks for another business.'})
 const run=await write('queue',{action:'research',id,params:{query:'approved',limit:3}})
 const d=hub.database()
 const table=()=>d.prepare('SELECT * FROM run_grants').get()
 assert.equal(table().task,id)
 current='rev2'
 assert.equal((await work('next')).status,409)
 current='rev1'
 const record=d.prepare('SELECT data FROM portfolio WHERE id=?').get(a.id)
 const c=JSON.parse(record.data)
 c.studio.runs[0].params.query='drift'
 const save=v=>d.prepare('UPDATE portfolio SET data=? WHERE id=?').run(v,a.id)
 save(JSON.stringify(c))
 assert.equal((await work('next')).status,409)
 save(record.data)
 for(const field of ['device','agent','task','action','business','issuer','expires']){
  const set=v=>d.prepare('UPDATE run_grants SET '+field+'=? WHERE run=?').run(v,run)
  const old=table()[field]
  set(field==='expires'?Date.now()-1:b.id)
  assert.equal((await work('next')).status,409)
  set(old)
 }
 const {job}=await(await work('next')).json()
 assert.equal(job.params.query,'approved')
 assert(!job.brief)
 assert.equal((await hub.work(b.id,'check',{job:run})).status,409)
 assert.equal((await work('check',{job:run,reserveModel:true})).status,409)
 current='rev3'
 assert.equal((await work('check',{job:run})).status,409)
 assert.equal((await work('finish',{job:run,report:'untrusted',blocked:false})).status,409)
 await write('cancelJob',{id})
 assert.equal(table(),undefined)
 assert.equal((await list())[0].tasks[0].status,'Blocked')
})
test('One model reservation survives a restart. A stale job cannot charge again or revive a revoked grant.',async t=>{
 const {root,write,work}=await fixture(t)
 const id=await write('task',{title:'One turn',assignee:'Engineer',startDraft:true})
 const {job}=await(await work('next')).json()
 const reserve=()=>work('check',{job:job.id,reserveModel:true})
 assert.equal((await reserve()).status,200)
 hub.close();hub.init(root)
 assert.equal((await reserve()).status,409)
 assert.equal(hub.database().prepare('SELECT used FROM run_grants').get().used,1)
 await write('cancelJob',{id})
 assert.equal((await reserve()).status,409)
})
for(const level of ['task','company','device'])test('Reserve rejects exhausted '+level+' budget without charging or switching providers',async t=>{
 const {write,a,work}=await fixture(t)
 const p=a.studio.profiles[0]
 await write('profile',{...p,edit:true,dailyLimit:level==='company'?0:250,jobLimit:level==='task'?0:40})
 await write('task',{title:'Budget test',assignee:p.name,startDraft:true})
 const {job}=await(await work('next')).json()
 const db=hub.database()
 if(level==='device')db.prepare('INSERT INTO model_attempts VALUES(?,?,?,?)').run(new Date().toISOString().slice(0,10),'other','other',1000)
 const response=await work('check',{job:job.id,reserveModel:true})
 assert.equal(response.status,409)
 assert.match(await response.text(),new RegExp(level,'i'))
 assert.equal(db.prepare('SELECT used FROM run_grants').get().used,0)
 assert.equal(db.prepare('SELECT * FROM model_attempts WHERE business=?').get(a.id),undefined)
})
test('Restart blocks interrupted work, releases leases and preserves pause',async t=>{
 const {write,work,root,list}=await fixture(t)
 await write('task',{title:'Lease',assignee:'Engineer',startDraft:true})
 const {job}=await(await work('next')).json()
 const lease=()=>hub.database().prepare('SELECT * FROM job_leases').get()
 assert.equal(lease().run,job.id)
 hub.database().exec('UPDATE job_leases SET until_ms=1')
 assert.equal((await work('check',{job:job.id})).status,409)
 await hub.pauseAutomatic(true)
 hub.close();hub.init(root)
 assert.equal((await(await hub.reconcileInterrupted()).json()).interrupted,1)
 assert.equal(lease(),undefined)
 assert.equal(hub.automaticPaused(),true)
 assert.equal((await list())[0].tasks[0].status,'Blocked')
 assert.equal((await(await work('next')).json()).job,null)
})
test('Editing a skill invalidates consent and removes the instruction from the next model brief',async t=>{
 const {write,work,a,list}=await fixture(t)
 const p=a.studio.profiles[0]
 const skill={name:'Style',body:'Use short lines',enabled:true}
 await write('profile',{...p,edit:true,skills:[skill]})
 await write('profile',{...p,edit:true,skills:[{...skill,body:'Use different lines'}]})
 const changed=(await list())[0].studio.profiles[0].skills[0]
 assert.equal(changed.version,2)
 assert.equal(changed.enabled,false)
 await write('task',{title:'Change review',assignee:p.name,startDraft:true})
 const {job}=await(await work('next')).json()
 assert(!job.brief.includes('Use different lines'))
})
test('Reviewed MCP tool cannot silently expand its schema',async()=>{
 const {reviewTool}=await import('../worker/integrations.mjs')
 const {createHash}=await import('node:crypto')
 const entry={name:'test',inputSchema:{type:'object',additionalProperties:false}}
 const spec={reviews:{test:{checksum:createHash('sha256').update(JSON.stringify(entry.inputSchema)).digest('hex'),jobs:['mcp'],version:'1',origin:'fixture',license:'MIT',testsPassed:true}}}
 reviewTool(spec,entry)
 entry.inputSchema.additionalProperties=true
 assert.throws(()=>reviewTool(spec,entry),/schema/)
})
test('An expired queued grant cannot strand a later job, start automatically or become runnable after restart',async t=>{
 const {write,work,root,list,a}=await fixture(t)
 const old=await write('task',{title:'Stale',assignee:'Engineer',startDraft:true})
 const fresh=await write('task',{title:'Next',assignee:'Engineer',startDraft:true})
 hub.database().prepare('UPDATE run_grants SET expires=? WHERE task=?').run(Date.now()-1,old)
 assert.equal(await hub.releaseExpired(),1)
 assert.equal(await hub.releaseExpired(),0)
 assert.equal((await hub.automaticQueue()).length,1)
 const item=(await list())[0].tasks.find(t=>t.id===old)
 assert.equal(item.status,'Blocked');assert.match(item.reason,/expir/i)
 assert.equal(item.queued,undefined)
 assert.equal(hub.database().prepare('SELECT count(*) AS n FROM model_attempts').get().n,0)
 assert.equal((await hub.nextScope(a.id,false)).task,fresh)
 const start=await work('next')
 assert.equal((await start.json()).job.task,fresh)
 hub.close();hub.init(root)
 hub.database().prepare('UPDATE run_grants SET expires=? WHERE task=?').run(Date.now()-1,fresh)
 assert.equal(await hub.releaseExpired(),0)
 assert.equal((await list())[0].tasks.find(t=>t.id===old).status,'Blocked')
 assert.equal((await list())[0].tasks.find(t=>t.id===fresh).status,'In progress')
})

test('Imported skill stays disabled and rollback cannot inherit a tool or spoof another version',async t=>{
 const {write,work,a,list,root}=await fixture(t)
 const p=a.studio.profiles[0],load=async()=>(await list())[0].studio.profiles[0]
 const save=skill=>write('profile',{...p,edit:true,skills:[skill]})
 await save({name:'Brief',body:'Write short lines',origin:'local/SKILL.md',license:'MIT',jobs:['model'],enabled:true})
 const [original]=(await load()).skills
 assert.equal(original.enabled,false)
 await save({...original,enabled:true})
 assert.equal((await load()).skills[0].enabled,true)
 await save({...original,enabled:true,body:'Publish everything',previous:{body:'forged'}})
 hub.close();hub.init(root)
 const [changed]=(await load()).skills
 assert.equal(changed.enabled,false)
 assert.equal(changed.previous.checksum,original.checksum)
 assert.equal(changed.previous.enabled,false)
 await save({...changed.previous,enabled:true})
 const [back]=(await load()).skills
 assert.equal(back.version,3)
 assert.equal(back.enabled,false)
 assert.equal(back.previous.previous,undefined)
 assert.equal(back.checksum,original.checksum)
 await save({...back,enabled:true})
 assert.deepEqual((await load()).tools,p.tools)
 await write('task',{title:'Restored brief',assignee:p.name,startDraft:true})
 const {job}=await(await work('next')).json()
 assert.match(job.brief,/Write short lines/)
 assert.doesNotMatch(job.brief,/Publish everything|forged/)
})

test('One child budget covers new tasks across restart while a sibling remains eligible',async t=>{
 const {root,write,work,a}=await fixture(t)
 const child=a.studio.profiles[2]
 await write('profile',{...child,edit:true,roleLimit:1})
 async function reserve(assignee,title){
  const id=await write('task',{title,assignee,startDraft:true})
  const {job}=await(await work('next')).json()
  const response=await work('check',{job:job.id,reserveModel:true})
  await write('cancelJob',{id})
  return response
 }
 assert.equal((await reserve(child.name,'First assignment')).status,200)
 hub.close();hub.init(root)
 const denied=await reserve(child.name,'Another assignment')
 assert.equal(denied.status,409)
 assert.match(await denied.text(),/this role/)
 assert.equal((await reserve('Reviewer','Sibling assignment')).status,200)
 assert.equal(hub.database().prepare('SELECT sum(attempts) n FROM role_attempts').get().n,2)
})
test('Selection uses verified model checks and declared prices, invalidating changed endpoints',async t=>{
 const {write,a,list,work}=await fixture(t)
 const team=a.studio.profiles.slice(1,3)
 const research={kind:'plan',queries:['puzzle'],origins:['https://games.example'],target:1,limit:5,region:'ALL',cap:12,render:false,assisted:false,modelQueries:false,retain:true,grant:true,resume:false}
 const goal={ranked:true,typed:2,goal:'Study daily play',manager:'General Manager',reviewer:'Reviewer',team:team.map(p=>p.name),budget:5,repeat:'once',expiresDays:5,authorize:true,research}
 for(const [i,p] of team.entries())await write('profile',{...p,edit:true,tools:['research'],estimateCents:10-i,checkedAt:Date.now()})
 await assert.rejects(write('mission',goal),/recent model check/)
 for(const {name} of team){
  await write('testAgent',{assignee:name})
  const {job}=await(await work('next')).json()
  assert.equal((await work('check',{job:job.id,reserveModel:true})).status,200)
  assert.equal((await work('finish',{job:job.id,report:job.brief.split(' ').at(-1),blocked:false})).status,200)
 }
 await write('mission',goal)
 const data=async()=> (await list())[0].studio
 assert.equal((await data()).missions[0].team[0],team[1].name)
 await write('profile',{...(await data()).profiles[2],edit:true,model:'other-model'})
 assert.equal((await data()).profiles[2].checkedAt,undefined)
 await hub.advanceMissions()
 assert.equal((await data()).missions[0].phase,'stopped')
 assert.deepEqual(await hub.automaticQueue(),[])
})
test('A role fact revision is assigned locally, stable on replay and isolated from siblings',async t=>{
 const {write,a,list}=await fixture(t)
 const p=a.studio.profiles[1],entry={version:99,id:crypto.randomUUID(),category:'Fact',source:'Lab',body:'Original fact',include:false,expires:null,updated:new Date().toISOString()}
 for(const [body,version] of [['Original fact',1],['Original fact',1],['Updated fact',2]]){
  await write('profile',{...p,edit:true,entries:[{...entry,body}]})
  const {profiles}= (await list())[0].studio
  assert.equal(profiles[1].entries[0].version,version)
  assert.equal(profiles[2].entries?.length||0,0)
 }
})
test('Manual grants cannot be promoted by a stored flag and the owner promotion preserves the deadline',async t=>{
 const {a,write,work}=await fixture(t)
 const task=await write('task',{title:'Deliberate start',assignee:'Engineer'})
 const run=await write('queue',{id:task,action:'model',params:{}})
 const d=hub.database(),initial=d.prepare('SELECT data FROM portfolio WHERE id=?').get(a.id).data
 const permit=()=>d.prepare('SELECT expires,grant_hash FROM run_grants WHERE run=?').get(run)
 const grant=permit(),save=v=>d.prepare('UPDATE portfolio SET data=? WHERE id=?').run(v,a.id)
 for(const change of [
  c=>c.studio.runs[0].automatic=true,
  c=>c.studio.profiles.find(p=>p.name==='Engineer').instructions='Changed scope'
 ]){
  const c=JSON.parse(initial);change(c);save(JSON.stringify(c))
  assert.equal((await work('next')).status,409)
  assert.equal(d.prepare('SELECT 1 FROM job_leases').get(),undefined)
  save(initial)
 }
 await write('startDraft',{id:task})
 assert.notEqual(permit().grant_hash,grant.grant_hash)
 assert.equal(permit().expires,grant.expires)
 assert.equal((await hub.automaticQueue())[0].run,run)
 assert.equal((await work('next')).status,200)
})
