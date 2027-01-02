// This optional process reads a narrow status projection only. Never import Electron or worker code.
import {createServer} from 'node:https'
import {readFileSync,statSync,writeFileSync,existsSync,renameSync,lstatSync,realpathSync} from 'node:fs'
import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto'
import {isIPv4} from 'node:net'
import {resolve,isAbsolute,join} from 'node:path'
import {pathToFileURL} from 'node:url'
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const privateIP=ip=>isIPv4(ip)&&(/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip))
const html=x=>String(x).replace(/[<>&"']/g,ch=>'&#'+ch.charCodeAt(0)+';')
const digest=x=>createHash('sha256').update(x).digest()
const blank='Review unavailable. Check device enrollment or reconnect.'
const token=()=>randomBytes(32).toString('base64url')
// No private content or session tokens in static assets. Offline navigation is network-only.
const assets=new Map([
 ['/review.webmanifest',['application/manifest+json',JSON.stringify({
  id:'/',start_url:'/',scope:'/',name:'Founder review',short_name:'Review',display:'standalone',
  background_color:'#f4f6f9',theme_color:'#183a36',
  icons:[{src:'/mark.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}]
 })]],
 ['/mark.svg',['image/svg+xml','<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#183a36"/><path d="M120 261l92 92 180-201" stroke="#a8f2c8" stroke-width="48" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>']],
 ['/review.css',['text/css',`*{box-sizing:border-box}html{background:#f4f6f9;color:#173231;font:16px/1.55 system-ui}
 body{max-width:44rem;margin:auto;padding:20px 16px 48px;overflow-wrap:anywhere}
 h1{font-size:1.6rem;letter-spacing:-.03em;margin:0}h2{font-size:1.15rem;margin:0}
 section,form{background:white;border:1px solid #dde5ea;border-radius:14px;padding:16px;margin:16px 0}
 section p{margin:0;padding:10px 0;border-top:1px solid #edf1f3}
 section p:first-of-type{color:#47625f;border:0}a{color:#006654}
 label,select,input,textarea,button{display:block;font:inherit;width:100%}
 select,input,textarea,button{margin:8px 0 12px;padding:10px;border:1px solid #8baba3;border-radius:8px}
 button{background:#183a36;color:white;min-height:46px;cursor:pointer}button:last-child{margin-bottom:0}
 textarea{min-height:100px}#leave{background:white;color:#183a36}`]],
 ['/app.js',['text/javascript',`if('serviceWorker' in navigator)navigator.serviceWorker.register('/worker.js',{updateViaCache:'none'}).catch(()=>{})
 const leave=document.querySelector('#leave')
 leave.onclick=async()=>{
  leave.disabled=true
  try{
   const r=await fetch('/logout',{method:'POST',headers:{'X-Review-Logout':leave.dataset.nonce}})
   if(!r.ok)throw Error()
   document.body.textContent='Session closed. Open the dashboard to sign in with an enrolled device.'
  }catch{document.body.textContent='Unable to confirm logout. Close the app and revoke this device on the desktop.'}
 }
 addEventListener('pagehide',()=>{document.body.textContent='Session hidden.'})
 addEventListener('pageshow',e=>{if(e.persisted)location.replace('/')})
 setTimeout(()=>{document.body.textContent='Snapshot expired. Reconnect for a current view.'},Number(leave.dataset.ttl))`]],
 ['/worker.js',['text/javascript',`self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
 self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
 self.addEventListener('fetch',e=>{
  if(e.request.mode==='navigate')e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>new Response('Offline. Desktop unavailable. No decisions or notes have been submitted by this page. Reconnect and check the dashboard before retrying.',{status:503,headers:{'Content-Type':'text/plain','Cache-Control':'no-store'}})))
 })`]]
])
export function portal({devices,snapshot,clock=Date.now,spentDir,feedbackDir}){
 const sessions=new Map()
 // The operator provisions this private directory separately from the read-only policy.
 const marker=hash=>join(spentDir,'spent-'+hash)
 const available=hash=>typeof hash==='string'&&/^[0-9a-f]{64}$/.test(hash)&&typeof spentDir==='string'&&isAbsolute(spentDir)&&statSync(spentDir).isDirectory()&&!existsSync(marker(hash))
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store, private')
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self'; connect-src 'self'; img-src 'self'; manifest-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Type','text/html; charset=utf-8')
  const deny=()=>{res.statusCode=403;res.end(blank)}
  try{
   const now=clock(),peer=req.socket.getPeerCertificate().fingerprint256
   const user=devices()[peer]
   if(!req.socket.authorized||!privateIP(req.socket.remoteAddress)||!user||!user.user||!Array.isArray(user.companies)||!user.companies.every(c=>typeof c==="string"&&c.length>0)||!['contributor','reviewer','operator'].includes(user.role)||!(Date.parse(user.until)>now))return deny()
   if(req.method==='GET'&&assets.has(req.url)){
    const [mime,body]=assets.get(req.url)
    res.setHeader('Content-Type',mime+'; charset=utf-8')
    return res.end(body)
   }
   for(const [key,x] of sessions)if(x.until<=now)sessions.delete(key)
   if(sessions.size>256)return deny()
   const login=req.method==='GET'&&req.url==='/'
   const key=login?token():(req.headers.cookie||'').match(/(?:^|; )__Host-fh=([\w-]{43})(?:;|$)/)?.[1]
   const scope=digest(JSON.stringify(user)).toString('hex')
   if(req.method==='POST'&&req.url==='/logout'){
    const current=sessions.get(key)
    if(!current||current.scope!==scope||current.peer!==peer||current.logout!==req.headers['x-review-logout'])return deny()
    for(const [k,x] of sessions)if(x.peer===peer)sessions.delete(k)
    res.setHeader('Set-Cookie','__Host-fh=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict')
    return res.end('Session closed.')
   }
   if(login){
    sessions.set(key,{peer,scope,logout:token(),until:now+300000})
    res.setHeader('Set-Cookie','__Host-fh='+key+'; Path=/; Max-Age=300; HttpOnly; Secure; SameSite=Strict')
   }else if(!key||sessions.get(key)?.peer!==peer||sessions.get(key)?.scope!==scope||req.url!=='/review'||!['GET','POST'].includes(req.method))return deny()
   const s=sessions.get(key),view=snapshot(),age=Math.ceil((now-view.at)/1000)
   if(!Number.isFinite(age)||age>120||age<0){res.statusCode=503;res.end('Desktop unavailable. Snapshot age '+html(age)+' seconds. Read-only session.');return}
   const canComment=!!feedbackDir&&user.feedback===true&&user.role!=='contributor'
   let detail=false,sent=false
   if(req.method==='POST'&&canComment&&s.choices){
    const choices=s.choices,nonce=s.comment
    delete s.choices;delete s.comment
    let raw=''
    for await(const b of req){raw+=b;if(raw.length>11000)return deny()}
    const form=new URLSearchParams(raw),item=choices.get(form.get('choice')),text=(form.get('note')||'').trim()
    const then=clock(),latest=snapshot()
    const unchanged=item&&latest.companies.find(x=>x.id===item.business)?.items.some(t=>t.id===item.task&&t.updated===item.updated)
    if(sessions.get(key)!==s||!item||!unchanged||form.get('nonce')!==nonce||!text||text.length>800||then>=s.until||
       then>=Date.parse(user.until)||!Number.isFinite(latest.at)||then-latest.at>120000||then<latest.at||
       digest(JSON.stringify(devices()[peer])).toString('hex')!==scope||!isAbsolute(feedbackDir)||
       !lstatSync(feedbackDir).isDirectory()||realpathSync(feedbackDir)!==feedbackDir)return deny()
    const id=randomUUID(),file=join(feedbackDir,id+'.json')
    const record={...item,by:String(user.user).slice(0,90),at:new Date(then).toISOString(),id,text}
    writeFileSync(file+'.pending',JSON.stringify(record),{flag:'wx',mode:0o600,flush:true})
    renameSync(file+'.pending',file)
    sent=true
   }
   if(req.method==='POST'&&!sent){
    const challenge=s.nonce
    s.nonce=null
    if(!challenge||user.role==='contributor'||!available(user.stepUpDigest)||s.revision!==digest(JSON.stringify(view)).toString('hex'))return deny()
    let body=''
    for await(const buffer of req){body+=buffer;if(body.length>512)return deny()}
    const form=new URLSearchParams(body)
    if(form.get('nonce')!==challenge||!timingSafeEqual(digest(form.get('code')||''),Buffer.from(user.stepUpDigest,'hex')))return deny()
    // Read policy and revision again after streaming a potentially slow request.
    const finalTime=clock()
    if(sessions.get(key)!==s||finalTime>=s.until||finalTime>=Date.parse(user.until)||finalTime-view.at>120000||finalTime<view.at||
       digest(JSON.stringify(devices()[peer])).toString('hex')!==scope||
       digest(JSON.stringify(snapshot())).toString('hex')!==s.revision)return deny()
    writeFileSync(marker(user.stepUpDigest),'used\n',{flag:'wx',mode:0o600,flush:true})
    detail=true
   }
   s.nonce=token();s.revision=digest(JSON.stringify(view)).toString('hex')
   const companies=view.companies.filter(c=>user.companies.includes(c.id))
   if(!companies.length)return deny()
   let comment=''
   if(detail&&canComment){
    s.choices=new Map();s.comment=token()
    const options=companies.flatMap(c=>c.items.slice(0,100).map(t=>{
     const key=token()
     s.choices.set(key,{business:c.id,task:t.id,updated:t.updated})
     return '<option value="'+key+'">'+html(c.name)+' · '+html(t.title)+'</option>'
    })).join('')
    if(options)comment='<form method="post" action="/review"><input name="nonce" type="hidden" value="'+s.comment+'"><label>Decision<select name="choice">'+options+'</select></label><label>Advisory note<textarea name="note" maxlength="800" required></textarea></label><button>Submit one note</button></form>'
   }
   const overview=c=>{
    if(!detail||user.portfolio!==true||user.role==='contributor'||!c.overview)return ''
    const v=c.overview
    return '<section aria-label="Business snapshot"><h3>Weekly results</h3><p>'+html(v.summary)+'</p><p>'+html(v.paused?'Paused':'Running')+' · '+html(v.active)+' active goals</p><p>'+html(v.members)+' people · '+html(v.roles)+' roles · '+html(v.files)+' files</p>'+
     v.experiments.slice(0,5).map(e=>'<p>Experiment ending '+html(e.end)+' · '+html(e.result)+'</p>').join('')+'</section>'
   }
   const cards=companies.map(c=>'<section><h2>'+html(c.name)+'</h2>'+overview(c)+'<p>'+c.items.length+' decisions</p>'+c.items.map(t=>'<p>'+html(t.priority)+' · '+html(t.status)+(detail?' · '+html(t.title):'')+'</p>').join('')+'</section>').join('')
   const step=!detail&&user.role!=='contributor'&&available(user.stepUpDigest)?'<form action="/review" method="post"><input name="nonce" type="hidden" value="'+s.nonce+'"><label>One-time code for titles'+(user.portfolio===true?' and weekly results':'')+' <input type="password" name="code" autocomplete="off" required></label><button>View titles</button></form>':''
   res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Founder review</title><meta name="theme-color" content="#183a36"><link rel="manifest" crossorigin="use-credentials" href="/review.webmanifest"><link rel="stylesheet" href="/review.css"><script src="/app.js" defer></script><h1>Founder review</h1><p>'+html(user.user)+' · '+html(user.role)+(canComment?' · Advisory notes':' · Read only')+'</p><p>Snapshot age '+age+' seconds · <a href="/review">Refresh</a></p>'+(sent?'<p>Note queued for the desktop. No decision made.</p>':'')+cards+step+comment+'<p>Decisions and all changes require the desktop.</p><button id="leave" data-ttl="'+Math.max(0,Math.min(s.until,Date.parse(user.until),view.at+120000)-clock())+'" data-nonce="'+s.logout+'">End device session</button>')
  }catch{deny()}
 }
}
export function server(config){
 if(!privateIP(config.host))throw Error('Use a private VPN IPv4 or loopback interface.')
 const readSmall=f=>{if(statSync(f).size>4000000)throw Error('Invalid snapshot');return read(f)}
 const s=createServer({key:readFileSync(config.key),cert:readFileSync(config.cert),ca:readFileSync(config.ca),requestCert:true,rejectUnauthorized:true,minVersion:'TLSv1.3',requestTimeout:10000,headersTimeout:6000},
  portal({feedbackDir:config.feedbackDir,spentDir:config.spentDir,devices:()=>readSmall(config.devices),snapshot:()=>readSmall(config.snapshot)}))
 s.maxConnections=12
 return s
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv[2]==='challenge'){
  const code=token()
  console.log('One-time code',code,'\nstepUpDigest',digest(code).toString('hex'))
 }else{
  const config=read(process.argv[2])
  server(config).listen(8443,config.host,()=>console.log('Private review available on the selected interface. No desktop control routes.'))
 }
}
