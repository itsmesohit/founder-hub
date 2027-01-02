'use strict'
const {app,BrowserWindow,dialog,shell,Menu,safeStorage,ipcMain,Notification}=require('electron')
const fs=require('node:fs'), path=require('node:path'), os=require('node:os')
const {execFile}=require('node:child_process')
const {pathToFileURL}=require('node:url')
const {missingCredential,accessReport,idRx,idFor,codeRx,InputError,ensure,policy,importPolicy,publicState,keyOK,safeEnv,bridgeOK,launchWorker}=require('./core.cjs')
const asset=path.join(__dirname,'logo.png'),page=pathToFileURL(path.join(__dirname,'index.html')).href
const dist=app.isPackaged?process.resourcesPath:path.dirname(__dirname)
const worker=path.join(dist,'worker'),node=app.isPackaged?path.join(dist,'runtime','node.exe'):(process.env.FH_DEV_NODE||'node')
const {install,hub,focus}=require('./host.cjs')
const {KEY,MODEL,openAccount,checkScope}=require('./apiclaw.cjs')
let teamServer
const hooks=new Map()
const reportWork=new Map()
const stopListeners=()=>{for(const controller of reportWork.values())controller.abort();teamServer?.close();teamServer?.closeAllConnections();teamServer=null;for(const s of hooks.values()){s.close();s.closeAllConnections()}hooks.clear()}
let account
let draftSession=null,draftMessage=''
function endDrafts(message=''){
 draftSession=null
 draftMessage=message
}
const base=path.join(app.getPath('userData'),'local')
const home=path.join(base,'profiles')
const safety=require('./safety.cjs')
const {evidence,scope:scopeOf,testSearch}=require('./evidence.cjs')
const proof=evidence()
const versionNumber=require('./package.json').version
let lastSystem=null
function diskFree(){
 try{const s=fs.statfsSync(base);return Math.floor(s.bavail*s.bsize/1073741824*10)/10}catch{return null}
}
const gate=safety.stopSwitch(base)
const active=new Map()
let emergencyPending=false,stopWarning=''
let win,host,exiting=false,tick=false,locked=false,maintenance
const trayFlag=path.join(base,'tray-login')
const feedFlag=path.join(base,'review-enabled')
const feedFile=path.join(base,'review-snapshot.json')
const continuity=require('./continuity.cjs')
let quitRequested=false,nextSweep=0
async function heartbeat(){
 if(exiting)return
 try{if(await hub.releaseExpired())host?.changed()}catch{stopWarning='Check expired assignments and refresh before starting workers.'}
 if(fs.existsSync(feedFlag)){
  try{
   const notes=path.join(base,'review-notes')
   if(fs.existsSync(notes)&&fs.lstatSync(notes).isDirectory()&&fs.realpathSync(notes)===notes){
    for(const item of fs.readdirSync(notes).filter(x=>/^[a-f0-9-]{36}\.json$/.test(x)).slice(0,10)){
     if(!fs.existsSync(feedFlag)||exiting)break
     const file=path.join(notes,item)
     try{
      const st=fs.lstatSync(file)
      if(!st.isFile()||st.nlink!==1||st.size>9600||fs.realpathSync(file)!==file)continue
      const {business,...note}=JSON.parse(fs.readFileSync(file,'utf8'))
      if(item!==note.id+'.json')continue
      const saved=await hub.receiveFeedback(business,note)
      if(saved.status>=500)throw Error('Review store unavailable')
      if(saved.ok)host?.changed()
      else stopWarning='A review note was rejected. Check the task revision.'
      if(saved.ok)fs.unlinkSync(file)
      else fs.renameSync(file,file+'.rejected')
     }catch{stopWarning='Check the local review notes directory.'}
    }
   }
   const companies=await hub.reviewFeed(fs.readFileSync(feedFlag,'utf8')==='with-totals')
   if(fs.existsSync(feedFlag)&&!exiting)atomic(feedFile,JSON.stringify({at:Date.now(),companies}))
  }catch{stopWarning='Private review snapshot unavailable.'}
 }
 const idle=!busy.size&&!host.importing()&&!locked
 if(idle&&Date.now()>=nextSweep){
  nextSweep=Date.now()+3600000
  for(const id of known.keys()){
   try{safety.sweepScratch(directory(id),id)}catch{stopWarning='Check local temporary folders. Cleanup was incomplete.'}
  }
 }
 if(idle&&diskFree()>=1)void reportTick().catch(()=>{stopWarning='Check scheduled imports under Connections.'})
 try{await maintenance.run(idle&&diskFree()>=1)}
 catch{stopWarning='Check available space and status storage.'}
}
const google=require('./google-read.cjs')
function reportFile(id,source){
 ensure(google.sources.includes(source),'Unknown report')
 return path.join(directory(id),'google-'+google.sources.indexOf(source)+'.bin')
}
function readReport(id,source){
 const file=reportFile(id,source)
 if(!fs.existsSync(file))return
 ensure(safeStorage.isEncryptionAvailable(),'Private storage unavailable.')
 const g=JSON.parse(safeStorage.decryptString(fs.readFileSync(file)))
 ensure(g.business===id&&g.source===source,'Google connection does not match this business.')
 return g
}
function saveReport(g){
 ensure(safeStorage.isEncryptionAvailable(),'Private storage unavailable.')
 atomic(reportFile(g.business,g.source),safeStorage.encryptString(JSON.stringify(g)))
}
function reportStatus(id){
 return google.sources.flatMap(source=>{
  try{
   const g=readReport(id,source)
   return g?[{source,resource:g.resource,last:g.last,state:g.expires>Date.now()?g.state:'Expired',expires:g.expires}]:[]
  }catch{return [{source,state:'Unlock the vault or disconnect'}]}
 })
}
function reportGuard(id,controller){
 available();controller.signal.throwIfAborted()
 const s=stateFor(id)
 ensure(!exiting&&!host.importing()&&known.has(id)&&!s.held&&!s.stagePaused,'Check the business and paused jobs.')
}
async function reportTick(){
 if(reportWork.size||hub.automaticPaused()||locked||gate.stopped||exiting||host.importing())return
 for(const id of known.keys()){
  const s=stateFor(id)
  if(s.held||s.stagePaused)continue
  for(const source of google.sources){
   let grant
   try{grant=readReport(id,source)}catch{stopWarning='Unlock or disconnect unavailable Google reports.';continue}
   if(!google.ready(grant,Date.now()))continue
   const controller=new AbortController(),key=reportFile(id,source)
   const guard=()=>{
    reportGuard(id,controller)
    ensure(!hub.automaticPaused()&&grant.expires>Date.now()&&readReport(id,source)?.id===grant.id,'Google grant changed.')
   }
   reportWork.set(key,controller)
   try{
    await google.sync({grant,guard,save:saveReport,record:async data=>{
     guard()
     ensure((await hub.recordTotals(id,data)).ok,'Check the daily report.')
     host.changed()
    },signal:controller.signal})
   }finally{reportWork.delete(key)}
   return
  }
 }
}
const devices=new Map(),busy=new Set()
const capacity=require('./capacity.cjs')
const pool=new capacity.Pool(()=>capacity.measure(diskFree()))
const reserved=new Set()
const canShare=()=>busy.size===reserved.size
const stateFor=id=>{
 if(!devices.has(id))devices.set(id,{watch:false,next:0,active:false,last:'Ready on this PC',verified:false,when:0})
 return devices.get(id)
}
app.setAppUserModelId('FounderHub.Local')
app.commandLine.appendSwitch('disable-background-networking')
if(!app.requestSingleInstanceLock())app.quit()
else{
 app.on('before-quit',e=>{
  quitRequested=true
  endDrafts()
  for(const s of devices.values()){s.watch=false;s.stopping=true}
  if(busy.size||host?.importing()||maintenance?.busy()){
   e.preventDefault();focus(win)
   dialog.showMessageBox(win,{type:'info',message:'Finishing the current operation',detail:'Automatic work is held until restart. Quit again when the current operation finishes.'})
  }else exiting=true
 })
 app.whenReady().then(async()=>{
  Menu.setApplicationMenu(null)
  fs.mkdirSync(home,{recursive:true,mode:0o700})
  const migration=await require('./upgrade.cjs').openProfile(base,versionNumber,hub,gate)
  hub.usePolicyVersion((business,role,action)=>require('./policy-version.cjs').policyVersion(base,read,business,role,action))
  if(migration)stopWarning='Upgrade snapshot checked. Pending jobs need fresh authorization. Check Decisions and validate the backup before unlocking.'
  await hub.restoreJournal()
  await hub.releaseExpired()
  const reconciled=await hub.reconcileInterrupted(undefined,undefined,held,()=>gate.block())
  if(!reconciled.ok)throw Error('Reconciliation failed')
  if((await reconciled.json()).interrupted){gate.block();await hub.pauseAutomatic(true);stopWarning='Interrupted work needs reconciliation. Inspect task history and remote state before resuming.'}
  await hub.cleanup()
  setInterval(()=>{try{account?.expire();proof.expire()}catch{};void hub.cleanup().catch(()=>{})},300000).unref()
  account=openAccount(base,safeStorage)
  app.on('will-quit',()=>{stopListeners();account.close()})
  await refresh()
  win=new BrowserWindow({show:false,width:1160,height:805,minWidth:880,minHeight:640,title:'Founder Hub Local · Controls',backgroundColor:'#f5f7fa',icon:asset,webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,devTools:false,webviewTag:false}})
  maintenance=continuity.create({folder:base,hub,vault:safeStorage,atomic})
  const background=process.platform==='win32'&&fs.existsSync(trayFlag)&&process.argv.includes('--fh-tray')
  const power=require('electron').powerMonitor
  const hold=()=>{
   locked=true;stopListeners()
   for(const s of devices.values())s.watch=false
   endDrafts()
   if(busy.size)void emergency().catch(()=>{})
  }
  let suspended=false,screenLocked=false
  power.on('lock-screen',()=>{screenLocked=true;hold()})
  power.on('suspend',()=>{suspended=true;hold()})
  power.on('unlock-screen',()=>{screenLocked=false;locked=suspended})
  power.on('resume',()=>{suspended=false;locked=screenLocked})
  host=install({win,home,inspectQueued,hasRunning,refresh,background,emergency:()=>emergency().catch(()=>{}),stopAll:(pause=false)=>{if(pause===true)void hub.pauseAutomatic(true);endDrafts();for(const s of devices.values()){s.watch=false;s.stopping=true}}})
  setInterval(pump,1200).unref()
  void heartbeat()
  setInterval(()=>void heartbeat(),60000).unref()
 }).catch(e=>{
  dialog.showErrorBox('Founder Hub Local','Could not open the local workspace. Keep your data folder intact. Check free disk space, Windows account permissions and the installer. '+(e.code||e.name))
  app.quit()
 })
}
function hasRunning(){return !!draftSession||busy.size>0||[...devices.values()].some(s=>s.watch||s.active)}
// Only profiles authored inside this local workspace can be scheduled. Existing
// resource paths and local restrictions are retained through model changes.
const known=new Map()
async function refresh(){
 // configurations() is serialized with every database mutation. Its result is
 // applied synchronously. A later poll must never cancel a pending policy write.
 const rows=await hub.configurations()
 for(const {name,policy:raw,paused,stagePaused} of rows){
  const id=raw.business,dir=directory(id),s=stateFor(id)
  known.set(id,name);s.name=name;s.held=paused;s.stagePaused=stagePaused
  if(paused||stagePaused)s.watch=false
  if(s.active)continue
  try{
   const src=importPolicy(JSON.stringify(raw))
   if(!fs.existsSync(cfg(dir))){
    fs.mkdirSync(dir,{recursive:true,mode:0o700})
    atomic(cfg(dir),JSON.stringify({...src,localGrants:raw.agents.map(({name,tools})=>({name,tools}))},null,2))
   }else{
    const old=read(id).c
    // A saved profile is an explicit local grant. Preserve per-PC restrictions
    // for tools the profile already had, including manually removed tools.
    const previous=old.localGrants||[]
    for(const a of src.agents){
     const past=previous.find(r=>r.name===a.name)
     const local=old.agents.find(r=>r.name===a.name)
     if(past&&local)a.tools=a.tools.filter(k=>!past.tools.includes(k)||local.tools.includes(k))
    }
    const next={...old,agents:src.agents,notifications:src.notifications,localGrants:raw.agents.map(({name,tools})=>({name,tools}))}
    if(JSON.stringify(next)!==JSON.stringify(old)){
     atomic(cfg(dir),JSON.stringify(next,null,2))
     if(old.localGrants){s.watch=false;s.verified=false;s.last='Settings changed · Check worker before running'}
    }
   }
  }catch{s.verified=false;s.watch=false;s.last='Check local profile format.'}
 }
}
function atomic(file,data){
 const temp=file+'.'+require('node:crypto').randomUUID()+'.tmp'
 fs.writeFileSync(temp,data,{flag:'wx',mode:0o600});fs.renameSync(temp,file)
}
const held=(business,run)=>safety.interruptedText(directory(business),business,run)
function directory(id){
 ensure(typeof id==='string'&&idRx.test(id),'Select a business.')
 return path.join(home,idFor(id))
}
const vault=dir=>path.join(dir,'keys.bin')
const cfg=dir=>path.join(dir,'worker.json')
function getKeys(dir){
 if(!fs.existsSync(vault(dir)))return {}
 ensure(safeStorage.isEncryptionAvailable(),'Windows credential protection is unavailable.')
 try{return JSON.parse(safeStorage.decryptString(fs.readFileSync(vault(dir))))}catch{throw new InputError('Unable to decrypt local keys. Use the original Windows account or reset this profile’s keys.')}
}
function putKeys(dir,values){
 ensure(safeStorage.isEncryptionAvailable(),'Windows credential protection is unavailable.')
 atomic(vault(dir),safeStorage.encryptString(JSON.stringify(values)))
}
function read(id){
 const dir=directory(id), c=policy(fs.readFileSync(cfg(dir),'utf8'))
 ensure(c.business===id,'The policy refers to another business.')
 return {dir,c}
}
function list(){
 const profiles=[],issues=[]
 for(const ent of fs.readdirSync(home,{withFileTypes:true})){
  if(!ent.isDirectory()||!/^\w{20}$/.test(ent.name))continue
  const dir=path.join(home,ent.name)
  try{
   const c=policy(fs.readFileSync(cfg(dir),'utf8'))
   ensure(idFor(c.business)===ent.name,'Unexpected profile folder.');if(!known.has(c.business))continue
   let keys=[],locked=false
   try{keys=Object.keys(getKeys(dir))}catch{locked=true}
   const st=stateFor(c.business)
   profiles.push({...publicState(c),reports:reportStatus(c.business),researchOrigins:c.researchOrigins||[],keys,locked,status:{...st}})
  }catch{issues.push(ent.name)}
 }
 const order=[...known.keys()];profiles.sort((a,b)=>order.indexOf(a.business)-order.indexOf(b.business));return {profiles,issues,stopped:gate.stopped,stopWarning,emergencyPending,autoPaused:hub.automaticPaused(),drafts:!!draftSession,draftMessage,claw:account.state(),free:Math.round(os.freemem()/1073741824*10)/10,total:Math.round(os.totalmem()/1073741824),running:busy.size,capacity:pool.snapshot(),build:versionNumber,freeDisk:diskFree(),protection:safeStorage.isEncryptionAvailable()}
}
const confirm=async(message,detail,ok='Continue')=>(await dialog.showMessageBox(win,{type:'question',buttons:['Cancel',ok],defaultId:0,cancelId:0,message,detail})).response===1
function idle(id){const s=stateFor(id);ensure(!s.watch&&!s.active,'Stop polling and wait for the current job first.')}
const runFile=(file,args,opts={})=>new Promise(resolve=>{
 execFile(file,args,{env:safeEnv(),windowsHide:true,shell:false,timeout:12000,maxBuffer:2400000,...opts},(err,out)=>resolve(err?null:out.trim()))
})
function editorPath(){
 const dirs=[process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'Programs'),process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean)
 return dirs.map(d=>path.join(d,'Microsoft VS Code','Code.exe')).find(p=>fs.existsSync(p))
}
// A real isolated worker receives a fixed local test assignment. No real
// portfolio, provider, credentials, or external tools are connected here.
async function workerCheck(draft=false){
 let dir
 try{
  dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'fh-test-')))
  const business='diagnostic',mode=draft?'--once':'--check'
  const role={name:'Offline test',tools:[],format:'Chat Completions',model:MODEL,secret:KEY,endpoint:'https://apiclaw.biz/chat/completions'}
  const job={...role,agent:role.name,id:require('node:crypto').randomUUID(),business,action:'model',params:{},brief:'Synthetic check',attachments:[]}
  fs.writeFileSync(cfg(dir),JSON.stringify({business,agents:[role],notifications:[]}),{flag:'wx',mode:0o600})
  // Exercise the same Node permission flags and receipt folder as normal jobs.
  const scope=safety.resources(dir,{business,agents:[role]},draft?job:undefined,dir)
  return await new Promise(resolve=>{
   const child=launchWorker(node,path.join(worker,'desktop-child.mjs'),mode,dir,safeEnv(),scope)
   let ping=false,claimed=false,responded=false,done=false,failed=false
   const timer=setTimeout(()=>{failed=true;child.kill()},18000)
   child.once('error',()=>{failed=true})
   child.on('message',msg=>{
    if(!bridgeOK(msg,business,mode)){failed=true;child.kill();return}
    let data={ok:true}
    if(!ping&&msg.op==='ping')ping=true
    else if(draft&&ping&&!claimed&&msg.op==='next'){claimed=true;data={job}}
    else if(claimed&&!done&&msg.extra.job===job.id&&msg.op==='check'){data={ok:true}}
    else if(claimed&&!responded&&msg.extra.job===job.id&&msg.op==='claw'&&msg.extra.agent===role.name){responded=true;data={text:'Offline result'}}
    else if(responded&&!done&&msg.op==='finish'&&msg.extra.job===job.id&&!msg.extra.blocked&&msg.extra.report==='Offline result')done=true
    else{failed=true;child.kill();return}
    if(child.connected)child.send({id:msg.id,data},err=>{if(err)failed=true})
   })
   child.once('close',code=>{clearTimeout(timer);resolve(!failed&&ping&&code===0&&(!draft||done))})
  })
 }catch{return false}
 finally{if(dir)try{fs.rmSync(dir,{recursive:true,force:true})}catch{}}
}
async function diagnostics(){
 const [workerReady,draftReady,version,git,docker,smoke]=await Promise.all([workerCheck(),workerCheck(true),runFile(node,['--version']),runFile('git',['--version']),runFile('docker',['info','--format','{{.OSType}}']),runFile(node,[path.join(worker,'self-check.mjs')],{timeout:22000})])
 const edge=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean).some(d=>fs.existsSync(path.join(d,'Microsoft','Edge','Application','msedge.exe')))
 lastSystem={ipc:workerReady&&draftReady,git:!!git,docker:docker==='linux',edge}
 const free=diskFree()
 return [
 ['Windows x64',process.platform==='win32'&&process.arch==='x64',os.type()+' '+os.release()+' · '+os.arch()],
 ['Local runtime',!!version,version||'Reinstall the desktop app'],
 ['Worker connection',workerReady,workerReady?'Worker started and connected offline.':'Local worker did not connect. Check runtime access and the app installation.'],
  ['Offline draft',draftReady,draftReady?'Test assignment completed offline. No API request.':'Test assignment failed. Check the local worker files.'],
  ['Worker & APIClaw format',smoke==='PASS',smoke==='PASS'?'Offline simulation passed. No API charge.':'Worker self-test failed'],
 ['Private key storage',safeStorage.isEncryptionAvailable(),'Windows user account encryption'],
 ['Microsoft Edge',edge,edge?'Available for browser tasks':'Install Edge for browser tasks'],
 ['Git',!!git,git||'Install Git for Windows for coding'],
 ['Linux containers',docker==='linux',docker==='linux'?'Docker engine responded':'Start Docker Desktop with the WSL 2 engine'],
 ['VS Code',!!editorPath(),editorPath()?'Installed':'Optional. Staged diffs are also available here'],
 ['Local storage',free!==null&&free>=20,free===null?'Free disk space unavailable':free+' GB free on the data drive'],
 ['Memory',os.freemem()>=4*1073741824,(os.freemem()/1073741824).toFixed(1)+' GB available of '+Math.round(os.totalmem()/1073741824)+' GB. Prefer 4 GB free for heavy work.']
 ]
}
const reviewRoot=(dir,id)=>path.join(dir,'.founder-'+id,'reviews')
function reviews(id,dir){
 const base=reviewRoot(dir,id)
 if(!fs.existsSync(base))return []
 return fs.readdirSync(base,{withFileTypes:true}).filter(d=>d.isDirectory()&&codeRx.test(d.name)).flatMap(d=>{
  try{
   const f=path.join(base,d.name,'review.json')
   const r=JSON.parse(fs.readFileSync(f,'utf8'))
   if(r.job!==d.name||r.business!==id)return []
   return [{job:r.job,sha:r.sha,repo:r.repo,agent:r.agent,time:fs.statSync(f).mtimeMs}]
  }catch{return []}
 }).sort((a,b)=>b.time-a.time)
}
async function hubPost(op,extra,c,keys,draftOnly=false,expected){
 const names=Object.keys(keys).filter(k=>k!==KEY)
 const state=op==='next'?account.state():null
 if(state?.saved)names.push(KEY)
 const response=await hub.work(c.business,op,extra,names,state?.reason||'',draftOnly,(name,tools)=>{
  try{return accessReport(c,name,tools,Object.keys(getKeys(directory(c.business))))}
  catch{return 'Tool settings unavailable. Check the local profile and Windows key storage.'}
 },expected)
 const data=await response.json()
 ensure(response.ok,data.error||'Unable to read the local queue.')
 if(['finish','next','noticeResult'].includes(op))host.changed()
 return data
}
// Set the latch before any asynchronous work. The transaction that moves
// claims to Blocked is serialized behind any claim that was already in flight.
async function emergency(){
 if(emergencyPending)return 'Already stopping.'
 emergencyPending=true
 stopWarning=''
 try{
  stopListeners()
  try{gate.block()}catch{stopWarning='Could not save stop on disk. Keep this app closed after quitting and check disk permissions.'}
  endDrafts()
  for(const s of devices.values()){s.watch=false;s.stopping=true;s.verified=false}
  const jobs=[...active.values()]
  for(const job of jobs)job.abort.abort()
  const stops=jobs.map(async j=>{
   try{await safety.terminate(j.child)}finally{await safety.cleanupGuest(j.guest)}
  })
  const results=await Promise.allSettled([...stops,hub.pauseAutomatic(true),hub.reconcileInterrupted().then(r=>ensure(r.ok,'Reconciliation required'))])
  if(results.some(r=>r.status==='rejected'))stopWarning+=' Check running processes, Docker and outstanding jobs before resuming.'
  host?.changed()
  return stopWarning||'Emergency stop saved. Inspect external activity before any retry.'
 }finally{emergencyPending=false}
}
function available(){
 ensure(!locked,'Unlock the correct Windows session before starting a task.')
 ensure(!gate.stopped&&!emergencyPending,'Emergency stop is on. Inspect interrupted jobs before unlocking.')
}
async function start(id,mode,session=null){
 const st=stateFor(id)
 const parallel=session?.auto?.run
 ensure(parallel?canShare()&&!reserved.has(parallel):!busy.size,'A conflicting local operation is running. Please wait.')
 available()
 const epoch=gate.epoch
 const {dir,c}=read(id)
 const fingerprint=scopeOf(c,dir,base)
 const automatic=session?.auto,draftOnly=automatic?.run||!!session
 const keys=mode==='--check'||session&&!automatic?{}:getKeys(dir)
 const env=safeEnv(),control={abort:new AbortController(),guest:'',child:null}
 const slot=parallel||id
 if(parallel){reserved.add(slot);env.FOUNDER_EXPECTED_RUN=slot}
 busy.add(slot);active.set(slot,control)
 st.jobs=(st.jobs||0)+1
 st.stopping=false;st.active=true;st.last=mode==='--check'?'Checking connection':'Polling'
 let activeJob=null,modelBusy=false,scope
 let lastError='',name='',done=false,ack=false,ping=false,claimed=false,alertError=false,awaiting=false
 function verifyPass(){
  available()
  ensure(epoch===gate.epoch&&!control.abort.signal.aborted,'Operation stopped.')
  ensure(scopeOf(read(id).c,dir,base)===fingerprint,'Policy or credential changed. Recheck the worker.')
 }
 try{
  const planned=mode==='--check'?undefined:await hub.nextScope(id,draftOnly)
  verifyPass()
  if(parallel&&!planned)return 'Queue changed'
  if(parallel){
   const hold=pool.acquire(capacity.request(c,planned))
   if(hold){await hub.progress(id,slot,'resources');return 'Waiting for capacity'}
  }
  if(planned)ensure(continuity.enough(os.freemem(),diskFree(),planned.action==='model'&&c.agents.find(a=>a.name===planned.agent)?.format==='Ollama'?'Ollama':planned.action),'Resource hold. Free 1.5 GB RAM and 1 GB disk, or 4 GB RAM and 20 GB disk for heavy jobs.')
  scope=safety.resources(dir,c,planned,base)
  control.guest=scope.guest
  const exit=await new Promise((resolve,reject)=>{
   const startError=e=>new InputError(
    e?.code==='ENOENT'?'Local runtime or profile missing. Open System checks and verify Local runtime.':
    ['EPERM','EACCES'].includes(e?.code)?'Windows denied worker access. Check Windows Security and the installation folder.':
    'Worker could not start. Run System checks and verify the local runtime and worker files.'
   )
   let child
   try{child=launchWorker(node,path.join(worker,'desktop-child.mjs'),mode,dir,env,scope);control.child=child}
   catch(e){throw e instanceof InputError?e:startError(e)}
   child.on('error',e=>reject(startError(e)))
   child.on('close',code=>resolve(code))
   child.on('message',async msg=>{
    try{
     verifyPass()
     ensure(bridgeOK(msg,id,mode),'Worker scope rejected.')
     if(parallel&&['file','check','finish','claw'].includes(msg.op))ensure(msg.extra.job===parallel,'Unrelated parallel job.')
     if(msg.op==='file'||msg.op==='check')ensure(activeJob&&msg.extra.job===activeJob.id,'Job scope mismatch.')
     if(msg.op==='claw'){
      ensure(awaiting&&activeJob&&!modelBusy,'No authorized model turn.')
      checkScope(activeJob,c,msg.extra)
      modelBusy=true
      let reply
      try{
       await hubPost('check',{job:activeJob.id,reserveModel:true},c,keys)
       if(msg.extra.agent!==activeJob.agent)await hub.progress(id,activeJob.id,'reviewer')
       verifyPass()
       reply={text:await account.send(msg.extra.model,msg.extra.content,control.abort.signal,!!parallel)}
      }catch(e){
       reply={problem:e instanceof InputError?e.message:'APIClaw could not complete the request.'}
       st.watch=false
       if(session&&!automatic&&draftSession===session)endDrafts(reply.problem)
      }finally{modelBusy=false}
      if(child.connected)child.send({id:msg.id,data:reply},()=>{})
      return
     }
     if(msg.op==='check'){
      if(control.owned){
       if(!control.held)control.handoff=(control.handoff||0)+1
       control.held=true
       while(control.owned){verifyPass();await new Promise(r=>setTimeout(r,150))}
       control.held=false
      }
      const reserveModel=msg.extra.phase==='model'&&msg.extra.externalModel===true
      msg.extra={...msg.extra,reserveModel}
     }
     if(msg.op==='finish'){
      ensure(!modelBusy,'A model request is still active.')
      if(activeJob&&msg.extra.job===activeJob.id)await hub.progress(id,activeJob.id,'saving')
     }
     if(session&&msg.op==='notice'){child.send({id:msg.id,data:{notice:null}},()=>{});return}
     if(session&&!automatic&&msg.op==='next'&&draftSession!==session){child.send({id:msg.id,data:{job:null}},()=>{});return}
     if(msg.op==='next'&&mode==='--once'&&st.watch===false&&st.stopping){child.send({id:msg.id,data:{job:null}},()=>{});return}
     if(msg.op==='next'){ensure(!claimed,'One claim per pass.');claimed=true}
     const data=await hubPost(msg.op,msg.extra,c,keys,draftOnly,planned?.id||'')
     verifyPass()
     if(data.notice)data.credentials=safety.credentials(c,keys,null,data.notice)
     if(activeJob&&msg.op==='file')await hub.progress(id,activeJob.id,'files')
     if(activeJob&&msg.op==='check'&&msg.extra.job===activeJob.id){
      if(activeJob.action==='computer')data.handoff=control.handoff||0
      const phase=msg.extra.phase
      if(['model','response','working','testing','editing','research','reviewing','saving','reviewer'].includes(phase))await hub.progress(id,activeJob.id,phase)
     }
     if(msg.op==='ping'){ping=true;name=String(data.name||id).slice(0,95);st.name=name;st.verified=true;st.paused=!!data.paused}
     if(msg.op==='next'&&data.job){
      activeJob=data.job;if(activeJob.action==='computer')Object.assign(control,{business:id,agent:activeJob.agent,job:activeJob.id});st.last='Working · '+String(data.job.action).slice(0,30);awaiting=true
      data.credentials=safety.credentials(c,keys,activeJob)
     }
     if(msg.op==='finish'&&data.ok){
      if(activeJob&&activeJob.id===msg.extra.job){
       const ok=!(data.blocked??msg.extra.blocked)
       proof.note(c,activeJob.agent,activeJob.action,fingerprint,ok,activeJob.params?.kind==='plan'||activeJob.params?.engine==='openhuman'?'plan':undefined)
       if(activeJob.action==='code'&&activeJob.reviewer)proof.note(c,activeJob.reviewer.agent,'review',fingerprint,ok)
      }
      activeJob=null;done=true;ack=!!(data.blocked??msg.extra.blocked);awaiting=false}
     if(msg.op==='noticeResult'&&!msg.extra.ok)alertError=true
     verifyPass()
     if(child.connected)child.send({id:msg.id,data},()=>{})
    }catch(e){lastError=e instanceof InputError?e.message:'Worker transport failed.';if(child.connected)child.send({id:msg.id,error:true},()=>{})}
   })
  })
  ensure(ping,lastError||'Worker did not connect. Run System checks and inspect this business’s local profile.')
  ensure(exit===0&&!lastError&&!awaiting,lastError||'Worker disconnected. Review the pending task and Decisions before retrying.')
  st.last=done?(ack?'Blocked · open Decisions':'Submitted · open Decisions'):alertError?'Check alert delivery':st.paused?'Paused in Hub':mode==='--check'?'Connected':'No ready jobs'
  // A Windows notification error must never turn a saved result into a failure.
  if(done)try{if(Notification.isSupported())new Notification({title:'Founder Hub',body:st.last}).show()}catch{}
  return st.last
 }catch(e){
  if(activeJob)proof.note(c,activeJob.agent,activeJob.action,fingerprint,false)
  if(activeJob)await hub.progress(id,activeJob.id,'interrupted').catch(()=>{})
  if(mode==='--once')await hub.reconcileInterrupted(id,parallel||undefined,held).then(()=>host.changed()).catch(()=>{stopWarning='Check interrupted jobs before restarting.'})
  st.watch=false;st.verified=false;st.last=e instanceof InputError?e.message:'Worker stopped. Check Dashboard.';throw new InputError(st.last)}
 finally{
  if(scope?.dispose)try{scope.dispose()}catch{st.last+=' · Check temporary files.'}
  st.jobs=Math.max(0,st.jobs-1);st.active=st.jobs>0;st.when=Date.now();st.next=Date.now()+30000
  if(parallel){pool.release(slot);reserved.delete(slot);autoNext=0}
  busy.delete(slot);active.delete(slot)
 }
}
// One shared local queue. The SQLite claim rechecks eligibility even if a
// different worker, pause or cancellation changed it since the last scan.
async function runDraftTurn(session){
 try{
  const status=account.state()
  if(status.reason){endDrafts(status.reason);return}
  if(Date.now()<session.next)return
  session.next=Date.now()+10000
  const ready=await hub.draftBusinesses()
  if(!ready.length||session!==draftSession)return
  const order=[...known.keys()]
  const index=order.indexOf(session.last)+1
  const id=[...order.slice(index),...order.slice(0,index)].find(s=>ready.includes(s))
  await refresh()
  if(!id||session!==draftSession)return
  session.last=id
  const s=stateFor(id)
  s.stopping=false
  await start(id,'--once',session)
  session.next=Date.now()+1250
 }catch(e){
  if(session===draftSession)endDrafts(e instanceof InputError?e.message:'Draft polling stopped. Check local workers.')
 }
}
// Automatic jobs have a fixed, owner-authorized run id. The SQLite claim
// rechecks that id, readiness, scope and pause state. No tool or notification
// job may be taken in this mode. A failed claim has never sent a model call.
let lastAuto='',seenChange=-1,autoNext=0
const cooldown=new Map()
// Per-business vault errors must never prevent a different company's turn.
function connectionHold(id,secrets,search){
 try{
  if(secrets.includes(KEY)){
   const status=account.state()
   if(status.reason)return !status.saved?'missing_key':status.left<1?'quota':'cooldown'
  }
  const local=secrets.filter(x=>x&&x!==KEY)
  if(search||local.length){
   const keys=getKeys(directory(id))
   return missingCredential(keys,local,search)
  }
  return ''
 }catch{return 'vault'}
}
async function inspectQueued(id,run){
 try{
  if(gate.stopped||emergencyPending)return 'stopped'
  if(locked)return 'locked'
  if(host.importing()||maintenance?.busy())return 'busy'
  const state=await hub.queueStatus(id,run)
  if(state.code)return state.code
  const {c}=read(id)
  const role=c.agents.find(x=>x.name===state.agent)
  if(!role||state.action!=='model'&&!role.tools.includes(state.action))return 'policy'
  if(state.core&&(!c.openhuman?.enabled||!role.tools.includes('openhuman')))return 'core'
  if(state.delegate&&!c.openhuman?.allowDelegate)return 'delegation'
  const reason=connectionHold(id,state.secrets,state.search)
  if(reason)return reason
  if(reserved.has(run))return 'active'
  if(busy.size&&(!state.automatic||!canShare()))return 'busy'
  if(state.automatic){
   const planned=await hub.nextScope(id,run)
   if(!planned)return 'assignment'
   const hold=pool.canStart(capacity.request(c,planned))
   if(hold)return hold
  }
  const action=state.action==='model'&&role.format==='Ollama'?'Ollama':state.action
  const minimum=capacity.minimum(action,os.freemem()/1073741824,diskFree())
  if(minimum)return minimum
  return state.automatic?'automatic':'manual'
 }catch{return 'policy'}
}
async function autoTurn(){
 if(gate.stopped||host.importing()||hub.automaticPaused()||exiting)return false
 if(seenChange===hub.changes()&&Date.now()<autoNext)return false
 // A reporting fault must not starve other businesses of their next claim.
 try{
  if(await hub.captureBriefing()){
   host.changed()
   try{if(Notification.isSupported())new Notification({title:'Founder Hub',body:'Your daily portfolio briefing is ready in Operations.'}).show()}catch{}
  }
 }catch{stopWarning='Daily briefing unavailable. Check local storage.'}
 if(await hub.advanceMissions())host.changed()
 seenChange=hub.changes()
 autoNext=Date.now()+12000
 const entries=await hub.automaticQueue()
 if(!entries.length){cooldown.clear();return false}
 const order=continuity.rotate([...known.keys()],lastAuto)
 // One candidate per business per pass before taking a second from any one.
 const queues=order.map(id=>entries.filter(x=>x.business===id&&!reserved.has(x.run)))
 let launched=false
 await refresh()
 for(let i=0;queues.some(q=>q.length>i);i++)for(const q of queues){
  const j=q[i]
  if(!j||cooldown.get(j.run)>Date.now())continue
  const id=j.business
  const ready=await inspectQueued(id,j.run)
  if(ready!=='automatic'){
   const phase=['missing_key','search_key','tavily_key','serper_key','reach_key'].includes(ready)?'missing_key':
    ['device_limit','business_limit','role_limit','task_limit','quota'].includes(ready)?'quota':
    ['authorization','policy','file_type','core','vault'].includes(ready)?'policy':
    capacity.isHold(ready)?'resources':ready==='cooldown'?'cooldown':''
   if(phase)await hub.progress(id,j.run,phase)
   continue
  }
  if(quitRequested||exiting||locked||gate.stopped||!canShare()||host.importing()||hub.automaticPaused())return launched
  await hub.progress(id,j.run,'connecting')
  if(quitRequested||exiting||gate.stopped||locked||hub.automaticPaused())return launched
  lastAuto=id;launched=true
  void start(id,'--once',{auto:j}).then(()=>cooldown.delete(j.run)).catch(async()=>{
   if(!exiting&&(await hub.automaticQueue()).some(x=>x.run===j.run)){
    cooldown.set(j.run,Date.now()+60000)
    await hub.progress(id,j.run,'startup_failed')
   }
  }).catch(()=>{})
 }
 for(const key of cooldown.keys())if(!entries.some(j=>j.run===key))cooldown.delete(key)
 return launched
}
async function pump(){
 if(quitRequested||locked||maintenance?.busy()||gate.stopped||!canShare()||tick||exiting)return
 tick=true
 try{if(await autoTurn())return}
 catch{autoNext=Date.now()+15000}
 finally{tick=false}
 if(quitRequested||busy.size)return
 if(draftSession){
  tick=true
  try{await runDraftTurn(draftSession)}finally{tick=false}
  return
 }
 const item=[...devices.entries()].filter(([,s])=>s.watch&&s.next<=Date.now()).sort((a,b)=>a[1].next-b[1].next)[0]
 if(!item)return
 tick=true
 try{await refresh();if(item[1].watch&&item[1].verified)await start(item[0],'--once')}catch(e){item[1].watch=false;item[1].last=e instanceof InputError?e.message:'Worker failed. Check Dashboard.'}finally{tick=false}
}
async function command(op,p={}){
 const {id}=p
 if(op==='state'){await refresh();return {...list(),nightly:maintenance?.status(),trayLogin:fs.existsSync(trayFlag),feed:fs.existsSync(feedFlag)}}
 if(op==='team'){
  if(teamServer){teamServer.close();teamServer.closeAllConnections();teamServer=null;return 'Team portal stopped'}
  available()
  const choice=await dialog.showOpenDialog(win,{title:'Choose a trusted private team configuration',properties:['openFile'],filters:[{name:'JSON',extensions:['json']}]})
  if(choice.canceled)return 'Cancelled'
  const file=choice.filePaths[0]
  const cfg=JSON.parse(fs.readFileSync(file,'utf8'))
  if(!await confirm('Open the private team dashboard?',String(cfg.host)+':'+cfg.port+(cfg.webPush?'\nOpted-in enrolled devices may send generic background alerts through their browser push provider. Provider terms apply.':'')+'\nEnrolled devices can read assigned company task details and results. Operators can assign work, accept human results and pause new jobs. Only use a protected device file and private network.','Start team dashboard'))return 'Cancelled'
  available()
  const s=require('./team.cjs').team(cfg,{ready:()=>teamServer===s&&!locked&&!gate.stopped&&!exiting&&!host.importing(),view:hub.teamView,change:async(u,p)=>{const v=await hub.teamChange(u,p);if(v.ok)host.changed();return v}})
  await new Promise((ok,fail)=>s.once('error',fail).listen(cfg.port,cfg.host,ok))
  if(teamServer||locked||gate.stopped){s.close();return 'Portal stopped'}
  teamServer=s
  return 'Private team dashboard at https://'+cfg.host+':'+cfg.port
 }
 if(op==='webhook'||op==='inbox'||op==='reply'){
  ensure(known.has(id),'Choose a business first')
  const service=require('./conversations.cjs')
  const keys=()=>getKeys(directory(id))
  if(op==='inbox')return {port:hooks.get(id)?.address()?.port,items:await hub.conversation(id)}
  if(op==='webhook'&&hooks.has(id)){
   const s=hooks.get(id);s.close();s.closeAllConnections();hooks.delete(id);return 'Message listener off'
  }
  available()
  if(op==='webhook'){
   if(!await confirm('Listen for signed events for '+known.get(id)+'?','Only use a trusted HTTPS relay to 127.0.0.1:'+p.port+'. Messages from configured chats are stored locally. No automatic replies.','Start listening'))return 'Cancelled'
   const s=await service.listen({port:p.port,keys,save:async item=>{
    available()
    if(!hooks.has(id))return false
    const saved=await hub.chatWrite(id,'incoming',item)
    host.changed()
    return saved.ok
   }})
   if(gate.stopped||locked||hooks.has(id)){s.close();return 'Listener stopped'}
   hooks.set(id,s);return 'Listening on 127.0.0.1:'+p.port
  }
  const item=(await hub.conversation(id)).find(m=>m.id===p.item)
  ensure(item&&!item.status&&typeof p.text==='string'&&p.text.trim()&&p.text.length<=2800,'Check the reply or prior attempt')
  const text=p.text.trim()
  if(!await confirm('Send via '+item.channel+' for '+known.get(id)+'?',item.recipient+'\n'+text+'\nProvider charges may apply.','Send once'))return 'Cancelled'
  available()
  const saved=await hub.chatWrite(id,'replyState',{id:item.id,text,status:'Reserved'})
  ensure(saved.ok,'Check the earlier attempt')
  let status='Uncertain',receipt
  try{available();receipt=await service.reply(item,text,keys());status='Sent'}catch{}
  await hub.chatWrite(id,'replyState',{id:item.id,status,receipt})
  host.changed()
  return status==='Sent'?'Provider accepted the reply':'Check the provider. No automatic retry.'
 }
 if(op==='googleLink'||op==='googleForget'){
  const {source,resource}=p,key=reportFile(id,source)
  ensure(known.has(id),'Choose a business.')
  if(op==='googleForget'){
   if(!await confirm('Remove '+source+' for '+known.get(id)+'?','Stop this schedule and delete its local grant. You can also revoke access in your Google account.','Disconnect'))return 'Cancelled'
   reportWork.get(key)?.abort()
   fs.rmSync(key,{force:true})
   return 'Removed the local grant.'
  }
  google.validateResource(source,resource)
  ensure(!reportWork.has(key)&&safeStorage.isEncryptionAvailable(),'Wait for the current read or unlock the Windows vault.')
  const controller=new AbortController(),guard=()=>reportGuard(id,controller)
  reportWork.set(key,controller)
  try{
   guard()
   if(!await confirm('Connect '+source+' for '+known.get(id)+'?',resource+'\nSelect your Google Desktop client JSON, then grant read-only access in the browser. Save an encrypted refresh token on this PC. Read one day of totals daily for 30 days, with a three-day reporting delay. Provider quotas or charges may apply. Replaces this service’s previous schedule.','Choose client file'))return 'Cancelled'
   const result=await dialog.showOpenDialog(win,{title:'Desktop OAuth client JSON',properties:['openFile'],filters:[{name:'Google client',extensions:['json']}]})
   if(result.canceled)return 'Cancelled'
   const file=result.filePaths[0],st=fs.lstatSync(file)
   ensure(st.isFile()&&st.size<16384,'Choose a small desktop client file.')
   const client=JSON.parse(fs.readFileSync(file,'utf8')).installed
   const grant=await google.connect({client,source,resource,business:id,open:url=>shell.openExternal(url),signal:controller.signal,guard})
   guard();saveReport(grant)
   return 'Consent saved. The first successful import will appear under Operations.'
  }finally{reportWork.delete(key)}
 }
 if(op==='totals'){
  available()
  ensure(known.has(id)&&typeof p.resource==='string'&&!/[\r\n]/.test(p.resource),'Choose a business and resource.')
  if(!await confirm('Read Google totals for '+known.get(id)+'?',p.source+' · '+p.resource+'\n'+p.start+' to '+p.end+'\nUse the saved read-only access token. Store the latest totals in this business.','Read totals'))return 'Cancelled'
  const data=await require('./google-read.cjs').totals(p,getKeys(directory(id)))
  available()
  const result=await hub.recordTotals(id,data)
  ensure(result.ok,'Could not store this report.')
  host.changed();return 'Updated totals under Operations.'
 }
 if(op==='studio'){
  const {c}=read(id)
  require('./studio-host.cjs').open({active,id,name:known.get(id),win,available,image:c.desktop?.enabled?c.desktop.imageId:'',safeEnv})
  return
 }
 if(op==='nightly'){
  if(p.disable){maintenance.configure(null);return 'Schedule disabled. Existing backups retained.'}
  ensure(typeof p.pass==='string'&&p.pass.trim().length>=12&&p.pass.length<=256,'Choose a strong backup passphrase.')
  const selection=await dialog.showOpenDialog(win,{title:'Select a private backup folder on a second drive',properties:['openDirectory']})
  if(selection.canceled)return 'Cancelled'
  try{maintenance.configure(selection.filePaths[0],p.pass)}catch{throw new InputError('Use another drive with a dedicated existing folder and Windows credential protection.')}
  void heartbeat();return 'Nightly backup enabled. Store the passphrase separately.'
 }
 if(op==='reviewFeed'){
  if(fs.existsSync(feedFlag)){
   fs.rmSync(feedFlag,{force:true});fs.rmSync(feedFile,{force:true});return 'Private snapshots disabled.'
  }
  if(!await confirm('Enable private review snapshots?','Task titles and status for all pending decisions will be written to a local file every minute. No server starts. Optional review-notes files add advisory comments only. Protect both folders.','Enable snapshots'))return
  const share=await confirm('Include weekly financial totals in private snapshots?','This adds revenue, expenses, refunds, traffic, experiment status and file, role and team counts to the local snapshot for every business. Only explicitly enrolled reviewers can request these totals. Cancel keeps the original title-only mode.','Include totals')
  atomic(feedFlag,share?'with-totals':'yes');await heartbeat();return 'Snapshot ready. See the private review guide.'
 }
 if(op==='emergency')return emergency()
 if(op==='unlock'){
  const epoch=gate.epoch
  ensure(gate.stopped&&!emergencyPending&&!hasRunning()&&!account.state().inflight,'Wait for active work to stop.')
  if(!await confirm('Unlock local workers?','Check any interrupted mail, PR or deployment at the provider first. Automatic starts remain paused. Manual workers must be started separately.','Unlock workers'))return
  await hub.pauseAutomatic(true)
  ensure(epoch===gate.epoch&&!emergencyPending,'Stop state changed.')
  gate.resume();stopWarning=''
  return 'Unlocked. Automatic starts remain paused.'
 }
 if(op==='businessPause'){
  ensure(known.has(id)&&typeof p.paused==='boolean','Select a business and pause state.')
  if(!p.paused){
   available()
   if(!await confirm('Resume '+known.get(id)+'?','Eligible assignments can start when automation is enabled.','Resume business'))return
   available()
  }
  stateFor(id).watch=false
  await hub.holdBusiness(id,p.paused)
  host.changed()
  return p.paused?'New claims paused. Use Stop all to interrupt active work.':'Business queue resumed.'
 }
 if(op==='pauseAuto'){
  if(!p.paused)available()
  ensure(typeof p.paused==='boolean','Choose pause or resume.')
  if(!p.paused&&!await confirm('Resume automatic drafts and approved searches?','Pending and future assignments marked for automatic start can use the approved search provider or their configured model and selected files.','Resume'))return
  if(!p.paused)available()
  await hub.pauseAutomatic(p.paused);autoNext=0;host.changed()
  return p.paused?'Automatic starts paused. Active work will finish.':'Automatic starts resumed.'
 }
 if(['modelLab','clawSave','clawLimit','saveKey','clawForget','forget'].includes(op))autoNext=0
 if(op==='hub'){host.dashboard();return}
 if(op==='draftStop'){endDrafts();return 'Draft polling stopped. Any active job will finish.'}
 if(op==='draftStart'){
  const ready=()=>{
   available()
   ensure(!hasRunning()&&!host.importing()&&!tick,'Stop other workers first.')
   const reason=account.state().reason
   ensure(!reason,reason)
  }
  ready()
  if(!await confirm('Run APIClaw drafts across all local businesses?','Processes current and future authorized Ask model tasks while this app runs. Task context, agent memory and selected attachments go to APIClaw and use your shared daily allowance. No other tools or message delivery run in this mode. Stop from Workers or the tray.','Start drafts'))return
  ready()
  draftSession={last:'',next:0};draftMessage=''
  void pump()
  return 'Watching for APIClaw drafts on this PC.'
 }
 if(['check','run','saveKey','forget'].includes(op))ensure(!draftSession,'Stop all-business drafts first.')
 if(['clawSave','clawForget','clawLimit','clawTest'].includes(op)){
  const idleAll=()=>ensure(!hasRunning()&&!account.state().inflight&&!host.importing(),'Stop workers and wait for the current operation first.')
  idleAll()
  if(op==='clawLimit'){account.setLimit(p.cap);return 'Daily limit saved for all businesses.'}
  if(op==='clawSave'){
   if(!await confirm('Use this APIClaw key across all businesses?','Only roles configured for APIClaw can request model calls with it. Their task context, memory and selected files can go to apiclaw.biz when you run a job.','Save for all'))return
   idleAll();account.save(p.value)
   return 'APIClaw key saved. No request was sent.'
  }
  if(op==='clawForget'){
   if(!await confirm('Forget the shared APIClaw key?','This removes the local credential for every business. Usage counts stay on this PC.','Forget'))return
   idleAll();account.forget();return 'APIClaw key removed from this PC.'
  }
  if(op==='modelLab'){
   const model=p.model
   ensure(typeof model==='string'&&/^[a-zA-Z0-9_./:-]{1,150}$/.test(model)&&account.state().left>=10,'Check model ID and remaining allowance.')
   if(!await confirm('Run up to ten APIClaw requests?',model+' · Ten synthetic tasks including CSV evidence, a blue square and a test PDF. Uses your shared plan. Check current fees before continuing. No automatic model change.','Run benchmark'))return
   available();idleAll()
   const abort=new AbortController()
   active.set('!test',{abort});busy.add('!test')
   try{
    const result=await require('./model-lab.cjs').lab((content,signal)=>account.send(model,content,signal),abort.signal)
    return {...result,model}
   }finally{busy.delete('!test');active.delete('!test')}
  }
  if(!await confirm('Test APIClaw with one request?','Sends a short test prompt with '+MODEL+'. No business information or files are included. Counts toward the daily limit.','Send test'))return
  available();idleAll();busy.add('!test');const test={abort:new AbortController()};active.set('!test',test)
  try{await account.send(MODEL,'Reply only with OK.',test.abort.signal);return 'APIClaw returned text for '+MODEL+'.'}
  finally{busy.delete('!test');active.delete('!test')}
 }
 if(['backup','verifyBackup','restoreBackup'].includes(op))return host.portable(op,p.pass)
 if(op==='online'){host.signIn();return}
 if(op==='copyOnline')return host.copyOnline()
 if(op==='importFile')return host.importFile()
 if(op==='diagnose')return diagnostics()
 if(op==='shortcut'){
  ensure(process.platform==='win32','Available on Windows.')
  const tray=p.on===true&&p.tray===true
  app.setLoginItemSettings({openAtLogin:p.on===true,path:process.execPath,args:tray?['--fh-tray']:[]})
  if(tray)atomic(trayFlag,'tray')
  else fs.rmSync(trayFlag,{force:true})
  return app.getLoginItemSettings({path:process.execPath,args:tray?['--fh-tray']:[]}).openAtLogin
 }
 if(op==='guide'){
  ensure(['openhuman-guide','Windows-guide','engineering-guide','computer-guide','integrations-guide','worker-guide'].includes(p.guide),'Unknown guide.')
  const err=await shell.openPath(path.join(worker,p.guide+'.txt'));ensure(!err,'Could not open the guide.');return
 }
 if(op==='folder'&&id===undefined){await shell.openPath(home);return}
 if(op==='stop'){if(draftSession)endDrafts();const s=stateFor(id);s.stopping=true;s.watch=false;return s.active?'Stopping after this job':'Stopped polling'}
 ensure(known.has(id),'Select a business in this workspace.')
 const {dir,c}=read(id)
 if(op==='folder'){await shell.openPath(dir);return}
 if(op==='openHumanLink'||op==='openHumanWSL'||op==='openHumanRemove'){
  ensure(!hasRunning()&&!host.importing()&&!tick,'Stop current workers first.')
  const ids=p.all===true?[...known.keys()]:[id]
  const targets=ids.map(key=>{const {dir,c}=read(key);return {key,dir,c,before:scopeOf(c,dir,base)}})
  let connection,archive
  if(op==='openHumanWSL'){
   ensure(process.platform==='win32'&&typeof p.distro==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,49}$/.test(p.distro),'Use the exact name of a trusted WSL 2 distribution.')
   ensure(!p.all||p.delegate!==true,'Enable delegation separately per business.')
   const command=path.join(process.env.SystemRoot,'System32','wsl.exe')
   ensure(fs.existsSync(command),'WSL is unavailable. Use a reviewed native Core instead.')
   const choice=await dialog.showOpenDialog(win,{title:'Choose the official OpenHuman Core 0.64.15 Linux x64 archive',properties:['openFile'],filters:[{name:'Linux x64 Core archive',extensions:['gz']}]})
   if(choice.canceled)return 'Cancelled'
   archive=choice.filePaths[0]
   ensure(fs.lstatSync(archive).isFile()&&fs.statSync(archive).size===156391904,'Wrong file. Choose the exact Linux x64 Core 0.64.15 tar.gz archive.')
   const digest=require('node:crypto').createHash('sha256')
   for await(const bytes of fs.createReadStream(archive))digest.update(bytes)
   ensure(digest.digest('hex')==='f86ae0157b4ed28767c580c443e04027b62fe14e6f3260786f44cd265a242587','The official Core archive checksum does not match. Nothing installed.')
   connection={enabled:true,command,distro:p.distro,sha256:'4788efd57d66ee43ae398c99875a2c84e006691e9fbefab60e5a22c0fb7fefce',allowDelegate:p.delegate===true}
  }
  if(op==='openHumanLink'){
   ensure(typeof p.digest==='string'&&/^[a-f0-9]{64}$/.test(p.digest),'Paste the verified SHA-256 of openhuman-core.exe.')
   ensure(!p.all||p.delegate!==true,'Enable delegation separately per business.')
   const choice=await dialog.showOpenDialog(win,{title:'Choose a reviewed OpenHuman Core executable',properties:['openFile'],filters:[{name:'OpenHuman Core',extensions:['exe']}]})
   if(choice.canceled)return 'Cancelled'
   const exe=choice.filePaths[0]
   ensure(path.isAbsolute(exe)&&path.basename(exe).toLowerCase()==='openhuman-core.exe'&&!/[*,\\r\\n]/.test(exe)&&fs.realpathSync(exe)===exe&&fs.lstatSync(exe).isFile()&&(path.relative(base,exe).startsWith('..'+path.sep)||path.isAbsolute(path.relative(base,exe))),'Choose openhuman-core.exe outside the data folder, without links.')
   const hash=require('node:crypto').createHash('sha256')
   for await(const bytes of fs.createReadStream(exe))hash.update(bytes)
   ensure(hash.digest('hex')===p.digest,'OpenHuman digest mismatch. No settings changed.')
   connection={enabled:true,command:exe,sha256:p.digest,allowDelegate:p.delegate===true}
  }
  const detail=(archive?'Install verified Core 0.64.15 and modules under ~/.founder-hub-core in '+p.distro+' with its standard non-root account. No network download or system configuration change.\n':'')+targets.map(t=>known.get(t.key)).join(', ')+(connection?'\n'+connection.command+'\nSHA-256 '+connection.sha256+'\n'+(connection.allowDelegate?'Specialist delegation can use its own provider and incur costs. Review every prompt.':'Delegation off. Only catalog, specialist guides and explicit SearXNG searches.')+' Each role still needs permission.':'\nSaved workspaces stay on disk. Jobs with changed permissions need fresh authorization.')
  if(!await confirm(connection?'Register OpenHuman Core?':'Disconnect OpenHuman?',detail,connection?'Register':'Disconnect'))return 'Cancelled'
  ensure(!hasRunning()&&!host.importing()&&!tick&&targets.every(x=>scopeOf(read(x.key).c,x.dir,base)===x.before),'Worker or settings changed. Reopen Connections.')
  if(archive){
   ensure(!hasRunning()&&!host.importing()&&!tick&&targets.every(x=>scopeOf(read(x.key).c,x.dir,base)===x.before),'Worker or settings changed. Reopen Connections.')
   const script=fs.readFileSync(path.join(worker,'openhuman-wsl.py'),'utf8')
   const ok=await new Promise(resolve=>{
    const child=execFile(connection.command,['--distribution',connection.distro,'--cd','/','--exec','/usr/bin/python3','-I','-c',script,'install'],{env:safeEnv(),windowsHide:true,shell:false,timeout:120000,maxBuffer:16000},(err,text)=>resolve(!err&&text.trim()==='FH-CORE-READY'))
    const stream=fs.createReadStream(archive)
    stream.on('error',()=>child.kill())
    child.stdin.on('error',()=>stream.destroy())
    child.on('close',()=>stream.destroy())
    stream.pipe(child.stdin)
   })
   ensure(ok,'WSL setup unconfirmed. Check the distribution, standard user, Python 3 and free space. No role enabled.')
   ensure(!hasRunning()&&!host.importing()&&targets.every(x=>scopeOf(read(x.key).c,x.dir,base)===x.before),'Core installed but settings changed. Recheck the business before registering.')
  }
  const saved=[]
  try{
   for(const target of targets){
    const value={...target.c,openhuman:connection}
    atomic(cfg(target.dir),JSON.stringify(value,null,2));saved.push(target)
    const st=stateFor(target.key);st.verified=false;st.watch=false;st.last='OpenHuman changed · Check worker'
   }
  }catch{
   for(const target of saved.reverse())atomic(cfg(target.dir),JSON.stringify(target.c,null,2))
   throw new InputError('OpenHuman settings could not be saved. Recheck local storage.')
  }
  return (connection?'Registered':'Disconnected')+' for '+targets.length+' businesses. Verify role permissions and Check worker.'
 }
 if(op==='setOrigins'){
  idle(id)
  ensure(Array.isArray(p.origins)&&p.origins.length<=64,'Choose up to 64 permitted origins.')
  const origins=[...new Set(p.origins.map(value=>{
   let u
   try{u=new URL(value)}catch{}
   ensure(typeof value==='string'&&u&&u.origin.length<=255&&u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash&&u.hostname.includes('.')&&!u.hostname.endsWith('.local')&&!u.hostname.endsWith('.')&&!require('node:net').isIP(u.hostname),'Use public HTTPS origins, one per line, without paths, passwords or ports.')
   return u.origin
  }))]
  const before=scopeOf(c,dir,base)
  if(!await confirm('Change permitted research pages for '+known.get(id)+'?',origins.length?'Roles with search access may now read these origins.\n'+origins.join('\n'):'Remove all page access and use search snippets only.','Save origins'))return
  idle(id)
  ensure(before===scopeOf(read(id).c,dir,base),'Settings changed. Reload and review the origins.')
  atomic(cfg(dir),JSON.stringify({...c,researchOrigins:origins},null,2))
  const st=stateFor(id)
  st.verified=false;st.watch=false;st.last='Updated page permissions · Check worker'
  return 'Page permissions saved. Check the worker before running a search.'
 }
 if(op==='toolStatus'||op==='searchTest'){
  const role=c.agents.find(a=>a.name===p.role)
  ensure(role,'Choose an agent.')
  const fingerprint=scopeOf(c,dir,base)
  const st=stateFor(id)
  const paused=gate.stopped||st.held||st.stagePaused
  const keys=getKeys(dir)
  if(op==='toolStatus')return proof.rows(c,role,Object.keys(keys),account.state(),lastSystem,fingerprint,paused)
  available()
  ensure(!paused&&role.tools.includes('research')&&keys.FH_KEY_SEARCH,'Allow research and save this business’s Brave key first.')
  ensure(!hasRunning()&&!host.importing(),'Stop current workers first.')
  if(!await confirm('Test Brave Search for '+known.get(id)+'?', 'One search for example.com. Brave may charge for this request under your plan. No model, files, agent memory or other business data will be sent.','Use 1 search'))return
  available()
  await refresh()
  ensure(!hasRunning()&&!host.importing()&&!st.held&&!st.stagePaused&&scopeOf(read(id).c,dir,base)===fingerprint,'Settings or status changed. Check and retry.')
  available()
  const test={abort:new AbortController()}
  active.set(id,test);busy.add(id);st.active=true
  try{
   await testSearch(keys.FH_KEY_SEARCH,test.abort.signal)
   proof.note(c,role.name,'research',fingerprint,true)
   return 'Brave returned a result. Page access is a separate check.'
  }catch(e){
   proof.note(c,role.name,'research',fingerprint,false)
   throw e instanceof InputError?e:new InputError('No confirmed Brave response. Check usage before retrying.')
  }finally{active.delete(id);busy.delete(id);st.active=false}
 }
 if(op==='saveKey'||op==='forget'){
  ensure(![KEY,'FH_WORKER_KEY','FH_SITE_SERVICE_KEY'].includes(p.key),'Local workers need no pairing credentials.')
  idle(id)
  if(op==='forget'&&p.reset){
   if(await confirm('Remove local keys for '+id+'?','Local encryption will be reset. Re-enter credentials to reconnect. This does not revoke remote credentials.','Remove keys')){
    idle(id);fs.rmSync(vault(dir),{force:true});devices.delete(id);return 'Local keys cleared'
   }return
  }
  const keys=getKeys(dir)
  if(op==='forget'){
   ensure(Object.hasOwn(keys,p.key),'Unknown key.')
   if(!await confirm('Forget '+p.key+'?','The key remains active at its provider.','Forget'))return
   delete keys[p.key]
  }else keys[p.key]=keyOK(p.key,p.value)
  idle(id);putKeys(dir,keys);devices.delete(id)
  return op==='saveKey'?'Saved on this PC':'Key removed'
 }
 if(op==='check'){idle(id);await refresh();idle(id);return start(id,'--check')}
 if(op==='run'){
  await refresh();idle(id)
  const loop=p.loop===true, st=stateFor(id)
  ensure(st.verified,'Check the connection first.')
  if(!await confirm(loop?'Start polling '+id+'?':'Check for one authorized job?', 'The worker can run previously authorized actions, send configured alerts, and use paid APIs. Review your local policy first. '+(loop?'It continues in the tray while Windows is awake.':'This checks the queue once.'),loop?'Start worker':'Run once'))return
  await refresh();idle(id);ensure(!draftSession,'Stop all-business drafts first.');ensure(stateFor(id)===st&&st.verified,'Check your worker after editing settings.')
  available();ensure(!st.held&&!st.stagePaused,'This business is paused.')
  if(loop){st.watch=true;st.next=0;void pump();return 'Polling enabled'}
  return start(id,'--once')
 }
 if(op==='reviews')return reviews(id,dir)
 if(op==='diff'||op==='editor'){
  ensure(typeof p.job==='string'&&codeRx.test(p.job)&&reviews(id,dir).some(r=>r.job===p.job),'Select a local review.')
  const out=await runFile(node,[path.join(worker,'review.mjs'),op==='diff'?'diff':'status',p.job],{cwd:dir,timeout:45000})
  ensure(out!==null,'Git or the staged candidate changed. Check the review folder and request a fresh candidate before publishing.')
  const target=path.join(reviewRoot(dir,id),p.job,'project')
  if(op==='diff')return out
  const editor=editorPath()
  ensure(editor,'Install VS Code to open the project here. The built-in diff remains available.')
  if(!await confirm('Open this checkout in VS Code?','Use Restricted Mode. Keep the staged candidate unchanged for PR verification.','Open folder'))return
  const isolated=fs.mkdtempSync(path.join(app.getPath('temp'),'fh-editor-'))
  fs.mkdirSync(path.join(isolated,'User'))
  fs.writeFileSync(path.join(isolated,'User','settings.json'),JSON.stringify({'security.workspace.trust.enabled':true,'security.workspace.trust.startupPrompt':'always','task.allowAutomaticTasks':'off','telemetry.telemetryLevel':'off','git.autoRepositoryDetection':false,'update.mode':'none'}))
  const sub=require('node:child_process').spawn(editor,['--user-data-dir',isolated,'--new-window','--disable-extensions',target],{env:safeEnv(),windowsHide:false,detached:true,stdio:'ignore'})
  await new Promise((ok,fail)=>{sub.once('spawn',ok);sub.once('error',fail)});sub.unref()
  return
 }
 throw new InputError('Unknown command.')
}
ipcMain.handle('fh-command',async(event,op,p)=>{
 try{
  ensure(event.sender===win.webContents&&event.senderFrame===win.webContents.mainFrame&&event.senderFrame.url===page,'Desktop only.')
  const data=await command(op,p)
  if(op==='state')data.startup=process.platform==='win32'&&app.getLoginItemSettings({path:process.execPath,args:data.trayLogin?['--fh-tray']:[]}).openAtLogin
  return {data}
 }catch(err){return {error:err instanceof InputError?err.message:'Unable to complete this operation. Check the local policy and files.'}}
})
