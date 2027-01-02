'use strict'
const {execFile}=require('node:child_process')
const {join}=require('node:path')
const {pathToFileURL}=require('node:url')
const {randomUUID}=require('node:crypto')
function command(args,env,input,timeout=5000){
 return new Promise((res,rej)=>{
  const child=execFile('docker',args,{timeout,maxBuffer:3999999,encoding:'buffer',env,windowsHide:true},(e,out,err)=>{
   if(e&&(!Number.isInteger(e.code)||!input||e.killed))return rej(Error('Docker unavailable'))
   const output=Buffer.concat([out,err])
   res(input?Buffer.concat([Buffer.from('Exit '+(e?.code??0)+'\n'),output]):output)
  })
  child.stdin.on('error',()=>{});child.stdin.end(input)
 })
}
function action(p){
 if(p.op==='click'&&[p.x,p.y].every(Number.isInteger)&&p.x>=0&&p.x<1280&&p.y>=0&&p.y<800)return ['xdotool','mousemove',String(p.x),String(p.y),'click','1']
 if(p.op==='key'&&['Return','Tab','Escape','BackSpace','ctrl+s','ctrl+c','Up','Down','Left','Right'].includes(p.key))return ['xdotool','key','--clearmodifiers',p.key]
 if(p.op==='type'&&typeof p.text==='string'&&p.text.length<=300&&!/[\x00-\x1f]/.test(p.text))return ['xdotool','type','--clearmodifiers','--',p.text]
 throw Error('Invalid input')
}
// A missing renderer must leave the machine held at its next checkpoint.
const detached=Symbol('detached')
function handoff(c,channel,op){
 if(op==='disconnect'&&c.owned===channel){c.owned=detached;return true}
 if(op==='take'&&(!c.owned||c.owned===detached)&&!c.inputPending){c.owned=channel;return true}
 if(op==='resume'&&c.owned===channel&&!c.inputPending){c.owned='';return true}
 return false
}
// The renderer receives only a disposable token. A capture taken before
// takeover or against a replaced guest cannot authorize input.
function guestFrames(clock=()=>performance.now()){
 let last
 return {
  clear(){last=undefined},
  record(c,channel,container,started,owned){
   const age=clock()-started
   if(age<0||age>=5000||c.abort.signal.aborted)throw Error('Expired capture')
   last={c,channel,container,started,owned,token:randomUUID()}
   return {token:last.token,age:Math.ceil(age)}
  },
  consume(c,channel,container,token){
   const frame=last
   if(!frame||token!==frame.token)return false
   last=undefined
   const age=clock()-frame.started
   return frame.c===c&&frame.channel===channel&&frame.container===container&&frame.owned&&age>=0&&age<5000&&
    c.held&&c.owned===channel&&!c.inputPending&&!c.abort.signal.aborted
  }
 }
}
// Each preview serves only the confirmed buffer to its own temporary window.
// No repository paths, workspace bridges or persistent browser profile.
async function previewWindow(parent,name,show=true){
 const {BrowserWindow}=require('electron')
 const key=randomUUID()
 let markup='',ended=false,win,timer,loading=false
 const server=require('node:http').createServer({maxHeaderSize:4096,requestTimeout:5000},(req,res)=>{
  if(ended||req.headers.host!=='127.0.0.1:'+server.address().port||req.headers['x-fh-preview']!==key||
     req.method!=='GET'||req.url!=='/'){
   res.writeHead(404,{'Connection':'close'});return res.end()
  }
  res.writeHead(200,{
   'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; worker-src 'none'",
   'Referrer-Policy':'no-referrer','X-DNS-Prefetch-Control':'off','Connection':'close'
  })
  res.end(markup)
 })
 const stop=()=>{
  if(ended)return
  ended=true;markup='';clearTimeout(timer)
  parent.removeListener('closed',stop)
  server.close();server.closeAllConnections()
  if(win&&!win.isDestroyed())win.destroy()
 }
 try{
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)})
  if(parent.isDestroyed())throw Error('Studio closed')
  const url='http://127.0.0.1:'+server.address().port+'/'
  win=new BrowserWindow({parent,title:'Local preview · '+name,width:900,height:690,show:false,
   webPreferences:{partition:'preview-'+randomUUID(),sandbox:true,contextIsolation:true,nodeIntegration:false,
    webviewTag:false,webSecurity:true,devTools:false,disableDialogs:true,backgroundThrottling:true}})
  win.removeMenu()
  const wc=win.webContents,s=wc.session
  s.setPermissionCheckHandler(()=>false)
  s.setPermissionRequestHandler((_w,_p,reply)=>reply(false))
  s.on('will-download',e=>e.preventDefault())
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  for(const event of ['will-navigate','will-frame-navigate','will-attach-webview','page-title-updated'])wc.on(event,e=>e.preventDefault())
  s.webRequest.onBeforeRequest((d,reply)=>reply({cancel:!loading||d.webContentsId!==wc.id||d.method!=='GET'||d.resourceType!=='mainFrame'||d.url!==url}))
  s.webRequest.onBeforeSendHeaders((d,reply)=>{
   if(ended||!loading||d.webContentsId!==wc.id||d.url!==url||d.resourceType!=='mainFrame')return reply({cancel:true})
   reply({requestHeaders:{...d.requestHeaders,'X-FH-Preview':key}})
  })
  parent.once('closed',stop)
  win.once('closed',stop)
  win.once('unresponsive',stop)
  wc.once('render-process-gone',stop)
  timer=setTimeout(stop,300000)
  const reload=async text=>{
   if(ended||loading||typeof text!=='string'||text.length>1000000)throw Error('Invalid preview')
   markup=text;loading=true
   try{
    await win.loadURL(url)
    if(ended)throw Error('Preview closed')
    if(show)win.show()
   }catch(error){stop();throw error}
   finally{loading=false;markup=''}
  }
  return {win,stop,reload,live:()=>!ended}
 }catch(error){stop();throw error}
}
// The developer explicitly selects a trusted local application. No profile,
 // session or privileged preload is ever attached to its preview.
