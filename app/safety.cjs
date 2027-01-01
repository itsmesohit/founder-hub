'use strict'
// Host-only capability selection. Read the immutable run from SQLite before
// launch and bind the subsequent transaction to that same run id.
const fs=require('node:fs'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const {execFile}=require('node:child_process')
const {ensure,keyOK,safeEnv}=require('./core.cjs')

function stopSwitch(base){
 const file=path.join(base,'STOPPED')
 let stopped=fs.existsSync(file),epoch=0
 return {
  get stopped(){return stopped},
  get epoch(){return epoch},
  block(){
   stopped=true;epoch++
   fs.writeFileSync(file,'Workers stopped. Resume from Founder Hub Local.\n',{mode:0o600,flush:true})
  },
  resume(){
   fs.rmSync(file,{force:true})
   stopped=false;epoch++
  }
 }
}
function credentials(c,keys,job,notice){
 const names=new Set()
 const add=(...args)=>args.filter(Boolean).forEach(k=>names.add(k))
 if(notice){
  if(notice.channel==='Telegram')add('FH_KEY_TELEGRAM','FH_TELEGRAM_CHAT')
  if(notice.channel==='Slack')add('FH_KEY_SLACK','FH_SLACK_CHANNEL')
  if(notice.channel==='WhatsApp')add('FH_KEY_WHATSAPP','FH_WHATSAPP_TO','FH_WHATSAPP_LANGUAGE','FH_WHATSAPP_TEMPLATE','FH_WHATSAPP_PHONE_ID','FH_WHATSAPP_VERSION')
 }else if(job){
  ensure(job.business===c.business,'Wrong worker scope.')
  const role=c.agents.find(a=>a.name===job.agent)
  const {action,params:p}=job
  ensure(role&&(action==='model'||role.tools.includes(action)),'Tool disabled in the local policy.')
  if(job.secret&&job.secret===role.secret)add(job.secret)
  if(job.reviewer?.secret&&job.reviewer.secret===c.agents.find(a=>a.name===job.reviewer.agent&&a.tools.includes('review'))?.secret)add(job.reviewer.secret)
  if(p?.engine!=='openhuman'&&(action==='research'||action==='code'&&p.query&&role.tools.includes('research'))){
   if(action==='research'&&p?.kind==='plan'&&Array.isArray(p.providers)){
    for(const provider of p.providers)if(provider!=='searxng')add(({brave:'FH_KEY_SEARCH',serper:'FH_KEY_SERPER',tavily:'FH_KEY_TAVILY',reach:'FH_KEY_REACH'})[provider])
   }else add('FH_KEY_SEARCH')
  }
  if(action==='browse'&&Object.hasOwn(c.browserProfiles||{},p.profile)){
   const profile=c.browserProfiles[p.profile]
   if(profile?.agents?.includes(job.agent)&&/^FH_KEY_BROWSER_[A-Z0-9_]+$/.test(profile.secret))add(profile.secret)
  }
  if(action==='pull')add('FH_KEY_PULL')
  if(['github','aws'].includes(action))add(c.workflows?.[p.target]?.key||'FH_KEY_GITHUB')
  if(['draft','send','inbox'].includes(action)){
   if(keys.FH_KEY_GMAIL_REFRESH)add('FH_KEY_GOOGLE_ID','FH_KEY_GOOGLE_SECRET','FH_KEY_GMAIL_REFRESH')
   else add('FH_KEY_GMAIL')
  }
  if(action==='app'&&c.apps?.[p.name]?.agents?.includes(job.agent))add(c.apps[p.name].key)
  if(action==='mcp'){
   const entry=c.mcpServers?.[p.server]
   if(entry?.agents?.includes(job.agent)&&entry.tools?.includes(p.tool))
    for(const source of Object.values(entry.secrets||{}))if(/^FH_KEY_MCP_/.test(source))add(source)
  }
 }
 const allowed={}
 for(const name of names){
  if(name==='FH_KEY_APICLAW'||name==='FH_WORKER_KEY'||name==='FH_SITE_SERVICE_KEY'||!Object.hasOwn(keys,name))continue
  allowed[name]=keyOK(name,keys[name])
 }
 return allowed
}
// A marker outside the child-writable state records the identity of one
// disposable job folder. Never infer ownership from a name or age alone.
function identity(dir){
 const s=fs.lstatSync(dir,{bigint:true})
 ensure(s.isDirectory()&&!s.isSymbolicLink()&&fs.realpathSync(dir)===dir,'Unexpected scratch path.')
 return [s.dev,s.ino,s.birthtimeNs].join('/')
}
function dispose(temp,marker){
 if(fs.existsSync(temp)){
  const owner=fs.readFileSync(marker,'utf8')
  ensure(owner===identity(temp),'The temporary directory was replaced.')
  fs.rmSync(temp,{recursive:true,force:true})
 }
 fs.rmSync(marker,{force:true})
}
function sweepScratch(dir,business,at=Date.now()){
 ensure(/^[a-zA-Z0-9_-]{1,100}$/.test(business),'Invalid business')
 identity(dir)
 const state=path.join(dir,'.founder-'+business)
 if(!fs.existsSync(state))return 0
 identity(state)
 let removed=0
 for(const item of fs.readdirSync(dir,{withFileTypes:true})){
  const name=item.name.match(/^\.scratch-(temp-[A-Za-z0-9]{6})$/)?.[1]
  if(!name||!item.isFile())continue
  const marker=path.join(dir,item.name),temp=path.join(state,name)
  const mark=fs.lstatSync(marker)
  if(!mark.isFile()||mark.nlink!==1||mark.size>128||mark.mtimeMs>at-86400000)continue
  if(fs.existsSync(temp)){
   const s=fs.lstatSync(temp)
   if(!s.isDirectory()||s.isSymbolicLink()||s.mtimeMs>at-86400000||fs.readFileSync(marker,'utf8')!==identity(temp))continue
  }
  dispose(temp,marker);removed++
 }
 return removed
}
function resources(dir,c,run,base){
 const action=run?.action,params=run?.params||{},reads=[],writes=[]
 const state=path.join(dir,'.founder-'+c.business)
 for(const p of [dir,path.join(dir,'worker.json'),state]){
  if(fs.existsSync(p))ensure(fs.realpathSync(p)===path.resolve(p)&&!fs.lstatSync(p).isSymbolicLink(),'Unexpected link in worker folder.')
 }
 fs.mkdirSync(state,{recursive:true,mode:0o700})
 const temp=fs.mkdtempSync(path.join(state,'temp-'))
 const marker=path.join(dir,'.scratch-'+path.basename(temp))
 const moduleFile=value=>{
  const file=path.resolve(dir,value)
  ensure(file.endsWith('.mjs')&&fs.existsSync(file)&&fs.statSync(file).isFile()&&fs.realpathSync(file)===file,'Use one reviewed module on a direct path.')
  if(path.dirname(file)===dir)reads.push(file)
  else add(file)
 }
 const add=(p,write=false)=>{
  if(!p)return
  ensure(typeof p==='string'&&path.isAbsolute(p)&&!/[*,\r\n]/.test(p),'Use an absolute resource path without wildcards.')
  const target=path.resolve(p)
  const outside=(a,b)=>{const r=path.relative(a,b);return r==='..'||r.startsWith('..'+path.sep)||path.isAbsolute(r)}
  ensure(outside(base,target)&&outside(target,base)&&fs.existsSync(target)&&fs.realpathSync(target)===target,'Resources must exist outside the app data folder and use direct paths.')
  reads.push(target)
  if(write)writes.push(target)
 }
 try{
  if(['read','write'].includes(action))add(c.workspace,action==='write')
  if(action==='code')add(c.repositories?.[params.project]?.path)
  if(action==='openhuman'||(['research','code'].includes(action)&&params.engine==='openhuman')){
   ensure(c.openhuman?.enabled===true&&c.openhuman.command&&c.agents.some(a=>a.name===run.agent&&a.tools.includes('openhuman')),'Connect OpenHuman and enable it for the assigned role.')
   add(c.openhuman.command)
  }
  if(action==='mcp'&&c.mcpServers?.[params.server]?.command)add(c.mcpServers[params.server].command)
  if(action==='routine'){
   const r=c.routines?.[params.name]
   add(r?.program);add(r?.cwd)
  }
  if(action==='computer'&&params.artifact)add(c.desktop?.exportFolder,true)
  if(action==='app'&&c.apps?.[params.name]?.module)moduleFile(c.apps[params.name].module)
  if(run){
   const role=c.agents.find(a=>a.name===run.agent)
   if(role?.format==='Custom adapter'&&(action==='model'||run.analyse)&&c.adapters?.[role.endpoint])moduleFile(c.adapters[role.endpoint])
  }
  if(['browse','research','code'].includes(action)&&process.platform==='win32'){
   for(const root of [process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean))
    reads.push(path.join(root,'Microsoft','Edge','Application'))
  }
  fs.writeFileSync(marker,identity(temp),{flag:'wx',mode:0o600,flush:true})
  return {state,temp,dispose:()=>dispose(temp,marker),reads,writes,spawn:['openhuman','code','pull','mcp','browse','research','routine','computer'].includes(action),
   guest:['code','pull','computer'].includes(action)||action==='research'&&!!c.bloodImage?randomUUID():''}
 }catch(e){fs.rmSync(temp,{recursive:true,force:true});throw e}
}
function flags(entry,dir,r){
 const read=[path.dirname(entry),path.join(dir,'worker.json'),r.state,...r.reads]
 const write=[r.state,...r.writes]
 ensure(![...read,...write].some(p=>/[*\r\n,]/.test(p)),'Unsupported worker path.')
 return ['--permission',...read.map(p=>'--allow-fs-read='+p),...write.map(p=>'--allow-fs-write='+p),...(r.spawn?['--allow-child-process']:[])]
}
function processCall(file,args){
 return new Promise(resolve=>execFile(file,args,{shell:false,windowsHide:true,env:safeEnv(),timeout:8000,maxBuffer:64000},(err,stdout)=>resolve(err?null:stdout.trim())))
}
async function terminate(child,call=processCall){
 if(!child?.pid||child.exitCode!==null||child.signalCode!==null)return
 if(process.platform==='win32'){
  const result=await call(path.join(process.env.SystemRoot,'System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'])
  if(result===null&&child.exitCode===null&&child.signalCode===null){child.kill();throw Error('Check Windows processes')}
 }else{
  try{process.kill(-child.pid,'SIGKILL')}catch(e){if(e.code!=='ESRCH')throw e}
 }
}
async function cleanupGuest(token,call=processCall){
 if(!token)return
 ensure(/^[a-f0-9-]{36}$/.test(token),'Invalid session.')
 const list=()=>call('docker',['ps','-aq','--no-trunc','--filter','label=founder.session='+token])
 const ids=await list()
 if(ids===null)throw Error('Check Docker')
 if(!ids)return
 for(const id of ids.split(/\s+/)){
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('Unexpected container')
  await call('docker',['rm','-f',id])
 }
 if(await list()!=='')throw Error('Check containers')
}
// A crash can leave a durable report without a matching SQLite commit.
// Recover only text for the active claim. Never interpret a receipt as approval.
function interruptedText(dir,business,run){
 let fd
 try{
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(business)||!/^[a-f0-9-]{32,40}$/.test(run))return ''
  identity(dir)
  const state=path.join(dir,'.founder-'+business)
  identity(state)
  const f=path.join(state,'receipt-'+run+'.json')
  const stat=fs.lstatSync(f)
  if(!stat.isFile()||stat.nlink!==1||stat.size>125000||fs.realpathSync(f)!==f)return ''
  fd=fs.openSync(f,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0))
  const s=fs.fstatSync(fd)
  if(s.dev!==stat.dev||s.ino!==stat.ino||s.size!==stat.size||!s.isFile()||s.nlink!==1)return ''
  const b=Buffer.alloc(s.size)
  if(fs.readSync(fd,b)!==s.size)return ''
  const v=JSON.parse(b.toString('utf8'))
  if(v.job===run&&typeof v.blocked==='boolean'&&typeof v.report==='string'&&v.report.length<=17500)return v.report.trim()
 }catch{}finally{if(fd!==undefined)fs.closeSync(fd)}
 return ''
}
module.exports={interruptedText,sweepScratch,credentials,stopSwitch,resources,flags,terminate,cleanupGuest}
