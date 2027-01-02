import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const hub=require('../app/local.cjs')
const tmp=t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hub-recovery-'))
 t.after(()=>{hub.close();fs.rmSync(root,{recursive:true,force:true})})
 hub.init(root)
 return root
}
const list=async()=> (await (await hub.dispatch(new Request('fh://workspace/api/hub'))).json()).companies
const headers={'x-founder-hub':'1'}
async function change(c,op,payload){
 const res=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers,body:JSON.stringify({op,business:c.id,rev:c.rev,payload})}))
 assert.equal(res.status,200)
 const update=await res.json()
 Object.assign(c,update.company)
 return update.id
}
const pass='fictional test passphrase only'
test('Portable recovery on a fresh profile verifies binary content and retains records without operational grants',async t=>{
 const root=tmp(t), file=path.join(root,'sample.fhsafe')
 const [c]=await list()
 const profile=c.studio.profiles[1]
 await change(c,'profile',{...profile,edit:true,tools:['research'],memory:'unique memory fixture',skills:[{name:'Example',body:'Sample procedure',enabled:true}]})
 const fd=new FormData(),body=Buffer.from([0,1,255,23,18,74])
 fd.set('business',c.id);fd.set('rev',String(c.rev))
 fd.set('assignment',JSON.stringify({title:'Synthetic task',assignee:profile.name,startDraft:true,attachments:[]}))
 fd.append('file',new File([body],'sample.bin'))
 const res=await hub.dispatch(new Request('fh://workspace/api/attachment',{method:'POST',headers,body:fd}))
 assert.equal(res.status,200)
 const before=await list()
 assert.equal(before[0].studio.runs.length,1)
 const saved=await hub.encryptedBackup(file,pass)
 assert.deepEqual(saved,{businesses:9,tasks:1,ideas:8,notes:8,roles:36,files:1,bytes:6})
 assert(!fs.readFileSync(file).includes('unique memory fixture'))
 assert.deepEqual(await list(),before)
 await assert.rejects(hub.encryptedBackup(file,pass),/EEXIST/)
 hub.close();hub.init(path.join(root,'fresh'))
 const source=await list()
 const copy=await hub.openBackup(file,pass)
 assert.deepEqual(copy.summary,saved)
 assert.deepEqual(await list(),source)
 assert.deepEqual(await copy.restore(),saved)
 const after=await list()
 assert.equal(after.length,18)
 assert.deepEqual(after.slice(0,9),source)
 for(const x of after.slice(9)){
  assert.equal(x.stage,'Paused');assert(x.studio.paused)
  assert.deepEqual(x.studio.runs,[]);assert.deepEqual(x.members,[])
  assert(x.studio.profiles.every(a=>!a.endpoint&&!a.secret&&!a.tools.length&&!(a.skills||[]).some(k=>k.enabled)))
 }
 const restored=after[9]
 assert.equal(restored.tasks[0].status,'Blocked')
 assert.equal(restored.studio.profiles[1].memory,'unique memory fixture')
 assert.equal(restored.tasks[0].queued,undefined)
 const bytes=await hub.dispatch(new Request('fh://workspace/api/attachment?business='+restored.id+'&id='+restored.files[0].id))
 assert.deepEqual(Buffer.from(await bytes.arrayBuffer()),body)
 assert.deepEqual(await hub.automaticQueue(),[])
 await assert.rejects(copy.restore(),/Already restored/)
 assert.deepEqual(await list(),after)
})
test('Portable copies reject a wrong passphrase, modified or incomplete bytes and roll back a failed restore',async t=>{
 const root=tmp(t), file=path.join(root,'sample.fhsafe')
 await hub.encryptedBackup(file,pass)
 const old=await list()
 await assert.rejects(hub.openBackup(file,pass+'x'))
 const copy=await hub.openBackup(file,pass)
 hub.database().exec("CREATE TRIGGER abort_restore BEFORE INSERT ON portfolio WHEN (SELECT count(*) FROM portfolio)>11 BEGIN SELECT RAISE(ABORT,'fixture'); END")
 await assert.rejects(copy.restore(),/fixture/)
 const raw=fs.readFileSync(file)
 raw[39]^=1
 fs.writeFileSync(file,raw)
 await assert.rejects(hub.openBackup(file,pass))
 fs.truncateSync(file,10)
 await assert.rejects(hub.openBackup(file,pass))
 assert.deepEqual(await list(),old)
})
test('Sample Studio, Example Shop and Demo Press each survive a deliverable, blocker and separate paused restore',async t=>{
 const root=tmp(t)
 const cases=[
 ['Sample Studio','Retry a synthetic round','Import ID 7 twice. One saved result remains.'],
 ['Example Shop','Compare two basket totals','A 1000-cent basket minus 150 costs 850. Ten percent off costs 900. First offer wins by 50 cents.'],
 ['Demo Press','Synthetic addition worksheet','2 + 5 = __ ; 4 + 4 = __ . Key 7 and 8. A4 and Letter require print checks.']]
 for(const [name,title,report] of cases){
  const c=(await list()).find(x=>x.name===name)
  assert(c.goal&&c.measure)
  for(const failed of [false,true]){
   await change(c,'task',{title:title+(failed?' failure drill':''),assignee:'Engineer',startDraft:true})
   const {job}=await(await hub.work(c.id,'next',{},['FH_KEY_APICLAW'])).json()
   assert.equal(job.business,c.id)
   assert((await hub.work(c.id,'finish',{job:job.id,report:failed?'NEEDS_INPUT Confirm synthetic fixture':report,blocked:failed})).ok)
   Object.assign(c,(await list()).find(x=>x.id===c.id))
   assert.equal(c.tasks[0].status,failed?'Blocked':'In review')
  }
 }
 const file=path.join(root,'drill.fhsafe')
 const result=await hub.encryptedBackup(file,pass)
 assert.equal(result.tasks,6)
 assert.deepEqual(await hub.restoreDrill(file,pass),result)
 assert.equal((await list()).length,9)
 await (await hub.openBackup(file,pass)).restore()
 const restored=(await list()).slice(9)
 for(const [,,report] of cases){
  const c=restored.find(b=>b.tasks.some(t=>t.evidence===report))
  assert(c&&c.stage==='Paused'&&c.studio.paused)
  assert(c.tasks.some(t=>t.status==='Blocked'))
  assert.equal(c.studio.runs.length,0)
 }
})