function projectOrigin(port){
 if(typeof port!=='string'||!/^[1-9]\d{3,4}$/.test(port)||+port<1024||+port>65535)throw Error('Invalid development port')
 return 'http://127.0.0.1:'+port
}
function allowProject(origin,d){
 try{
  const u=new URL(d.url)
  return u.origin===origin&&u.protocol==='http:'&&!u.username&&!u.password&&
   ['GET','HEAD'].includes(d.method)&&['mainFrame','stylesheet','script','image','font','xhr','other'].includes(d.resourceType)
 }catch{return false}
}
async function projectWindow(parent,port,available,show=true){
 const {BrowserWindow}=require('electron'),origin=projectOrigin(port)
 available()
 const win=new BrowserWindow({parent,width:1000,height:720,show:false,title:'Read-only dev preview · '+origin,
  webPreferences:{partition:'project-'+randomUUID(),sandbox:true,nodeIntegration:false,contextIsolation:true,webSecurity:true,
   disableDialogs:true,devTools:false,webviewTag:false}})
 const wc=win.webContents,s=wc.session
 let ended=false
 const stop=()=>{
  if(ended)return
  ended=true;clearTimeout(timer);parent.removeListener('closed',stop)
  if(!win.isDestroyed())win.destroy()
 }
 const timer=setTimeout(stop,300000)
 const allowed=d=>{
  try{available();return !ended&&d.webContentsId===wc.id&&allowProject(origin,d)}
  catch{return false}
 }
 parent.once('closed',stop);win.once('closed',stop);win.once('unresponsive',stop);wc.once('render-process-gone',stop)
 try{
  win.removeMenu()
  s.setPermissionCheckHandler(()=>false)
  s.setPermissionRequestHandler((_w,_p,reply)=>reply(false))
  s.on('will-download',e=>e.preventDefault())
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  for(const event of ['will-attach-webview','page-title-updated','will-redirect'])wc.on(event,e=>e.preventDefault())
  wc.on('will-navigate',(e,url)=>{if(!allowProject(origin,{url,method:'GET',resourceType:'mainFrame'}))e.preventDefault()})
  s.webRequest.onBeforeRequest((d,reply)=>reply({cancel:!allowed(d)}))
  s.webRequest.onBeforeSendHeaders((d,reply)=>{
   if(!allowed(d))return reply({cancel:true})
   const headers=Object.fromEntries(Object.entries(d.requestHeaders).filter(([k])=>/^(accept|accept-language|user-agent|host|sec-fetch-.+)$/i.test(k)))
   reply({requestHeaders:headers})
  })
  s.webRequest.onHeadersReceived((d,reply)=>{
   if(!allowed(d)||d.statusCode>=300&&d.statusCode<400||d.statusCode===401||d.statusCode===407)return reply({cancel:true})
   const headers=Object.fromEntries(Object.entries(d.responseHeaders||{}).filter(([k])=>!/^(set-cookie2?|refresh|location|link|alt-svc|report-to|nel|content-security-policy-report-only)$/i.test(k)))
   const csp="default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; form-action 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; worker-src 'none'"
   const key=Object.keys(headers).find(k=>k.toLowerCase()==='content-security-policy')||'Content-Security-Policy'
   headers[key]=[...(headers[key]||[]),csp]
   headers['X-DNS-Prefetch-Control']=['off']
   reply({responseHeaders:headers})
  })
  await win.loadURL(origin+'/')
  available()
  if(ended)throw Error('Preview ended')
  if(show)win.show()
  return {win,stop}
 }catch(err){stop();throw err}
}
function open({active,id,name,win,available,image,safeEnv}){
 const {BrowserWindow,ipcMain,dialog}=require('electron')
 const channel='studio-'+randomUUID(),file=join(__dirname,'studio.html')
 const w=new BrowserWindow({parent:win,width:1230,height:850,minWidth:720,minHeight:540,title:'Engineering · '+name,
  webPreferences:{preload:join(__dirname,'studio-preload.cjs'),additionalArguments:['--fh-studio='+channel],partition:channel,sandbox:true,contextIsolation:true,nodeIntegration:false}})
 let project,preview,opening=false
 const frames=guestFrames()
 const contents=w.webContents
 contents.setWindowOpenHandler(()=>({action:'deny'}))
 contents.session.setPermissionRequestHandler((_w,_p,cb)=>cb(false))
 contents.session.setPermissionCheckHandler(()=>false)
 contents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_,cb)=>cb({cancel:true}))
 contents.on('will-navigate',e=>e.preventDefault())
 contents.on('will-frame-navigate',(e)=>{if(!e.isMainFrame&&e.url!=='about:srcdoc'&&e.url!=='about:blank')e.preventDefault()})
 let working=false,stopRequested=false,terminal='',closed=false
 const list=()=>[...active.values()].filter(c=>c.business===id&&c.job&&!c.abort.signal.aborted)
 const call=(args,input,timeout)=>command(args,safeEnv(),input,timeout)
 const cleanup=()=>{if(terminal)void call(['rm','-f',terminal]).catch(()=>{})}
 ipcMain.handle(channel,async(event,p)=>{
  if(closed||event.sender!==contents||event.senderFrame!==contents.mainFrame||event.senderFrame.url!==pathToFileURL(file).href)throw Error('Invalid caller')
  try{
   if(p.op==='info')return {name,guests:list().map(g=>({job:g.job,agent:g.agent,held:g.held&&g.owned===channel,requested:g.owned===channel,disconnected:g.owned===detached,other:!!g.owned&&g.owned!==detached&&g.owned!==channel}))}
   if(p.op==='save'&&typeof p.text==='string'&&p.text.length<=1000000){
    const f=await dialog.showSaveDialog(w,{title:'Export a new copy for review',defaultPath:'review.txt'})
    if(!f.canceled)require('node:fs').writeFileSync(f.filePath,p.text,{flag:'wx',mode:0o600})
    return f.canceled?'Cancelled':'Saved a new copy. Run tests again before a PR.'
   }
   if(p.op==='stopTerminal'&&working){
    stopRequested=true
    if(terminal)await call(['rm','-f',terminal])
    return 'Stop requested'
   }
   if(p.op==='stopPreview'){
    project?.stop();project=undefined;preview?.stop();preview=undefined
    return 'Local preview stopped'
   }
   available()
   if(p.op==='project'){
    const origin=projectOrigin(p.port)
    if(opening)throw Error()
    opening=true
    try{
     const choice=await dialog.showMessageBox(w,{type:'warning',buttons:['Cancel','Open trusted app'],defaultId:0,cancelId:0,
      message:'Preview '+origin+' for five minutes?',detail:'Start your own disposable project first. Its JavaScript can make GET and HEAD requests on this port. Use synthetic data and a same-origin test API. Do not select an administrative service.'})
     if(closed||choice.response!==1)return 'Project preview cancelled'
     available()
     project?.stop()
     project=await projectWindow(w,p.port,available)
     return 'Project preview · '+origin
    }finally{opening=false}
   }
   if(p.op==='preview'){
    if(opening||typeof p.text!=='string'||!p.text.trim()||p.text.length>1000000)throw Error()
    opening=true
    try{
     const choice=await dialog.showMessageBox(w,{type:'warning',buttons:['Cancel','Run this HTML'],defaultId:0,cancelId:0,
      message:'Run inline JavaScript from this buffer?',detail:'Use only trusted, non-sensitive HTML. Opens a separate temporary window on loopback for up to five minutes. External scripts and page requests are restricted. No workspace tools are available.'})
     if(choice.response!==1||closed)return 'Preview cancelled'
     available()
     if(!preview?.live())preview=await previewWindow(w,name)
     if(closed){preview.stop();throw Error()}
     await preview.reload(p.text)
     return 'Preview running · confirm again after edits · closes within five minutes'
    }finally{opening=false}
   }
   if(p.op==='terminal'){
    if(working||!/^sha256:[a-f0-9]{64}$/.test(image)||typeof p.text!=='string'||!p.text.trim()||p.text.length>12000||typeof p.source!=='string'||p.source.length>1000000)throw Error()
    working=true;stopRequested=false
    try{
     if(!/rootless|Docker Desktop/i.test(String(await call(['info','--format','{{json .SecurityOptions}} {{.OperatingSystem}}']))))throw Error()
     available()
     if(closed||stopRequested)throw Error()
     terminal='fh-terminal-'+randomUUID()
     const data=Buffer.from(p.source).toString('base64')
     const code="umask 077\nbase64 -d > /tmp/buffer <<'FHFILE'\n"+data+"\nFHFILE\ncd /tmp\n"+p.text
     return (await call(['run','--name',terminal,'--pull=never','--rm','-i','--network=none','--cap-drop=ALL','--read-only','--security-opt=no-new-privileges','--user=10001:10001','--memory=512m','--cpus=1','--pids-limit=64','--tmpfs','/tmp:rw,nosuid,nodev,size=64m,mode=1777','--entrypoint','/usr/bin/timeout',image,'-k','1','18','/bin/bash','--norc','--noprofile','-s'],code,23000)).toString().slice(0,30000)
    }finally{cleanup();terminal='';working=false}
   }
   const c=list().find(c=>c.job===p.job)
   if(!c||!/^[\da-f-]{36}$/.test(c.guest))throw Error()
   if(p.op==='stopGuest'){
    frames.clear()
    const safety=require('./safety.cjs')
    c.abort.abort()
    try{await safety.terminate(c.child)}finally{await safety.cleanupGuest(c.guest)}
    return 'Guest stopped. Inspect interrupted work before retrying.'
   }
   if(['take','resume'].includes(p.op))frames.clear()
   if(p.op==='take'&&handoff(c,channel,'take')){return 'Waiting for next safe checkpoint'}
   if(p.op==='resume'&&handoff(c,channel,'resume')){return 'Resumed'}
   const container=(await call(['ps','-q','--no-trunc','--filter','label=founder.session='+c.guest])).toString().trim()
   available()
   if(!list().includes(c)||!/^[0-9a-f]{64}$/.test(container))throw Error()
   if(p.op==='view'){
    const started=performance.now(),owned=!!c.held&&c.owned===channel&&!c.inputPending
    const png=await call(['exec',container,'sh','-ec','scrot -o -z /tmp/fh-view.png >/dev/null; cat /tmp/fh-view.png'])
    if(png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error()
    available()
    if(closed||!list().includes(c))throw Error()
    return {...frames.record(c,channel,container,started,owned),url:'data:image/png;base64,'+png.toString('base64')}
   }
   if(closed||!w.isFocused()||!frames.consume(c,channel,container,p.frame))throw Error()
   c.inputPending=true
   try{await call(['exec',container,...action(p)])}finally{c.inputPending=false}
   return 'Guest input delivered'
  }catch{throw Error('Unavailable. Check the guest, active job, Docker image, permissions or export name.')}
 })
 const disconnect=()=>{
  if(closed)return
  closed=true;project?.stop();preview?.stop();cleanup();ipcMain.removeHandler(channel)
  for(const g of list())handoff(g,channel,'disconnect')
 }
 w.on('closed',disconnect)
 contents.on('render-process-gone',disconnect)
 contents.on('destroyed',disconnect)
 w.loadFile(file)
}
module.exports={projectOrigin,allowProject,projectWindow,open,action,handoff,guestFrames,previewWindow}

