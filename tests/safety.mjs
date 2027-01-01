import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {randomUUID} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {once} from 'node:events'
const require=createRequire(import.meta.url)
const {resources,credentials,terminate,cleanupGuest,stopSwitch}=require('../app/safety.cjs')
const {launchWorker,safeEnv}=require('../app/core.cjs')
const hub=require('../app/local.cjs')
function folders(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'Hub check '))
 const base=path.join(root,'private'),dir=path.join(base,'profiles','fixture')
 fs.mkdirSync(dir,{recursive:true})
 t.after(()=>fs.rmSync(root,{force:true,recursive:true}))
 return {dir,base,root}
}
test('Each operation selects its own credential names and never the controller or unrelated secrets',()=>{
 const c={business:'a',agents:[{name:'Growth',secret:'FH_KEY_APICLAW',tools:['research','draft']}],notifications:['Telegram']}
 const j={business:'a',agent:'Growth',action:'research',params:{},secret:'FH_KEY_APICLAW'}
 const keys={FH_KEY_SEARCH:'search',FH_KEY_APICLAW:'private',FH_KEY_GMAIL:'mail',FH_KEY_TELEGRAM:'tg',FH_TELEGRAM_CHAT:'chat',FH_KEY_PULL:'publish'}
 assert.deepEqual(credentials(c,keys,j),{FH_KEY_SEARCH:'search'})
 assert.deepEqual(credentials(c,keys,{...j,action:'draft'}),{FH_KEY_GMAIL:'mail'})
 assert.deepEqual(credentials(c,keys,null,{channel:'Telegram'}),{FH_KEY_TELEGRAM:'tg',FH_TELEGRAM_CHAT:'chat'})
 assert.deepEqual(credentials(c,keys,{...j,action:'model'}),{})
 assert.throws(()=>credentials(c,keys,{...j,action:'pull'}))
 assert.throws(()=>credentials(c,keys,{...j,business:'b'}))
})
test('Restricted model child is denied the owner vault, sibling data, policy edits and subprocesses',async t=>{
 const {base,dir,root}=folders(t),pkg=path.join(root,'installed')
 fs.mkdirSync(pkg)
 const c={business:'a',agents:[]}
 fs.writeFileSync(path.join(dir,'worker.json'),JSON.stringify(c))
 fs.writeFileSync(path.join(base,'portfolio.sqlite'),'owner')
 fs.writeFileSync(path.join(base,'apiclaw.bin'),'shared')
 fs.writeFileSync(path.join(dir,'keys.bin'),'sensitive')
 fs.writeFileSync(path.join(base,'profiles','other.bin'),'sibling')
 const entry=path.join(pkg,'desktop-child.mjs')
 fs.writeFileSync(entry,`
  import fs from 'node:fs'
  import {spawn} from 'node:child_process'
  const deny=fn=>{try{fn()}catch(e){return e.code==='ERR_ACCESS_DENIED'}return false}
  const blocks=['../../portfolio.sqlite','../../apiclaw.bin','../other.bin','keys.bin'].map(p=>deny(()=>fs.readFileSync(p)))
  blocks.push(deny(()=>fs.writeFileSync('worker.json','bad')),deny(()=>spawn(process.execPath,['--version'])))
  process.send({blocks,ok:JSON.parse(fs.readFileSync('worker.json')).business});process.disconnect()
 `)
 const scope=resources(dir,c,{action:'model'},base)
 const child=launchWorker(process.execPath,entry,'--once',dir,safeEnv(),scope)
 const message=new Promise(resolve=>{
  let response
  child.on('message',m=>{response=m})
  child.on('close',code=>resolve(code===0?response:null))
 })
 assert.deepEqual(await message,{blocks:Array(6).fill(true),ok:'a'})
 assert.throws(()=>resources(dir,{...c,workspace:base},{action:'read'},base))
})
test('Emergency control kills the launched worker, persists across reopen and targets only its guest label',async t=>{
 const {base,dir,root}=folders(t)
 const latch=stopSwitch(base)
 latch.block();assert(stopSwitch(base).stopped);latch.resume();assert(!stopSwitch(base).stopped)
 const entry=path.join(root,'desktop-child.mjs')
 fs.writeFileSync(entry,"process.send('up');setInterval(()=>{},1000)")
 const child=launchWorker(process.execPath,entry,'--once',dir,safeEnv())
 const exit=once(child,'close')
 await once(child,'message')
 await terminate(child)
 const [code]=await exit
 assert.notEqual(code,0)
 const token=randomUUID(),calls=[]
 await cleanupGuest(token,async(file,args)=>{
  calls.push(args)
  if(args[0]==='ps')assert(args.includes('label=founder.session='+token))
  return calls.length===1?'a'.repeat(64):''
 })
 assert.deepEqual(calls[1],['rm','-f','a'.repeat(64)])
 await assert.rejects(cleanupGuest(token,async()=>null))
})
test('Changing jobs cannot inherit a previous scope. Emergency reconciliation holds unclaimed work and blocks claimed work once',async t=>{
 t.after(()=>hub.close());const {base}=folders(t);hub.init(base)
 const get=async()=> (await(await hub.dispatch(new Request('fh://workspace/api/hub'))).json()).companies[0]
 const c=await get()
 for(let i=0;i<2;i++){
  const r=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify({op:'task',business:c.id,rev:c.rev,payload:{assignee:'Engineer',startDraft:true,title:'test '+i}})}))
  Object.assign(c,(await r.json()).company)
 }
 const run=await hub.nextScope(c.id,false)
 const claim=id=>hub.work(c.id,'next',{},['FH_KEY_APICLAW'],'',false,undefined,id)
 assert.equal((await claim('some-other-run')).status,409)
 await hub.holdBusiness(c.id,true)
 assert.equal(await hub.nextScope(c.id,false),undefined)
 await hub.holdBusiness(c.id,false)
 assert.equal((await(await claim(run.id)).json()).job.id,run.id)
 await hub.pauseAutomatic(true)
 assert.equal((await(await hub.reconcileInterrupted()).json()).interrupted,1)
 assert.equal((await(await hub.reconcileInterrupted()).json()).interrupted,0)
 hub.close();hub.init(base)
 const after=await get()
 assert.equal(after.tasks.find(t=>t.id===run.task).status,'Blocked')
 assert.equal(after.studio.runs.length,1)
 assert.deepEqual(await hub.automaticQueue(),[])
 const late=await hub.work(c.id,'finish',{job:run.id,report:'unexpected'})
 assert.equal((await late.json()).alreadyReceived,true)
 assert.deepEqual(await get(),after)
})
test('Scratch cleanup removes only expired, owned temporary folders and leaves review artifacts and replacements intact',t=>{
 const {dir,base}=folders(t)
 const {sweepScratch}=require('../app/safety.cjs')
 const make=()=>resources(dir,{business:'a',agents:[]},{action:'model'},base)
 const stale=make(),other=make(),fresh=make()
 const keep=path.join(stale.state,'reviews'),unknown=path.join(stale.state,'temp-abcdef')
 fs.mkdirSync(keep);fs.mkdirSync(unknown)
 fs.writeFileSync(path.join(keep,'evidence'),'keep')
 fs.writeFileSync(path.join(stale.temp,'scratch'),'temporary')
 const moved=other.temp+'-moved'
 fs.renameSync(other.temp,moved)
 fs.mkdirSync(other.temp)
 fs.writeFileSync(path.join(other.temp,'owner'),'keep')
 assert.equal(sweepScratch(dir,'a'),0)
 assert.throws(()=>other.dispose())
 const later=Date.now()+86460000
 for(const file of [fresh.temp,path.join(dir,'.scratch-'+path.basename(fresh.temp))])fs.utimesSync(file,new Date(later),new Date(later))
 assert.equal(sweepScratch(dir,'a',later),1)
 assert(!fs.existsSync(stale.temp))
 assert.equal(fs.readFileSync(path.join(keep,'evidence'),'utf8'),'keep')
 assert.equal(fs.readFileSync(path.join(other.temp,'owner'),'utf8'),'keep')
 assert(fs.existsSync(unknown)&&fs.existsSync(fresh.temp))
 fresh.dispose()
 assert(!fs.existsSync(fresh.temp))
 assert.equal(sweepScratch(dir,'a',later),0)
})
test('Permission-limited worker saves a real draft receipt, retries the receipt only and cleans it after acknowledgement',async t=>{
 const {base,dir}=folders(t)
 const c={business:'a',agents:[{name:'Engineer',format:'Chat Completions',endpoint:'https://apiclaw.biz/chat/completions',secret:'FH_KEY_APICLAW',model:'fixture',tools:[]}]}
 fs.writeFileSync(path.join(dir,'worker.json'),JSON.stringify(c))
 const job={...c.agents[0],agent:'Engineer',action:'model',business:'a',params:{},id:randomUUID(),brief:'test'}
 let turns=0,finished=0
 for(const retry of [false,true]){
  const scope=resources(dir,c,retry?undefined:job,base)
  const child=launchWorker(process.execPath,path.resolve('worker/desktop-child.mjs'),'--once',dir,safeEnv(),scope)
  const timer=setTimeout(()=>child.kill(),10000)
  child.on('message',m=>{
   let data={ok:true}
   if(m.op==='next')data={job:retry?null:job}
   if(m.op==='claw'){turns++;data={text:'Scoped reply'}}
   if(m.op==='finish'){
    finished++
    assert.equal(m.extra.job,job.id)
    assert.equal(m.extra.report,'Scoped reply')
    assert.equal(m.extra.blocked,false)
   }
   child.send({id:m.id,data,error:!retry&&m.op==='finish'})
  })
  const [code]=await once(child,'close')
  clearTimeout(timer)
  assert.equal(code,retry?0:1)
  assert.equal(turns,1)
  assert.equal(finished,retry?2:1)
  assert.equal(fs.existsSync(path.join(scope.state,'receipt-'+job.id+'.json')),!retry)
  assert.deepEqual(fs.readdirSync(scope.temp),[])
  scope.dispose()
 }
})
test('Scoped worker can persist pre-action and confirmed receipts plus a reviewed text export without extra permissions',async t=>{
 const {base,dir,root}=folders(t),pkg=path.join(root,'installed')
 fs.mkdirSync(pkg)
 const c={business:'a',agents:[]}
 fs.writeFileSync(path.join(dir,'worker.json'),JSON.stringify(c))
 const entry=path.join(pkg,'desktop-child.mjs')
 for(const item of ['native.mjs','effects.mjs'])fs.copyFileSync(path.resolve('worker',item),path.join(pkg,item))
 fs.writeFileSync(entry,`
  import {once} from './effects.mjs'
  import {saveArtifact} from './native.mjs'
  import {resolve} from 'node:path'
  const check=async()=>{}
  const result=await once('a',{test:1},check,async()=>({id:'mock',visibility:'local'}))
  const out=await saveArtifact(resolve('.founder-a'),'sample.txt',Buffer.from('check'),check)
  process.send({id:result.id,ok:out.includes('Exported')})
  process.disconnect()
 `)
 const scope=resources(dir,c,{action:'model'},base)
 const child=launchWorker(process.execPath,entry,'--once',dir,safeEnv(),scope)
 let message
 child.on('message',m=>{message=m})
 const [code]=await once(child,'close')
 assert.equal(code,0)
 assert.deepEqual(message,{id:'mock',ok:true})
 const folder=path.join(scope.state,'effects')
 const marks=fs.readFileSync(path.join(folder,fs.readdirSync(folder)[0]),'utf8').trim().split('\n').map(x=>JSON.parse(x).status)
 assert.deepEqual(marks,['unconfirmed','accepted'])
 assert.equal(fs.readFileSync(path.join(scope.state,'sample.txt'),'utf8'),'check')
 scope.dispose()
})