test('Portable recovery carries consumed task, role, business and device allowances without granting access or charging twice',async t=>{
 const root=tmp(t),file=path.join(root,'allowance.fhsafe')
 let [c]=await list()
 const profile=c.studio.profiles[2]
 await change(c,'profile',{...profile,edit:true,roleLimit:1,jobLimit:1,dailyLimit:4})
 await change(c,'task',{title:'Only budgeted call',assignee:profile.name,startDraft:true})
 const {job}=await(await hub.work(c.id,'next',{},['FH_KEY_APICLAW'])).json()
 assert.equal((await hub.work(c.id,'check',{job:job.id,reserveModel:true})).status,200)
 assert.equal((await hub.work(c.id,'finish',{job:job.id,report:'Example',blocked:false})).status,200)
 await hub.encryptedBackup(file,pass)
 await hub.restoreDrill(file,pass)
 const used=()=>hub.database().prepare('SELECT SUM(attempts) n FROM model_attempts').get().n
 await(await hub.openBackup(file,pass)).restore()
 assert.equal(used(),1)
 hub.close();hub.init(path.join(root,'new-device'))
 await(await hub.openBackup(file,pass)).restore()
 assert.equal(used(),1)
 c=(await list())[9]
 assert(c.studio.paused)
 assert.equal(c.studio.dailyLimit,4)
 assert.equal(c.studio.carry.tasks.find(x=>x.id===job.task).used,1)
 assert.equal(c.studio.carry.roles.find(x=>x.name===profile.name).used,1)
 assert.equal(c.studio.profiles[2].roleLimit,1)
 assert.equal(c.studio.profiles[2].secret,'')
 await change(c,'editBusiness',{...c,stage:'Pilot'})
 await change(c,'pauseJobs',{paused:false})
 await change(c,'profile',{...profile,edit:true})
 await change(c,'task',{title:'Attempt after restore',assignee:profile.name,startDraft:true})
 const {job:next}=await(await hub.work(c.id,'next',{},['FH_KEY_APICLAW'])).json()
 const denied=await hub.work(c.id,'check',{job:next.id,reserveModel:true})
 assert.equal(denied.status,409)
 assert.match(await denied.text(),/this role/)
 assert.equal(used(),1)
})

