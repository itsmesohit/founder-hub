// Fresh packaged portfolio and database with no worker or external network transports.
const {app,BrowserWindow,protocol,session}=require('electron')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'fh-brief-'))
app.setPath('userData',root)
app.commandLine.appendSwitch('disable-background-networking')
protocol.registerSchemesAsPrivileged([{scheme:'fh',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
const archive=path.resolve('app.asar')
const hub=require(path.join(archive,'local.cjs'))
async function check(){
 const {runPlan}=await import('../worker/plan.mjs')
 hub.init(path.join(root,'store'))
 const read=async()=> (await (await hub.dispatch(new Request('fh://workspace/api/hub'))).json()).companies[0]
 const c=await read()
 const profile=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify({op:'profile',business:c.id,rev:c.rev,payload:{...c.studio.profiles[1],tools:['research'],edit:true}})}))
 assert.equal(profile.status,200)
 for(const [i,tool] of [[2,'code'],[3,'review']]){
  const business=await read()
  const r=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify({op:'profile',business:c.id,rev:business.rev,payload:{...business.studio.profiles[i],tools:[tool],edit:true}})}))
  assert.equal(r.status,200)
 }
 session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_,cb)=>cb({cancel:true}))
 protocol.handle('fh',req=>{
  const name=new URL(req.url).pathname.slice(1)||'portfolio.html'
  const mime={'portfolio.html':'text/html','portfolio.css':'text/css','portfolio.js':'text/javascript'}[name]
  return typeof mime==='string'?new Response(fs.readFileSync(path.join(archive,name)),{headers:{'content-type':mime+'; charset=utf-8'}}):hub.dispatch(req)
 })
 const win=new BrowserWindow({show:false,width:1300,height:900,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}})
 const go=s=>win.webContents.executeJavaScript(s)
 const wait=async fn=>{
  for(let i=0;i<100;i++){if(await fn())return;await new Promise(r=>setTimeout(r,100))}
  throw Error('Timed out '+(await go("document.querySelector('.opcard')?.innerText || document.body.innerText")).slice(0,1250))
 }
 await win.loadURL('fh://workspace/')
 await wait(()=>go("Array.from(document.querySelectorAll('nav button')).some(b=>b.textContent.includes('Operations'))"))
 await go("Array.from(document.querySelectorAll('nav button')).find(b=>b.textContent.includes('Operations')).click()")
 await wait(()=>go("!!document.querySelector('.opcard form')"))
 await go("document.querySelector('.opcard .callout button').click()")
 await go("Array.from(document.querySelectorAll('.opcard label')).find(l=>l.textContent.includes('Run a fixed public search')).click()")
 await wait(()=>go("!!document.querySelector('.opcard [name=typed]')"))
 await go("(()=>{const form=document.querySelector('.opcard form'),f=form.elements; f.typed.click();f.queries.value='daily puzzles';f.origins.value='https://games.example';f.authorize.click();form.requestSubmit()})()")
 const goal=async()=> (await read()).studio.missions?.[0]
 await wait(async()=>!!(await goal()))
 assert.equal((await goal()).typed,2)
 const quote='A new five letter game is available daily.'
 const outputs=[
  {version:1,steps:[{tool:'publicResearch',after:0},{tool:'analyze',after:1},{tool:'verify',after:2}]},
  {findings:[{id:1,quote,interpretation:'Retention'}],unknowns:['Actual audience size is unknown.'],proposal:{ids:[1],test:'Try a daily puzzle',metric:'Weekly returns',stop:'Stop if returns fall.'}},
  {decision:'PASS',checks:[{id:1,supported:true}],limitationsChecked:true,proposalIsHypothesis:true}
 ]
 const owners=[]
 for(let i=0;i<4;i++){
  await hub.advanceMissions()
  const queue=await hub.automaticQueue()
  assert.equal(queue.length,1,JSON.stringify(await goal()))
  const {business,run}=queue[0]
  const invoke=async(op,data={})=>{
   const r=await hub.work(business,op,data,['FH_KEY_APICLAW','FH_KEY_SEARCH'],'',run,undefined,run)
   const out=await r.json()
   assert.equal(r.status,200,JSON.stringify(out))
   return out
  }
  const {job}=await invoke('next')
  owners.push(job.agent)
  let report
  if(i===0){
   assert.equal(job.action,'research')
   report=await runPlan(job,{business,agents:[{name:job.agent,tools:['research']}],researchOrigins:job.params.origins},{
    verify:()=>invoke('check',{job:run}),save:research=>invoke('check',{job:run,research}),
    search:async()=>[{url:'https://games.example/game',description:'snippet'}],read:async()=>({extract:quote,engine:'HTTPS'})})
  }else{
   assert.equal(job.action,'model')
   await invoke('check',{job:run,reserveModel:true})
   report=JSON.stringify(outputs[i-1])
  }
  await invoke('finish',{job:run,blocked:false,report})
 }
 assert.deepEqual(owners,['Product & Growth','General Manager','Product & Growth','Reviewer'])
 await hub.advanceMissions()
 assert.ok((await goal()).receipt)
 await go("document.querySelector('.redraw').click()")
 await wait(()=>go("!!document.querySelector('[aria-label=\"Cited findings\"]')"))
 await go("document.querySelector('[aria-label=\"Cited findings\"] summary').click()")
 assert.equal(await go("document.querySelector('[aria-label=\"Cited findings\"] blockquote').innerText"),quote)
 await go("document.querySelector('[aria-label=\"Source comparison\"] summary').click()")
 assert.ok(await go("document.querySelector('[aria-label=\"Source comparison\"]').textContent.includes('Pricing and ads · Unknown')"))
 assert.ok(await go("document.querySelector('[aria-label=\"Source comparison\"]').textContent.includes('Days 61–90')"))
 await go("Array.from(document.querySelectorAll('.opcard summary')).find(b=>b.textContent.includes('Read final report')).click()")
 await go("Array.from(document.querySelectorAll('.opcard button')).find(b=>b.textContent.includes('Accept cycle')).click()")
 await wait(async()=> (await goal()).issue==='Completed')
 await wait(()=>go("document.querySelector('.opcard').innerText.includes('Cycle accepted')&& !document.querySelector('.opcard [name=csv]').form.querySelector('button').disabled"))
 hub.close()
 hub.init(path.join(root,'store'))
 assert.equal((await goal()).phase,'stopped')
 assert.equal((await hub.automaticQueue()).length,0)
 const openSummary=label=>go("(()=>{const target=Array.from(document.querySelectorAll('.opcard summary')).find(e=>e.textContent.startsWith("+JSON.stringify(label)+"));target.parentElement.open=true})()")
 const post=async(op,payload)=>{
  const state=await read()
  const r=await hub.dispatch(new Request('fh://workspace/api/hub',{method:'POST',headers:{'x-founder-hub':'1'},body:JSON.stringify({op,business:c.id,rev:state.rev,payload})}))
  const result=await r.json()
  assert.equal(r.status,200,result.error)
  return result.id
 }
 const faqTask=await post('task',{title:'Public game guide',assignee:'Founder'})
 await post('move',{id:faqTask,status:'In review',evidence:'Choose Practice from the home screen.'})
 await post('move',{id:faqTask,status:'Done'})
 await post('recordFact',{key:'Where is practice?',source:faqTask,passage:'Choose Practice from the home screen.',faq:true,confidence:'High',expires:'2099-01-01'})
 await go("document.querySelector('.redraw').click()")
 await wait(()=>go("document.querySelector('.opcard').textContent.includes('Company facts · 1 current')"))
 await openSummary('Customer support')
 const question=value=>go("(()=>{const input=document.querySelector('.opcard [name=supportQuestion]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,"+JSON.stringify(value)+");input.dispatchEvent(new Event('input',{bubbles:true}))})()")
 await question('Where is practice?')
 await wait(()=>go("document.querySelector('.opcard [aria-label=\"Support review\"] blockquote')?.textContent==='Choose Practice from the home screen.'"))
 await question('Please issue a refund')
 await wait(()=>go("document.querySelector('.opcard [aria-label=\"Support review\"]').innerText.includes('Human review required')"))
 await go("(()=>{const f=document.querySelector('.opcard [name=caseRef]');f.value='CASE-012';f.form.requestSubmit()})()")
 await wait(async()=> (await read()).tasks.some(t=>t.title==='Support review · CASE-012'&&t.assignee==='Founder'))
 await wait(()=>go("!document.querySelector('.opcard [name=caseRef]')"))
 assert.ok(!JSON.stringify(await read()).includes('Please issue a refund'))
 console.log('SUPPORT UI PASS · approved answer, refund routed to a person, original question omitted')
 await openSummary('Business metrics')
 const end=Date.parse(new Date(Date.now()+330*60000).toISOString().slice(0,10))
 const csv=Array.from({length:14},(_,i)=>new Date(end-i*86400000).toISOString().slice(0,10)+',USD,50,10,100,4').join('\n')
 await go("(()=>{const input=document.querySelector('.opcard [name=csv]');input.value="+JSON.stringify(csv)+";input.form.requestSubmit()})()")
 await wait(()=>go("!!document.querySelector('.opcard [name=effect0]')"))
 await openSummary('Reconcile receipts')
 await wait(()=>go("!document.querySelector('.opcard [name=transactions]').form.querySelector('button').disabled"))
 const receipts='day,currency,type,reference,order,amount\n'+['sale,A,one,10','sale,B,two,20','sale,C,three,10','sale,D,four,10','bill,E,,10'].map(x=>csv.slice(0,10)+',USD,'+x).join('\n')
 await go("(()=>{const input=document.querySelector('.opcard [name=transactions]');input.value="+JSON.stringify(receipts)+";input.form.requestSubmit()})()")
 await wait(()=>go("document.querySelector('.opcard').innerText.includes('1/7 days reconciled')&&!document.querySelector('.opcard [name=transactions]').form.querySelector('button').disabled"))
 assert.equal((await read()).studio.book.rows.length,5)
 assert.ok(await go("document.querySelector('.opcard').innerText.includes('Bills USD 10.00')"))
 console.log('RECEIPTS UI PASS · matched four sales and one bill to dashboard figures')
 await openSummary('Compare two proposals')
 const options={proposal0:'Test a shorter form',proposal1:'Try clearer labels',hours0:5,hours1:2,effect0:70,effect1:50,confidence0:30,confidence1:60,unknown0:'Accessibility',unknown1:'Seasonality',reason:'Two baseline weeks recorded'}
 await go("(()=>{const form=document.querySelector('.opcard [name=effect0]').form;for(const [k,v] of Object.entries("+JSON.stringify(options)+"))form.elements[k].value=v;form.requestSubmit()})()")
 await wait(()=>go("Array.from(document.querySelectorAll('.opcard button')).some(b=>b.textContent.startsWith('Save top option')&&!b.disabled)"))
 await go("Array.from(document.querySelectorAll('.opcard button')).find(b=>b.textContent.startsWith('Save top option')).click()")
 await wait(async()=>!!(await read()).studio.experiments?.length)
 const trial=(await read()).studio.experiments[0]
 assert.equal(trial.proposal,options.proposal1)
 assert.equal(trial.baseline,'4.00%')
 assert.equal(trial.comparison.options.length,2)
 assert.deepEqual(await hub.automaticQueue(),[])
 console.log('GROWTH UI PASS · dashboard import, two estimates, selected hypothesis and saved baseline')
 await wait(()=>go("!document.querySelector('.opcard [name=kpi]').form.querySelector('button[type=submit],button.primary').disabled"))
 await go("document.querySelector('.opcard .callout button').click()")
 const criteria={kpi:'Increase orders by one percent',scope:'This business only',exclude:'No external actions',acceptCheck:'Compare the fortnight'}
 await go("(()=>{const f=document.querySelector('.opcard [name=kpi]').form;for(const [k,v] of Object.entries("+JSON.stringify(criteria)+"))f.elements[k].value=v;for(const n of ['metrics','authorize'])if(!f.elements[n].checked)f.elements[n].click();f.requestSubmit()})()")
 await wait(async()=>!!(await goal()).contract)
 const mixedGoal=await goal()
 assert.equal(mixedGoal.contract.kpi,criteria.kpi)
 const role=mixedGoal.team[0]
 const localPlan=[{role,tool:'baseline',task:'Inspect baseline',after:0},{role,tool:'trend',task:'Compare weekly visits',after:0},{role,tool:'draft',task:'Explain changes',after:1,also:[2]}]
 for(const phase of ['plan','work','review']){
  await hub.advanceMissions()
  const queue=await hub.automaticQueue()
  assert.equal(queue.length,1)
  const {business,run}=queue[0]
  const invoke=async(op,data={})=>{
   const r=await hub.work(business,op,data,['FH_KEY_APICLAW'],'',run,undefined,run)
   assert.equal(r.status,200)
   return r.json()
  }
  const {job}=await invoke('next')
  await invoke('check',{job:run,reserveModel:true})
  const company=await read()
  const quotes=company.studio.missions[0].steps.map(s=>company.tasks.find(t=>t.id===s.id)?.evidence.slice(0,50).trim())
  if(phase==='work')assert.ok(job.brief.includes('4.00% to 4.00%'))
  const report=phase==='plan'?JSON.stringify(localPlan):phase==='work'?'No difference in orders per visit.':JSON.stringify({decision:'PASS',summary:'Stable conversion across both periods.',quotes})
  await invoke('finish',{job:run,blocked:false,report})
 }
 await hub.advanceMissions()
 assert.ok((await goal()).receipt)
 await go("document.querySelector('.redraw').click()")
 await wait(()=>go("document.querySelector('.opcard').innerText.includes('Local evidence receipt')"))
 await openSummary('Read final report')
 await go("Array.from(document.querySelectorAll('.opcard button')).find(b=>b.textContent.includes('Accept cycle')).click()")
 await wait(async()=> (await goal()).issue==='Completed')
 hub.close();hub.init(path.join(root,'store'))
 assert.equal((await goal()).phase,'stopped')
 assert.deepEqual(await hub.automaticQueue(),[])
 console.log('PLAN UI PASS · criteria, two local calculations, dependent draft, independent extracts, founder acceptance and reopen')
 await wait(()=>go("!!document.querySelector('.opcard [name=project]')&&!document.querySelector('.opcard [name=project]').form.querySelector('button').disabled"))
 await openSummary('Prepare local change')
 await go("(()=>{const f=document.querySelector('.opcard [name=project]').form;f.elements.project.value='web';f.elements.objective.value='Preserve progress on reconnect';f.elements.accept.value='Keep exactly one copy of a repeated round';f.elements.authorize.click();f.requestSubmit()})()")
 await wait(async()=>!!(await goal()).engineering)
 const transfer=(await goal()).engineering
 const pending=(await read()).studio.runs.find(r=>r.id===transfer.run)
 assert.equal(pending.action,'code');assert.equal(pending.params.reviewer,'Reviewer')
 assert.equal(pending.params.project,'web');assert.ok(pending.toolAuto)
 assert.equal(pending.agent,'Engineer')
 assert.equal((await hub.automaticQueue()).length,1)
 console.log('HANDOFF UI PASS · founder scope, one local code task, project alias and separate reviewer')
 const proofs=[]
 for(const label of ['Fixture','Delivery','Failure','Restore']){
  const id=await post('task',{title:'Rollout '+label,assignee:'Founder'})
  await post('move',{id,status:'In review',evidence:'Synthetic result for '+label})
  await post('move',{id,status:'Done'})
  proofs.push(id)
 }
 await go("document.querySelector('.redraw').click()")
 await wait(()=>go("document.querySelector('.opcard [name=proof]')?.textContent.includes('Rollout Restore')"))
 await openSummary('Rollout review')
 await go("(()=>{const f=document.querySelector('.opcard [name=proof]').form; const ids="+JSON.stringify(proofs)+";f.querySelectorAll('[name=proof]').forEach((s,i)=>s.value=ids[i]); f.elements.fallback.value='Finish in disposable offline workspace'; f.requestSubmit()})()")
 await wait(async()=>!!(await read()).studio.pilot)
 await wait(()=>go("document.querySelector('.opcard').innerText.includes('Ready for founder review')"))
 assert.equal((await hub.automaticQueue()).length,1)
 console.log('ROLLOUT UI PASS · four evidence links, manual fallback and unchanged queue')
 const {ipcMain}=require('electron')
 const channel='studio-'+require('node:crypto').randomUUID()
 const studio=new BrowserWindow({show:false,width:1350,height:850,webPreferences:{preload:path.join(archive,'studio-preload.cjs'),additionalArguments:['--fh-studio='+channel],sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false}})
 const {previewWindow,projectWindow}=require(path.join(archive,'studio-host.cjs'))
 const routes=[]
 const service=require('node:http').createServer((req,res)=>{
  routes.push([req.method,req.url,!!req.headers.cookie])
  res.setHeader('Set-Cookie','internal=a')
  if(req.url==='/api'){res.end('local data');return}
  res.setHeader('Content-Type','text/html')
  res.end('<body>waiting<script>fetch("/api").then(r=>r.text()).then(t=>document.body.innerText=t);fetch("/write",{method:"POST"}).catch(()=>{})</script>')
 })
 await new Promise(ok=>service.listen(0,'127.0.0.1',ok))
 let project,permit=true
 try{
  project=await projectWindow(studio,String(service.address().port),()=>assert(permit),false)
  const browser=project.win.webContents
  await wait(async()=>(await browser.executeJavaScript('document.body.innerText'))==='local data')
  assert(routes.some(r=>r[1]==='/api'))
  assert(routes.every(([method,url,cookie])=>method==='GET'&&!cookie&&url!=='/write'))
  permit=false
  assert(await browser.executeJavaScript('fetch("/revoked").then(()=>false,()=>true)'))
  assert(!routes.some(r=>r[1]==='/revoked'))
  console.log('DEV UI PASS · local app and API, no POST or cookie, revocation enforced')
 }finally{project?.stop();service.close();service.closeAllConnections()}
 const previewA=await previewWindow(studio,'Sample A',false),previewB=await previewWindow(studio,'Sample B',false)
 const readPage=p=>p.win.webContents.executeJavaScript('document.body.innerText')
 const copies=[]
 const guest={job:'example-guest',agent:'Local analyst',held:false,requested:false}
 let watch=false,delivered=0
 const screenshot=require('electron').nativeImage.createFromBitmap(Buffer.alloc(16,210),{width:2,height:2}).toDataURL()
 ipcMain.handle(channel,(_,p)=>{
  if(p.op==='preview')return previewA.reload(p.text).then(()=> 'Local preview running')
  if(p.op==='stopPreview'){previewA.stop();return 'Local preview stopped'}
  if(p.op==='info')return {name:'Sample Studio',guests:watch?[guest]:[]}
  if(p.op==='view')return {token:'current',age:30,url:screenshot}
  if(p.op==='take'){guest.held=true;guest.requested=true;return 'Taking control'}
  if(p.op==='key'&&p.frame==='current'&&guest.held){delivered++;return 'One key'}
  if(p.op==='stopGuest'&&p.job===guest.job){watch=false;return 'Stopped'}
  if(p.op==='save'){copies.push(p.text);return 'Captured in fixture'}
  throw Error('Simulated guest unavailable')
 })
 const run=s=>studio.webContents.executeJavaScript(s)
 await studio.loadFile(path.join(archive,'studio.html'))
 await wait(()=>run("document.querySelector('#title').textContent.includes('Monaco')"))
 await run("(()=>{const d=new DataTransfer();for(const name of ['one.html','two.html'])d.items.add(new File([name],name));const f=document.querySelector('#file');f.files=d.files;return f.onchange()})()")
 const choose=i=>run("(()=>{const b=document.querySelector('#buffers');b.value='"+i+"';b.dispatchEvent(new Event('change'))})()")
 const click=id=>run("document.getElementById('"+id+"').onclick()")
 await choose(1)
 await run("document.querySelector('[data-tab=changes]').click()")
 await wait(()=>run("!!document.querySelector('#diff .monaco-diff-editor')"))
 await run("document.querySelector('#find').value='one';document.querySelector('#replace').value='Edited one'")
 await click('replaceOne')
 await click('save')
 assert.deepEqual(copies,['Edited one.html'])
 await choose(2);await click('save')
 await choose(1);await click('run')
 assert.match(await run("document.querySelector('#output').textContent"),/Check Docker Desktop/)
 await click('save')
 await click('undo');await click('save')
 await click('redo');await click('save')
 assert.deepEqual(copies,['Edited one.html','two.html','Edited one.html','one.html','Edited one.html'])
 await run("(()=>{const f=document.querySelector('#file'),d=new DataTransfer();d.items.add(new File(['<body><script>document.body.textContent=2+3</script>'],'counter.html'));f.files=d.files;return f.onchange()})()")
 await click('runPreview')
 await previewB.reload('<body><script>document.body.textContent=9+1</script>')
 const address=p=>p.win.webContents.getURL()
 const urlA=address(previewA)
 assert.notEqual(urlA,address(previewB))
 assert.equal(await readPage(previewA),'5')
 assert.equal(await readPage(previewB),'10')
 assert.equal((await fetch(urlA)).status,404)
 const inspect=expr=>previewA.win.webContents.executeJavaScript(expr)
 assert.deepEqual(await inspect('[typeof require,typeof window.studio,typeof window.founder]'),['undefined','undefined','undefined'])
 assert.equal(await inspect("fetch("+JSON.stringify(address(previewB))+").then(()=>false,()=>true)"),true)
 await run("document.querySelector('#find').value='2+3';document.querySelector('#replace').value='2+6'")
 await click('replaceOne')
 await click('runPreview')
 assert.equal(address(previewA),urlA)
 assert.equal(await readPage(previewA),'8')
 await click('stopPreview')
 await assert.rejects(fetch(urlA))
 assert.equal(await readPage(previewB),'10')
 await previewB.reload('<body>Still running</body>')
 assert.equal(await readPage(previewB),'Still running')
 previewB.stop()
 console.log('PREVIEW UI PASS · two loopback windows, JS reload, denied cross-read, scoped stop and surviving tenant')
 watch=true
 await run("document.querySelector('[data-tab=desktop]').click()")
 await wait(()=>run("document.querySelector('#age').innerText.includes('Frame age')"))
 assert.equal(await run("document.querySelector('#key').disabled"),true)
 await click('take')
 await wait(()=>run("!document.querySelector('#key').disabled"))
 await click('key')
 assert.equal(delivered,1)
 await click('stopGuest')
 await wait(()=>run("document.querySelector('#stopGuest').disabled&&!document.querySelector('#screen').hasAttribute('src')"))
 assert.equal(watch,false)
 console.log('GUEST UI PASS · synthetic feed, age, input hold, takeover and scoped stop')
 ipcMain.removeHandler(channel)
 studio.destroy()
 console.log('STUDIO UI PASS · file switching, diff, guest failure, undo and redo')
 console.log('CHECKED UI PASS · four scoped jobs, one cited experiment, founder acceptance, durable reopen')
}
app.whenReady().then(check).then(()=>app.exit(0)).catch(e=>{console.error(e);app.exit(1)})
app.on('quit',()=>{hub.close();try{fs.rmSync(root,{recursive:true,force:true})}catch{}})
