'use strict'
const {createHash}=require('node:crypto')
const site='https://hub.example.invalid'
const QR='FH_KEY_QUICKROUTER'
const endpoints={'Responses':'https://api.quickrouter.ai/v1/responses','Chat Completions':'https://api.quickrouter.ai/v1/chat/completions','Anthropic Messages':'https://api.quickrouter.ai/v1/messages'}
const idRx=/^[a-zA-Z0-9_-]{1,100}$/
const idFor=s=>createHash('sha256').update(s).digest('hex').slice(0,20)
const keyRx=/^FH_(KEY_[A-Z0-9_]{1,80}|WORKER_KEY|SITE_SERVICE_KEY|SLACK_CHANNEL|TELEGRAM_CHAT|WHATSAPP_(TO|TEMPLATE|VERSION|LANGUAGE|PHONE_ID))$/
const codeRx=/^[a-f0-9-]{36}$/
class InputError extends Error {}
const ensure=(v,m)=>{if(!v)throw new InputError(m)}
const clean=(s,n=512)=>typeof s==='string'&&s.length<=n&&!/[\x00-\x1f]/.test(s)
const plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o)
const forbidden=new Set(['__proto__','prototype','constructor'])
function policy(raw){
 ensure(typeof raw==='string'&&Buffer.byteLength(raw)<500000,'Choose a smaller worker.json.')
 let c
 try{c=JSON.parse(raw.replace(/^\uFEFF/,''),(k,v)=>{if(forbidden.has(k))throw Error();return v})}catch{throw new InputError('Check worker.json in the business policy folder. Use valid JSON without forbidden keys.')}
 ensure(plain(c)&&typeof c.business==='string'&&idRx.test(c.business)&&Array.isArray(c.agents)&&c.agents.length>0&&c.agents.length<=250,'Select the business policy downloaded from Team & agents.')
 const names=new Set()
 for(const a of c.agents){
  ensure(plain(a)&&clean(a.name,48)&&a.name.trim()&&!names.has(a.name)&&Array.isArray(a.tools)&&a.tools.every(k=>clean(k,48)),'Check the role names and tool lists.')
  names.add(a.name)
  ensure(clean(a.format,60)&&clean(a.secret||'',96)&&(!a.secret||/^FH_KEY_[A-Z0-9_]+$/.test(a.secret))&&clean(a.endpoint||'',1000)&&clean(a.model||'',300),'Check your model settings. Put only variable names in policies.')
  if(a.secret==='FH_KEY_APICLAW'||String(a.endpoint).toLowerCase().includes('apiclaw.biz')){
   ensure(a.secret==='FH_KEY_APICLAW'&&a.endpoint==='https://apiclaw.biz/chat/completions'&&a.format==='Chat Completions'&&a.model,'Choose the APIClaw preset under Team & agents.')
  }
  if(a.secret===QR||String(a.endpoint).includes('api.quickrouter.ai')){
   ensure(Object.hasOwn(endpoints,a.format)&&a.endpoint===endpoints[a.format]&&a.secret===QR&&a.model,'Use the full QuickRouter endpoint and FH_KEY_QUICKROUTER in Team & agents.')
  }
  if(a.secret)ensure(!/^FH_KEY_(GITHUB|GMAIL|PULL|SEARCH|TAVILY|SERPER|REACH|ANALYTICS|CONSOLE|ADSENSE|GOOGLE_ID|GOOGLE_SECRET|GMAIL_REFRESH|SLACK|SLACK_SIGN|TELEGRAM|TELEGRAM_HOOK|WHATSAPP|WHATSAPP_VERIFY|WHATSAPP_SIGN|MCP_.*|BROWSER_.*|SOCIAL_.*)$/.test(a.secret),'Use a dedicated key for your model.')
 }
 ensure(!Object.values(c.apps||{}).some(a=>a.key===QR||a.key==='FH_KEY_APICLAW'),'Use a dedicated credential for apps.')
 return c
}
function importPolicy(raw,old){
 const src=policy(raw)
 ensure(!old||old.business===src.business,'The business changed.')
 // A download cannot carry a local program, test, adapter, folder, or grants.
 for(const [k,v] of Object.entries(src)){
  if(['business','agents','notifications'].includes(k))continue
  if(k==='desktop'&&!v?.enabled)continue
  ensure(!v||(typeof v==='object'&&Object.keys(v).length===0),'Import a fresh Hub download. Edit local resources in the private policy folder separately.')
 }
 const safe=src.agents.map(({name,tools,endpoint,secret,model,format})=>({name,tools,endpoint,secret,model,format}))
 const notifications=src.notifications||[]
 ensure(Array.isArray(notifications)&&notifications.every(n=>['WhatsApp','Telegram','Slack'].includes(n)),'Check the selected notification channels.')
 const next=old||{business:src.business,desktop:{enabled:false,imageId:'',maxSteps:8},routines:{},adapters:{},mcpServers:{},researchOrigins:[],browserOrigins:[],repositories:{},mailTo:[],workspace:'',workflows:{},apps:{},bloodImage:''}
 const newRoles=safe.map(a=>{
  if(!old)return a
  const prev=old.agents.find(b=>b.name===a.name)
  return {...a,tools:a.tools.filter(k=>prev?.tools.includes(k))}
 })
 return {...next,agents:newRoles,notifications:old?notifications.filter(k=>old.notifications?.includes(k)):notifications}
}
// The renderer gets only fixed reason codes. Never return key names chosen by a profile.
const searchAliases={FH_KEY_SEARCH:'search_key',FH_KEY_SERPER:'serper_key',FH_KEY_TAVILY:'tavily_key',FH_KEY_REACH:'reach_key'}
function missingCredential(keys,required,brave){
 if(brave&&!keys.FH_KEY_SEARCH)return 'search_key'
 for(const key of required)if(!Object.hasOwn(keys,key)||!keys[key])
  return Object.hasOwn(searchAliases,key)?searchAliases[key]:'missing_key'
 return ''
}
// Read only. Report the intersection of dashboard grants and local rules.
// Never return any credential values, URLs, repo names, app aliases or paths.
function accessReport(c,name,dashboardTools,keyNames){
 const role=c.agents.find(a=>a.name===name)
 if(!role)return 'This role was not found in the local policy. Check the worker settings.'
 const has=k=>keyNames.includes(k)
 const allows=v=>Array.isArray(v)&&v.includes(name)
 const any=(m,test)=>Object.values(m||{}).some(v=>v&&typeof v==='object'&&test(v))
 const repo=any(c.repositories,r=>allows(r.agents))
 const gmail=has('FH_KEY_GMAIL_REFRESH')?has('FH_KEY_GOOGLE_ID')&&has('FH_KEY_GOOGLE_SECRET'):has('FH_KEY_GMAIL')
 const flow=k=>any(c.workflows,w=>w.action===k&&has(w.key||'FH_KEY_GITHUB'))
 const enabled=k=>role.tools.includes(k)&&(k==='computer'||dashboardTools.includes(k))
 const rows=[
  ['openhuman','OpenHuman specialists',c.openhuman?.enabled===true,'verified Core under Connections'],
  ['research','Web search',Object.keys(searchAliases).some(has)||enabled('openhuman')&&c.openhuman?.enabled,'a selected provider credential or a running local SearXNG service for a keyless plan'],
  ['browse','Browser',c.browserOrigins?.length,'allowed sites'],
  ['code','Code and tests',repo,'repository for this role'],
  ['review','Independent review',any(c.repositories,r=>allows(r.reviewers)),'reviewer grant on a repository'],
  ['pull','Draft PR',enabled('code')&&repo&&has('FH_KEY_PULL'),'code grant, repository and PR key'],
  ['read','File read',c.workspace,'workspace folder'],
  ['write','File creation',c.workspace,'workspace folder'],
  ['computer','Isolated desktop',c.desktop?.enabled===true&&/^sha256:[a-f0-9]{64}$/.test(c.desktop?.imageId||''),'enabled and pinned desktop image'],
  ['routine','Local commands',any(c.routines,r=>allows(r.agents)),'approved command for this role'],
  ['inbox','Gmail inbox',gmail,'Gmail credentials'],
  ['draft','Gmail drafts',gmail&&c.mailTo?.length,'Gmail credentials and recipients'],
  ['send','Email sending',gmail&&c.mailTo?.length,'Gmail credentials and recipients'],
  ['github','GitHub workflow',flow('github'),'workflow and key'],
  ['aws','AWS deployment',flow('aws'),'deployment workflow and key'],
  ['mcp','MCP tools',any(c.mcpServers,s=>allows(s.agents)&&s.tools?.length),'server and tools for this role'],
  ['app','Connected apps',any(c.apps,a=>allows(a.agents)&&(!a.key||has(a.key))),'app for this role and any required key']
 ]
 const present=[],needs=[],off=[]
 for(const [key,title,found,missing] of rows){
  if(!enabled(key))off.push(title)
  else if(found)present.push(title)
  else needs.push(title+' needs '+missing)
 }
 return ['Tool settings on this PC · configuration only',
  present.length?'Listed in settings, untested · '+present.join(', '):'No tools with matching settings found.',
  ...needs,off.length?'Disabled for this role · '+off.join(', '):'',
  'Model drafts have no tools. Files require explicit selection. Local commands are limited to approved routines.'].filter(Boolean).join('\n')
}
function publicState(c){
 const roles=c.agents.map(a=>({name:a.name,format:a.format,model:a.model,tools:a.tools,variable:a.secret||'',claw:a.secret==='FH_KEY_APICLAW',qr:a.secret===QR}))
 return {business:c.business,roles,openhuman:c.openhuman?.enabled===true?{digest:c.openhuman.sha256,distro:c.openhuman.distro||'',delegate:c.openhuman.allowDelegate===true}:null,repos:Object.keys(c.repositories||{}),origins:(c.researchOrigins||[]).length,web:(c.browserOrigins||[]).length,notifications:c.notifications||[]}
}
function keyOK(name,val){
 ensure(typeof name==='string'&&keyRx.test(name)&&clean(val,8192)&&val.trim().length>0,'Choose a supported key name and enter a value.')
 if(name==='FH_WORKER_KEY')ensure(/^[a-f0-9]{64}$/.test(val.trim()),'Paste the 64-character worker key from this business.')
 return val.trim()
}
function trust(url){
 try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(u.origin===site||['chatgpt.com','auth.openai.com','auth0.openai.com','auth.chatgpt.com','accounts.google.com','login.live.com','login.microsoftonline.com','appleid.apple.com'].includes(u.hostname))}catch{return false}
}
function safeEnv(src=process.env){
 const accept=/^(PATH|WINDIR|APPDATA|LOCALAPPDATA|SystemDrive|SystemRoot|USERPROFILE|HOMEDRIVE|HOMEPATH|HOME|TEMP|TMP|TMPDIR|PATHEXT|COMSPEC|ProgramFiles|ProgramFiles\(x86\)|ProgramW6432|LANG|USER|XDG_RUNTIME_DIR|DOCKER_CONFIG)$/i
 return Object.fromEntries(Object.entries(src).filter(([k])=>accept.test(k)))
}
// Launch the bundled Node runtime, never the Electron executable. Electron's
// fork() wrapper requires RunAsNode even with an explicit execPath. Keep that
// fuse off and use Node's native IPC channel with the existing scoped protocol.
function launchWorker(runtime,entry,mode,dir,env,scope){
 const {spawn}=require('node:child_process')
 const path=require('node:path')
 ensure(path.isAbsolute(runtime)&&path.isAbsolute(entry)&&path.basename(entry)==='desktop-child.mjs','Check the packaged Node runtime and worker path.')
 ensure(mode==='--check'||mode==='--once','Unknown worker operation.')
 ensure(!Object.keys(env).some(k=>/^(?:FH_KEY_APICLAW|NODE_OPTIONS|ELECTRON_RUN_AS_NODE|NODE_CHANNEL_FD)$/i.test(k)),'Unsafe worker environment.')
 const guard=scope?require('./safety.cjs').flags(entry,dir,scope):[]
 if(scope){
  env={...env,TMP:scope.temp,TEMP:scope.temp,TMPDIR:scope.temp}
  if(scope.guest)env.FOUNDER_SESSION=scope.guest
 }
 return spawn(runtime,[...guard,entry,mode],{
  detached:process.platform!=='win32',
  cwd:dir,env,windowsHide:true,shell:false,serialization:'json',
  stdio:['ignore','ignore','ignore','ipc']
 })
}
function bridgeOK(msg,business,mode){
 return plain(msg)&&Number.isSafeInteger(msg.id)&&msg.business===business&&plain(msg.extra)&&!Object.hasOwn(msg.extra,'op')&&!Object.hasOwn(msg.extra,'business')&&(msg.op==='ping'||(mode==='--once'&&['claw','file','check','finish','notice','noticeResult','next'].includes(msg.op)))
}
module.exports={missingCredential,accessReport,site,QR,endpoints,idRx,idFor,keyRx,codeRx,InputError,ensure,policy,importPolicy,publicState,keyOK,trust,safeEnv,bridgeOK,launchWorker}
