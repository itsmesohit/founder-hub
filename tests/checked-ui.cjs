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
  {findings:[{id:1,quote,interpretation:'A fixed schedule may help returning players.'}],unknowns:['Actual audience size is unknown.'],proposal:{ids:[1],test:'Try a daily puzzle',metric:'Weekly returns',stop:'Stop if returns fall.'}},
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
 await go("Array.from(document.querySelectorAll('.opcard summary')).find(b=>b.textContent.includes('Read final report')).click()")
 await go("Array.from(document.querySelectorAll('.opcard button')).find(b=>b.textContent.includes('Accept cycle')).click()")
 await wait(async()=> (await goal()).issue==='Completed')
 hub.close()
 hub.init(path.join(root,'store'))
 assert.equal((await goal()).phase,'stopped')
 assert.equal((await hub.automaticQueue()).length,0)
 console.log('CHECKED UI PASS · four scoped jobs, one cited experiment, founder acceptance, durable reopen')
}
app.whenReady().then(check).then(()=>app.exit(0)).catch(e=>{console.error(e);app.exit(1)})
app.on('quit',()=>{hub.close();try{fs.rmSync(root,{recursive:true,force:true})}catch{}})
