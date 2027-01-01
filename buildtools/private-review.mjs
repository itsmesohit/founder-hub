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
export function portal({devices,snapshot,clock=Date.now,spentDir,feedbackDir}){
 const sessions=new Map()
 // The operator provisions this private directory separately from the read-only policy.
 const marker=hash=>join(spentDir,'spent-'+hash)
 const available=hash=>typeof hash==='string'&&/^[0-9a-f]{64}$/.test(hash)&&typeof spentDir==='string'&&isAbsolute(spentDir)&&statSync(spentDir).isDirectory()&&!existsSync(marker(hash))
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store, private')
  res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Type','text/html; charset=utf-8')
  const deny=()=>{res.statusCode=403;res.end(blank)}
  try{
   const now=clock(),peer=req.socket.getPeerCertificate().fingerprint256
   const user=devices()[peer]
   if(!req.socket.authorized||!privateIP(req.socket.remoteAddress)||!user||!user.user||!Array.isArray(user.companies)||!user.companies.every(c=>typeof c==="string"&&c.length>0)||!['contributor','reviewer','operator'].includes(user.role)||!(Date.parse(user.until)>now))return deny()
   for(const [key,x] of sessions)if(x.until<=now)sessions.delete(key)
   if(sessions.size>256)return deny()
   const login=req.method==='GET'&&req.url==='/'
   const key=login?token():(req.headers.cookie||'').match(/(?:^|; )__Host-fh=([\w-]{43})(?:;|$)/)?.[1]
   const scope=digest(JSON.stringify(user)).toString('hex')
   if(login){
    sessions.set(key,{peer,scope,until:now+300000})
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
    if(!item||!unchanged||form.get('nonce')!==nonce||!text||text.length>800||then>=s.until||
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
    if(finalTime>=s.until||finalTime>=Date.parse(user.until)||finalTime-view.at>120000||finalTime<view.at||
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
   const cards=companies.map(c=>'<h2>'+html(c.name)+'</h2><p>'+c.items.length+' decisions</p>'+c.items.map(t=>'<p>'+html(t.priority)+' · '+html(t.status)+(detail?' · '+html(t.title):'')+'</p>').join('')).join('')
   const step=!detail&&user.role!=='contributor'&&available(user.stepUpDigest)?'<form action="/review" method="post"><input name="nonce" type="hidden" value="'+s.nonce+'"><label>One-time code for titles <input type="password" name="code" autocomplete="off" required></label><button>View titles</button></form>':''
   res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Founder review</title><h1>Founder review</h1><p>'+html(user.user)+' · '+html(user.role)+(canComment?' · Advisory notes':' · Read only')+'</p><p>Snapshot age '+age+' seconds · <a href="/review">Refresh</a></p>'+(sent?'<p>Note queued for the desktop. No decision made.</p>':'')+cards+step+comment+'<p>Decisions and all changes require the desktop.</p>')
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
