// This script runs only inside the disposable Linux copy created by crash-test.mjs.
const {app,dialog,BrowserWindow,safeStorage}=require('electron')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const cp=require('node:child_process')
const {setTimeout:sleep}=require('node:timers/promises')
const tmp=process.env.FH_CRASH_ROOT,phase=process.env.FH_CRASH_PHASE
assert.equal(process.platform,'linux')
assert.equal(fs.readFileSync(path.join(tmp,'fixture'),'utf8'),'founder-crash-test')
assert.equal(fs.realpathSync(tmp),tmp)
assert(['organization','parallel','claim','receipt','committed','inspect','resume'].includes(phase))
const log=mark=>fs.appendFileSync(path.join(tmp,'events'),mark+'\n',{flush:true})
const report='SYNTHETIC LOCAL RESULT f1a47'
app.setPath('userData',tmp)
app.requestSingleInstanceLock=()=>true
app.commandLine.appendSwitch('disable-background-networking')
safeStorage.isEncryptionAvailable=()=>true
safeStorage.encryptString=s=>Buffer.from(s)
safeStorage.decryptString=b=>b.toString()
dialog.showErrorBox=()=>app.exit(2)
dialog.showMessageBox=async()=>({response:1})
const end=point=>{
 log('exit-'+point)
 // Only the process running this isolated test, never any other PID.
 process.kill(process.pid,'SIGKILL')
}
globalThis.fetch=async(url,opts)=>{
 assert.equal(url,'https://apiclaw.biz/chat/completions')
 assert.equal(opts.headers.authorization,'Bearer placeholder-local-test-only')
 log('attempt')
 if(phase==='organization'){
  const brief=JSON.parse(opts.body).messages[0].content
  const label=brief.includes('Alpha objective')?'Alpha':'Beta'
  assert(brief.includes(label+' objective'))
  assert(!brief.includes((label==='Alpha'?'Beta':'Alpha')+' objective'))
  const content=brief.includes('Return only a JSON array')?JSON.stringify([{role:'Engineer',task:'Design the first check',after:0},{role:'Product & Growth',task:'Define the metric',after:0}]):brief.includes('Synthesize a final deliverable')?'PASS\n'+label+' completed independent assessment and internal report':label+' synthetic analysis'
  await sleep(180)
  return Response.json({choices:[{message:{content}}]})
 }
 if(phase==='claim')end('claim')
 return Response.json({choices:[{message:{content:report}}]})
}
const spawn=cp.spawn
cp.spawn=function(file,args,opts){
 const child=spawn(file,args,opts)
 if(args?.some(s=>s.endsWith('/desktop-child.mjs'))){
  let finishId
  child.on('message',msg=>{
   if(msg.op==='finish'&&msg.extra?.report===report){
    finishId=msg.id
    log('durable')
    if(phase==='receipt')end('receipt')
   }
  })
  const send=child.send.bind(child)
  child.send=(msg,...rest)=>{
   if(phase==='committed'&&finishId&&msg.id===finishId&&msg.data?.ok)end('committed')
   return send(msg,...rest)
  }
 }
 return child
}
if(['parallel','organization'].includes(phase)){
 const os=require('node:os')
 os.totalmem=()=>64*1024**3
 os.freemem=()=>48*1024**3
 os.availableParallelism=()=>24
 process.availableMemory=os.freemem
 process.constrainedMemory=os.totalmem
 const stats=fs.statfsSync
 fs.statfsSync=(...params)=>({...stats(...params),bavail:512*1024**2,bsize:1024})
}
require('../app.asar/main.cjs')
app.whenReady().then(async()=>{
 const until=async(fn,label)=>{
  for(let n=0;n<150;n++){if(await fn())return;await sleep(120)}
  throw Error('Timeout waiting for '+label)
 }
 let w,controls
 await until(()=>{
  const windows=BrowserWindow.getAllWindows()
  w=windows.find(w=>w.webContents.getURL().startsWith('fh:'))
  controls=windows.find(w=>w.webContents.getURL().startsWith('file:'))
  return w&&controls&&!w.webContents.isLoading()&&!controls.webContents.isLoading()
 },'desktop')
 const go=s=>w.webContents.executeJavaScript(s)
 const manage=s=>controls.webContents.executeJavaScript(s)
 const run=async(op,p)=>{
  const response=await manage('window.founder.'+op+'('+JSON.stringify(p||{})+')')
  if(response.error)throw Error('Command failed '+op+' '+response.error)
  return response.data
 }
 const task=()=>go("fetch('/api/hub').then(r=>r.json()).then(v=>v.companies[0].tasks.find(t=>t.title==='One synthetic draft'))")
 if(phase==='organization'){
  await run('clawSave',{value:'placeholder-local-test-only'})
  await until(()=>go("!!Array.from(document.querySelectorAll('nav button')).find(e=>e.textContent.trim()==='Operations')"),'navigation')
  await go("Array.from(document.querySelectorAll('nav button')).find(e=>e.textContent.trim()==='Operations').click()")
  await until(()=>go("document.querySelectorAll('.opcard').length===9"),'nine operations cards')
  await go("window.makeGoal=async(index,name)=>{const card=document.querySelectorAll('.opcard')[index];card.querySelector('details').open=true;const form=card.querySelector('form'),goal=form.querySelector('textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(goal,name+' objective');goal.dispatchEvent(new Event('input',{bubbles:true}));form.querySelector('[name=auto]').click();form.querySelector('[name=authorize]').click();form.requestSubmit()};true")
  await go("makeGoal(0,'Alpha')")
  await until(()=>go("Array.from(document.querySelectorAll('.opcard > section > .subhead > strong')).some(e=>e.textContent==='Alpha objective')"),'goal one')
  await go("makeGoal(1,'Beta')")
  const snapshot=()=>go("fetch('/api/hub').then(r=>r.json()).then(d=>d.companies.slice(0,2).map(c=>[c.studio.missions?.[0]?.issue,c.tasks.map(t=>[t.status,t.by])]))")
  try{await until(async()=>(await snapshot()).every(([issue])=>issue==='Internal review passed'),'reviewed goals')}
  catch(e){console.error(JSON.stringify(await snapshot()));throw e}
  assert((await snapshot()).every(([,tasks])=>tasks.length===4&&tasks.every(([state,by])=>state==='Done'&&by==='Internal review')))
  assert.equal((await run('state')).claw.used,8)
  log('two goals, eight scoped jobs, two reviewed reports')
  await go("window.clickPlanning=label=>{const card=document.querySelectorAll('.opcard')[2];const button=Array.from(card.querySelectorAll('button')).find(e=>e.textContent===label);button.closest('details').open=true;button.click()};clickPlanning('Enable four weeks of planning')")
  const planning=()=>go("fetch('/api/hub').then(r=>r.json()).then(d=>{const c=d.companies[2];return {until:c.studio.planning?.until,roles:c.tasks.map(t=>t.assignee),waiting:c.studio.runs.length}})")
  await until(async()=>(await planning()).roles.length===2,'weekly assignments')
  assert.deepEqual((await planning()).roles.sort(),['Engineer','Product & Growth'])
  assert.equal((await planning()).waiting,0)
  await go("clickPlanning('Stop weekly planning')")
  await until(async()=>(await planning()).until===0,'stop planning')
  assert.equal((await run('state')).claw.used,8)
  log('two reviewed goals, eight scoped jobs and two local weekly assignments with no new calls')
  app.exit(0);return
 }
 if(phase==='parallel'){
  const servers=[],pending=[],calls=[]
  for(let i=0;i<3;i++){
   const server=require('node:http').createServer(async(req,res)=>{
    let body=''
    for await(const chunk of req)body+=chunk
    calls.push(i)
    assert(body.includes('Heavy test '+i))
    pending.push(()=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({message:{content:'Synthetic evidence for role '+i}}))})
    if(pending.length===3)pending.splice(0).forEach(release=>release())
   })
   await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
   servers.push(server)
  }
  const endpoints=servers.map(x=>'http://127.0.0.1:'+x.address().port+'/api/chat')
  await go(`(async()=>{window.company=async()=> (await (await fetch('/api/hub')).json()).companies[0]
   const act=async(op,payload)=>{const c=await company();const res=await fetch('/api/hub',{method:'POST',headers:{'x-founder-hub':'1','content-type':'application/json'},body:JSON.stringify({business:c.id,rev:c.rev,op,payload})});if(!res.ok)throw Error((await res.json()).error)}
   const endpoints=${JSON.stringify(endpoints)}
   const roles=(await company()).studio.profiles.slice(0,3)
   for(const [i,p] of roles.entries())await act('profile',{...p,edit:true,format:'Ollama',endpoint:endpoints[i],secret:'',model:'local-test'})
   for(const [i,p] of roles.entries())await act('task',{title:'Heavy test '+i,assignee:p.name,startDraft:true})
  })()`)
  try{
   await until(async()=>await go("company().then(c=>c.tasks.filter(t=>t.status==='In review').length===3)"),'parallel jobs')
  }catch(e){console.error('Reached '+calls+' '+JSON.stringify(await go("company().then(c=>c.tasks.map(t=>[t.title,t.status,t.reason]))")));throw e}
  assert.deepEqual(calls.sort(),[0,1,2])
  assert(await go("company().then(c=>c.tasks.every(t=>t.evidence==='Synthetic evidence for role '+t.title.slice(-1)))"))
  servers.forEach(x=>x.close())
  log('three independent heavy workers overlapped')
  app.exit(0)
  return
 }
 if(!['inspect','resume'].includes(phase)){
  await run('clawSave',{value:'placeholder-local-test-only'})
  await go("(async()=>{const c=(await (await fetch('/api/hub')).json()).companies[0];const r=await fetch('/api/hub',{method:'POST',headers:{'x-founder-hub':'1','content-type':'application/json'},body:JSON.stringify({op:'task',business:c.id,rev:c.rev,payload:{title:'One synthetic draft',assignee:'Engineer',startDraft:true}})});if(!r.ok)throw Error('Create failed')})()")
  await sleep(21000)
  throw Error('Did not hit crash boundary')
 }
 const scenario=process.env.FH_CRASH_SCENARIO
 const state=await run('state')
 const done=scenario==='committed'
 if(!done){
  assert(state.stopped&&state.autoPaused,'Restart should latch stop and pause')
  if(phase==='resume'){
   await run('unlock')
   assert((await run('state')).autoPaused)
   await run('pauseAuto',{paused:false})
  }
 }
 await sleep(2700)
 const t=await task()
 assert.equal(t.status,done?'In review':'Blocked')
 const visible=JSON.stringify(t).includes(report)
 log(phase+' '+t.status+' text='+visible+' used='+(await run('state')).claw.used)
 assert.equal(visible,scenario!=='claim','Did the saved response survive the crash?')
 assert.equal((await run('state')).claw.used,1)
 assert.equal(t.queued,undefined)
 assert.equal(fs.readFileSync(path.join(tmp,'events'),'utf8').split('\n').filter(x=>x==='attempt').length,1)
 app.exit(0)
}).catch(e=>{console.error(e.message);app.exit(1)})