test('A 3.1.0 queue upgrades under stop and rolls back as inert data with quota retained',async t=>{
 const {openProfile,checkSnapshot}=require('../app/upgrade.cjs')
 const base=tmp(t),[c]=await list()
 const stamp=path.join(base,'local-version')
 await change(c,'task',{title:'Pending before upgrade',assignee:'Engineer',startDraft:true})
 const run=(await hub.automaticQueue())[0].run
 hub.database().prepare('INSERT INTO job_leases VALUES(?,?,?)').run(run,'fixture',Date.now()+5000)
 hub.database().exec("INSERT INTO model_attempts VALUES('2027-01-01','company','task',4)")
 hub.close()
 fs.writeFileSync(stamp,'3.1.0')
 const gate={stopped:false,block(){this.stopped=true}}
 const result=await openProfile(base,'3.1.1',hub,gate)
 assert(gate.stopped&&hub.automaticPaused())
 assert.equal(result.from,'3.1.0')
 assert.equal(hub.database().prepare('select run from run_grants').get(),undefined)
 assert.equal((await list())[0].tasks[0].status,'Blocked')
 hub.close()
 await assert.rejects(openProfile(base,'3.1.0',hub,gate),/separate rollback/)
 const root=path.join(base,'rollback'),dir=path.join(root,fs.readdirSync(root)[0])
 const file=path.join(dir,'portfolio.sqlite')
 checkSnapshot(file,result.sha256)
 await openProfile(dir,'3.1.0',hub,gate)
 const rows=await list()
 assert(rows.every(b=>b.studio.paused&&!b.studio.runs.length&&!b.studio.missions?.length))
 assert.equal(rows[0].tasks[0].status,'Blocked')
 assert.equal(rows[0].tasks[0].queued,undefined)
 assert.equal(hub.database().prepare('select attempts from model_attempts').get().attempts,4)
 assert.equal(hub.database().prepare('select count(*) n from job_leases').get().n,0)
 await hub.pauseAutomatic(false)
 assert.deepEqual(await hub.automaticQueue(),[])
 hub.close()
 assert.throws(()=>checkSnapshot(file,result.sha256),/Rollback check/)
})
test('Four distinct recent results back a local rollout review. Reopening evidence holds renewal and restore needs new checks',async t=>{
 const base=tmp(t),[c]=await list()
 const tasks=[]
 for(const title of ['Fixture','Deliverable','Failure','Restore']){
  const id=await change(c,'task',{title,assignee:'Founder'})
  await change(c,'move',{id,status:'In review',evidence:'Checked local output for '+title})
  await change(c,'move',{id,status:'Done'})
  tasks.push(id)
 }
 const fallback='Stop this company and finish the assignment locally'
 const refused=async ids=>{
  const res=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers,body:JSON.stringify({op:'pilotReview',business:c.id,rev:c.rev,payload:{tasks:ids,fallback}})}))
  assert.equal(res.status,400)
 }
 await refused([tasks[0],tasks[0],tasks[2],tasks[3]])
 await change(c,'pilotReview',{tasks,fallback})
 hub.close();hub.init(base)
 assert.equal((await list())[0].studio.pilot.fallback,fallback)
 assert.deepEqual(await hub.automaticQueue(),[])
 const file=path.join(base,'pilot.fhsafe')
 await hub.encryptedBackup(file,pass)
 await change(c,'move',{id:tasks[1],status:'To do'})
 await refused(tasks)
 hub.close();hub.init(path.join(base,'pilot-recovery'))
 const copy=await hub.openBackup(file,pass)
 await copy.restore()
 assert((await list()).every(x=>!x.studio.pilot))
})

