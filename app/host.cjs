'use strict'
const {app,session,protocol,ipcMain,dialog,BrowserWindow,Menu,Tray,nativeImage,shell}=require('electron')
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const {site,idRx,trust,ensure,InputError}=require('./core.cjs')
const hub=require('./local.cjs')
const root='fh://workspace/',icon=path.join(__dirname,'logo.png')
const windows=process.platform==='win32'
const settings={sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,devTools:false,webviewTag:false}
const mime={'/':'text/html; charset=utf-8','/portfolio.js':'text/javascript','/portfolio.css':'text/css'}
const CSP="default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-src 'none'; frame-ancestors 'none'"
protocol.registerSchemesAsPrivileged([{scheme:'fh',privileges:{secure:true,standard:true,supportFetchAPI:true,corsEnabled:true,stream:true}}])
function restrict(s){
 s.setPermissionRequestHandler((_,_p,cb)=>cb(false))
 s.setPermissionCheckHandler(()=>false)
}
function attachLocal(s,refresh){
 restrict(s)
 s.protocol.handle('fh',async req=>{
  const u=new URL(req.url)
  if(u.host!=='workspace'||u.username||u.password)return new Response(null,{status:403})
  if(u.pathname.startsWith('/api/')){
   const res=await hub.dispatch(req)
   // The renderer may immediately queue work under a just-edited role.
   // Publish committed policies before acknowledging, even with polling off.
   // Never report an already committed write as failed or retry it.
   if(res.ok&&req.method==='POST'&&['/api/hub','/api/admin'].includes(u.pathname)){
    await refresh().catch(()=>{console.warn('Local settings refresh failed. Verify worker policy before use.')})
   }
   return res
  }
  if(req.method!=='GET')return new Response(null,{status:405})
  const name=u.pathname==='/'?'portfolio.html':u.pathname.slice(1)
  const guide=/^kit\/[a-z0-9-]+\.(txt|mjs)$/i.test(name)
  if(!guide&&!Object.hasOwn(mime,u.pathname))return new Response(null,{status:404})
  const f=path.join(__dirname,name)
  if(!fs.existsSync(f))return new Response(null,{status:404})
  const headers={'content-security-policy':CSP,'x-content-type-options':'nosniff','cache-control':'no-store','content-type':guide?'application/octet-stream':mime[u.pathname]}
  if(guide)headers['content-disposition']='attachment; filename="'+path.basename(name)+'"'
  return new Response(fs.readFileSync(f),{headers})
 })
 s.on('will-download',(e,item)=>{
  if(!/^(blob:)?fh:\/\/workspace\//.test(item.getURL())){e.preventDefault();return}
  const name=path.basename(item.getFilename()).replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')
  item.setSaveDialogOptions({title:'Save a private copy',defaultPath:path.join(app.getPath('downloads'),name)})
 })
}
function focus(w){
 if(!w||w.isDestroyed())return
 if(w.isMinimized())w.restore()
 if(windows){w.show();w.focus()}
}
function install({win,home,inspectQueued,background,hasRunning,stopAll,refresh,emergency}){
 const local=session.fromPartition('persist:fh-local')
 attachLocal(local,refresh);restrict(session.defaultSession)
 let board,online,tray,closing=false,importing=false
 function dashboard(){
  if(board&&!board.isDestroyed()){focus(board);return}
  board=new BrowserWindow({title:'Founder Hub Local',icon,width:1370,height:920,minWidth:850,minHeight:600,show:false,backgroundColor:'#f7f9f8',webPreferences:{...settings,session:local,preload:path.join(__dirname,'portfolio-preload.cjs')}})
  board.webContents.on('will-navigate',e=>e.preventDefault())
  board.webContents.setWindowOpenHandler(({url})=>{
   if(url==='https://jellykit.dev/')dialog.showMessageBox(board,{buttons:['Cancel','Open website'],message:'Open jellykit.dev in your browser?',cancelId:0}).then(r=>{if(r.response===1)shell.openExternal(url)})
   return {action:'deny'}
  })
  board.on('close',e=>{
   if(closing)return
   e.preventDefault()
   if(hasRunning()&&tray){win.hide();board.hide();return}
   if(importing){focus(win);return}
   app.quit()
  })
  board.once('ready-to-show',()=>focus(board))
  board.loadURL(root).catch(()=>{dialog.showErrorBox('Founder Hub Local','Could not load the bundled dashboard. Reinstall the app. Your local workspace is kept separately.');app.quit()})
 }
 function controls(id='',tab=1){
  if(id&&!idRx.test(id))return
  if(!Number.isInteger(tab)||tab<0||tab>4)return
  focus(win);win.webContents.send('show-controls',{id,tab})
 }
 ipcMain.handle('inspect-queued',async(e,id,run)=>{
  if(!board||board.isDestroyed()||e.sender!==board.webContents||e.senderFrame!==board.webContents.mainFrame||e.senderFrame.url!==root)return 'policy'
  if(typeof id!=='string'||typeof run!=='string'||!idRx.test(id)||!idRx.test(run))return 'policy'
  try{return await inspectQueued(id,run)}catch{return 'policy'}
 })
 ipcMain.on('local-controls',(e,id,tab)=>{
  if(!board||e.sender!==board.webContents||e.senderFrame!==board.webContents.mainFrame||e.senderFrame.url!==root||typeof id!=='string')return
  controls(id,tab)
 })
 win.on('close',e=>{if(!closing){e.preventDefault();win.hide();focus(board)}})
 win.webContents.on('will-navigate',e=>e.preventDefault())
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 app.on('before-quit',()=>{if(!hasRunning()&&!importing)closing=true})
 app.on('will-quit',()=>hub.close())
 app.on('second-instance',dashboard)
 win.loadURL(pathToFileURL(path.join(__dirname,'index.html')).href)
 if(!background)dashboard()
 if(windows)try{
  tray=new Tray(nativeImage.createFromPath(icon).resize({width:20,height:20}))
  tray.setToolTip('Founder Hub Local')
  tray.setContextMenu(Menu.buildFromTemplate([{label:'Open local dashboard',click:dashboard},{label:'Local workers',click:()=>controls()},{label:'Emergency stop all',click:emergency},{label:'Pause after current job',click:()=>stopAll(true)},{label:'Quit',click:()=>{stopAll();app.quit()}}]))
  tray.on('double-click',dashboard)
 }catch{}
 if(background&&!tray)dashboard()
 function signIn(){
  if(online&&!online.isDestroyed()){focus(online);return}
  const s=session.fromPartition('fh-import')
  restrict(s)
  online=new BrowserWindow({title:'Online Hub · sign in for optional copy',show:windows,width:1100,height:780,icon,webPreferences:{...settings,session:s}})
  const w=online.webContents
  for(const event of ['will-navigate','will-redirect'])w.on(event,(e,url)=>{if(!trust(url))e.preventDefault()})
  w.setWindowOpenHandler(({url})=>{if(trust(url))setImmediate(()=>{if(!w.isDestroyed())w.loadURL(url).catch(()=>{})});return {action:'deny'}})
  online.on('closed',()=>{online=null;focus(win)})
  online.loadURL(site+'/').catch(()=>{if(online)dialog.showMessageBox(online,{message:'Sign-in could not load. Check your connection. Your local workspace remains available.'})})
 }
 async function copyOnline(){
  ensure(!importing&&!hasRunning(),'Stop local workers and finish any previous copy first.')
  ensure(online&&online.webContents.getURL().startsWith(site+'/'),'Choose Online sign-in first. Leave the signed-in window open, then return to these controls.')
  const sessionForCopy=online.webContents.session
  const get=async route=>{
   const res=await sessionForCopy.fetch(site+route,{method:'GET',credentials:'include',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000)})
   ensure(res.ok,'Online records unavailable. Check your owner sign-in and internet connection.')
   return res
  }
  importing=true
  try{
   const data=await(await get('/api/hub')).json()
   ensure(data.owner&&Array.isArray(data.companies),'Sign in as the owner of your private Hub.')
   const n=data.companies.length
   const reply=await dialog.showMessageBox(win,{type:'question',title:'Copy from your private Founder Hub',message:'Copy up to '+n+' businesses into separate paused records?',detail:'Copies tasks, files, notes, ideas and role memory to this Windows account. Previously copied businesses are skipped. Credentials, team access, runnable jobs and permissions stay behind. Your online records stay unchanged.',buttons:['Cancel','Copy to this PC'],defaultId:0,cancelId:0})
   if(!reply.response)return 'Cancelled'
   const copied=await hub.importOnline(data,async (b,f)=>{
    const res=await get('/api/attachment?business='+encodeURIComponent(b)+'&id='+encodeURIComponent(f))
    ensure(res.headers.get('content-type')?.includes('application/octet-stream'),'File unavailable. No records copied.')
    return new Uint8Array(await res.arrayBuffer())
   })
   await refresh()
   online?.close()
   await sessionForCopy.clearStorageData().catch(()=>{})
   board.webContents.send('refresh-local')
   return copied+' paused copies added. Open the dashboard to review.'
  }catch(e){if(e instanceof InputError)throw e;throw new InputError('Could not finish copying. Check sign-in, disk space and files. Copy limit is 160 MB combined. Existing imports are skipped.')}
  finally{importing=false}
 }
 async function importFile(){
  ensure(!importing&&!hasRunning(),'Stop local workers and finish any previous copy first.')
  importing=true
  try{
   const r=await dialog.showOpenDialog(win,{title:'Select your private Founder Hub records export',properties:['openFile'],filters:[{name:'Founder Hub records',extensions:['json']}]})
   if(r.canceled)return 'Cancelled'
   const file=r.filePaths[0]
   const st=fs.lstatSync(file)
   ensure(st.isFile()&&st.size<40*1024*1024,'Select an original JSON export under 40 MB.')
   const data=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
   ensure(data.owner&&Array.isArray(data.companies),'Use your owner export from Workspace options.')
   ensure(!data.companies.some(c=>c.files?.length),'This export references files. Use Online sign-in and Copy records to include their contents.')
   const answer=await dialog.showMessageBox(win,{message:'Import up to '+data.companies.length+' separate paused copies?',detail:'Use only your own export. Includes role memory. Previously imported companies are skipped. No remote permissions, credentials or job automation are imported.',buttons:['Cancel','Import'],defaultId:0,cancelId:0})
   if(!answer.response)return 'Cancelled'
   const n=await hub.importOnline(data,async()=>{throw new Error('File references not supported')})
   await refresh();board.webContents.send('refresh-local')
   return n+' paused copies added. Open the dashboard to review.'
  }catch(e){if(e instanceof InputError)throw e;throw new InputError('Check the export format and available disk space. Use an unedited Founder Hub export.')}
  finally{importing=false}
 }
 const totals=s=>s.businesses+' businesses, '+s.roles+' roles, '+s.tasks+' tasks, '+s.ideas+' ideas, '+s.notes+' notes and '+s.files+' files ('+s.bytes.toLocaleString()+' bytes)'
 async function portable(op,pass){
  ensure(typeof pass==='string'&&pass.trim().length>=12&&pass.length<=256,'Choose a passphrase of 12 to 256 characters.')
  ensure(!importing&&!hasRunning(),'Stop polling and wait for current operations before backup or recovery.')
  importing=true
  try{
   const filters=[{name:'Encrypted Founder Hub records',extensions:['fhsafe']}]
   if(op==='backup'){
    const r=await dialog.showSaveDialog(win,{title:'Choose a second drive for your encrypted copy',defaultPath:'Founder-Hub-'+new Date().toISOString().replace(/[:.]/g,'-')+'.fhsafe',filters})
    if(r.canceled)return 'Cancelled'
    ensure(!fs.existsSync(r.filePath),'Choose a new filename. Existing backups are preserved.')
    const result=await hub.encryptedBackup(r.filePath,pass)
    return 'Saved and verified '+totals(result)+'. Keep the passphrase separately.'
   }
   const selected=await dialog.showOpenDialog(win,{title:'Verify an encrypted Founder Hub file',properties:['openFile'],filters})
   if(selected.canceled)return 'Cancelled'
   const copy=await hub.openBackup(selected.filePaths[0],pass)
   const message='Verified '+totals(copy.summary)+'.'
   if(op==='verifyBackup')return message+' No records were changed.'
   const ans=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Restore paused copies'],defaultId:0,cancelId:0,message:'Restore into separate paused businesses?',detail:message+' Saved '+new Date(copy.date).toLocaleString()+'. The existing portfolio is preserved. Review memory and files before enabling any role. Connections, local permissions and jobs are excluded.'})
   if(ans.response!==1)return 'Cancelled'
   await copy.restore()
   await refresh()
   board.webContents.send('refresh-local')
   return message+' Restored as paused copies.'
  }catch(e){
   if(e instanceof InputError)throw e
   if(e.message==='Already restored')throw new InputError('This backup was restored already. No duplicates added.')
   throw new InputError(op==='backup'?'No verified backup saved. Check free space, file access and the 160 MB attachment limit.':'Cannot verify or restore the backup. Check the passphrase, file integrity and disk space.')
  }finally{importing=false}
 }
 return {dashboard,controls,signIn,copyOnline,importFile,portable,importing:()=>importing,changed:()=>board?.webContents.send('refresh-local')}
}
module.exports={install,focus,hub}