// Run only with an independently reviewed and locally built 3.1.0, 3.1.1 or 3.1.2 app directory.
// All database writes use a throwaway profile, never the previous installation.
if(process.env.FOUNDER_PREVIOUS_APP)test('Prior release and current reader preserve files across upgrade and paused rollback',async t=>{
 const app=process.env.FOUNDER_PREVIOUS_APP
 assert(path.isAbsolute(app))
 const previous=require(path.join(app,'package.json')).version
 assert(['3.1.0','3.1.1','3.1.2'].includes(previous))
 const old=require(path.join(app,'local.cjs'))
 const legacy=require(path.join(app,'upgrade.cjs'))
 const current=require('../app/upgrade.cjs')
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'fh-previous-release-'))
 t.after(()=>{old.close();hub.close();fs.rmSync(base,{recursive:true,force:true})})
 const gate={stopped:false,block(){this.stopped=true}}
 const read=async engine=>(await (await engine.dispatch(new Request('fh://workspace/api/hub'))).json()).companies
 await legacy.openProfile(base,previous,old,gate)
 const original=await read(old),c=original[0],bytes=Buffer.from('synthetic rollback sample')
 const data=new FormData()
 data.set('business',c.id);data.set('rev',String(c.rev))
 data.set('assignment',JSON.stringify({title:'Upgrade fixture',assignee:'Engineer',startDraft:true,attachments:[]}))
 data.append('file',new File([bytes],'fixture.txt'))
 const added=await old.dispatch(new Request('fh://workspace/api/attachment',{method:'POST',headers,body:data}))
 assert.equal(added.status,200)
 const fileId=(await read(old))[0].files[0].id
 assert.equal((await old.automaticQueue()).length,1)
 old.database().exec("INSERT INTO model_attempts VALUES('2027-01-01','company','task',3)")
 old.close()
 const inspect=async engine=>{
  const state=await read(engine)
  assert.equal(state.length,original.length)
  assert.equal(state[0].tasks[0].status,'Blocked')
  assert.equal(state[0].tasks[0].queued,undefined)
  assert.equal(engine.database().prepare('SELECT attempts FROM model_attempts').get().attempts,3)
  assert.equal(engine.database().prepare('SELECT COUNT(*) AS n FROM run_grants').get().n,0)
  assert(engine.automaticPaused())
  assert.deepEqual(await engine.automaticQueue(),[])
  const file=await engine.dispatch(new Request('fh://workspace/api/attachment?business='+c.id+'&id='+fileId))
  assert.equal(file.status,200)
  assert.deepEqual(Buffer.from(await file.arrayBuffer()),bytes)
 }
 const receipt=await current.openProfile(base,require('../app/package.json').version,hub,gate)
 assert.equal(receipt.from,previous);assert.equal(receipt.files,1);assert(gate.stopped)
 await inspect(hub)
 hub.close()
 await assert.rejects(legacy.openProfile(base,previous,old,gate),/separate rollback/)
 const root=path.join(base,'rollback'),dir=path.join(root,fs.readdirSync(root)[0])
 current.checkSnapshot(path.join(dir,'portfolio.sqlite'),receipt.sha256)
 await legacy.openProfile(dir,previous,old,{stopped:false,block(){this.stopped=true}})
 await inspect(old)
 old.close()
})
