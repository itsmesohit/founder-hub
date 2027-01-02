'use strict'
const {createServer}=require('node:https')
const {isIPv4}=require('node:net')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {randomBytes}=require('node:crypto')
const privateIP=s=>isIPv4(s)&&/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(s)
const resources={'/':['team.html','text/html'],'/team.js':['team.js','text/javascript'],'/manifest.webmanifest':['team.webmanifest','application/manifest+json'],'/sw.js':['team-sw.js','text/javascript'],'/logo.png':['logo.png','image/png']}
// No payload, company ID or task details are sent to the push provider.
// Device registration lasts only while this portal instance is running.
function notifier(config,api,readDevice,request=fetch){
 const crypto=require('node:crypto')
 const key=crypto.createPrivateKey(readFileSync(config.key))
 if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1'||!/^mailto:[^@\s]+@[^@\s]+$/.test(config.contact))throw Error('Check the dedicated push key and contact.')
 const {x,y}=crypto.createPublicKey(key).export({format:'jwk'})
 const publicKey=Buffer.concat([Buffer.from([4]),Buffer.from(x,'base64url'),Buffer.from(y,'base64url')]).toString('base64url')
 const subscriptions=new Map(),abort=new AbortController()
 let pending=false
 const snapshot=view=>crypto.createHash('sha256').update(JSON.stringify(view.map(c=>[c.id,c.tasks.map(t=>[t.id,t.status,t.assignee,t.comments.length])]))).digest('hex')
 const valid=(peer,s)=>{
  const u=readDevice(peer)
  return !!u&&Date.parse(u.until)>Date.now()&&u.push===true&&JSON.stringify(u)===s.scope&&api.ready()&&!abort.signal.aborted
 }
 function register(peer,user,endpoint,view){
  if(endpoint===null){subscriptions.delete(peer);return}
  const url=new URL(endpoint)
  const approved=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com']
  if(url.protocol!=='https:'||!approved.includes(url.hostname)||url.username||url.password||url.port||url.hash||
    url.pathname.length<12||url.href!==endpoint||endpoint.length>2048||subscriptions.size>=64)throw Error('Invalid subscription')
  const s={scope:JSON.stringify(user),endpoint,prior:snapshot(view)}
  if(!valid(peer,s))throw Error('Enrollment changed')
  subscriptions.set(peer,s)
 }
 const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
 async function tick(){
  if(pending||abort.signal.aborted||!api.ready())return
  pending=true
  try{
   for(const [peer,s] of subscriptions)try{
    if(!valid(peer,s)){subscriptions.delete(peer);continue}
    const next=snapshot(await api.view(JSON.parse(s.scope)))
    if(next===s.prior||subscriptions.get(peer)!==s||!valid(peer,s))continue
    const origin=new URL(s.endpoint).origin
    const msg=encode({typ:'JWT',alg:'ES256'})+'.'+encode({aud:origin,exp:Math.floor(Date.now()/1000)+300,sub:config.contact})
    const sig=crypto.sign('sha256',Buffer.from(msg),{key,dsaEncoding:'ieee-p1363'}).toString('base64url')
    s.prior=next
    const res=await request(s.endpoint,{method:'POST',redirect:'error',headers:{TTL:'120',Authorization:'vapid t='+msg+'.'+sig+', k='+publicKey},
     signal:AbortSignal.any([abort.signal,AbortSignal.timeout(8000)])})
    if(!res.ok&&subscriptions.get(peer)===s)subscriptions.delete(peer)
    await res.body?.cancel()
   }catch{if(subscriptions.get(peer)===s)subscriptions.delete(peer)}
  }finally{pending=false}
 }
 return {publicKey,register,tick,has:peer=>subscriptions.has(peer),close(){abort.abort();subscriptions.clear()}}
}
function team(config,api){
 const {host,port,key,cert,ca,devices}=config
 if(!privateIP(host)||!Number.isInteger(port)||port<1024||port>65535)throw Error('Use a private IPv4 address and a dedicated port')
 const origin='https://'+host+':'+port
 const sessions=new Map()
 const readDevice=peer=>JSON.parse(readFileSync(devices,'utf8'))[peer]
 const push=config.webPush&&notifier(config.webPush,api,readDevice)
 const server=createServer({minVersion:'TLSv1.3',requestCert:true,rejectUnauthorized:true,key:readFileSync(key),cert:readFileSync(cert),ca:readFileSync(ca),requestTimeout:12000},async(req,res)=>{
  res.setHeader('cache-control','no-store, private')
  res.setHeader('content-security-policy',"default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
  res.setHeader('x-content-type-options','nosniff')
  const deny=(status=403)=>{res.writeHead(status);res.end('Access unavailable. Refresh or check device enrollment.')}
  try{
   const peer=req.socket.getPeerCertificate().fingerprint256
   const enrolled=()=>readDevice(peer)
   const user=enrolled()
   if(!req.socket.authorized||!privateIP(req.socket.remoteAddress)||!api.ready()||!user||
    !['contributor','reviewer','operator'].includes(user.role)||typeof user.user!=='string'||!user.user.trim()||user.user.length>90||
    !Array.isArray(user.companies)||!user.companies.every(x=>typeof x==='string')||!(Date.parse(user.until)>Date.now())||
    'https://'+req.headers.host!==origin||req.headers.origin&&req.headers.origin!==origin||
    req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site']))return deny()
   if(req.method==='GET'&&Object.hasOwn(resources,req.url)){
    const [file,mime]=resources[req.url]
    res.setHeader('content-type',mime);return res.end(readFileSync(join(__dirname,file)))
   }
   for(const [k,v] of sessions)if(v.until<=Date.now())sessions.delete(k)
   res.setHeader('content-type','application/json')
   if(req.url==='/api'&&req.method==='GET'&&req.headers['x-team']==='1'){
    const view=await api.view(user)
    if(!api.ready()||JSON.stringify(user)!==JSON.stringify(enrolled())||Date.parse(user.until)<=Date.now())return deny()
    if(sessions.size>=250)return deny(429)
    const token=randomBytes(32).toString('hex')
    sessions.set(token,{peer,scope:JSON.stringify(user),until:Date.now()+120000})
    return res.end(JSON.stringify({view,token,role:user.role,...(push&&user.push===true?{pushKey:push.publicKey,subscribed:push.has(peer)}:{})}))
   }
   const token=req.headers['x-team'],s=sessions.get(token)
   if(req.method!=='POST'||req.url!=='/api'||req.headers.origin!==origin||!s||s.peer!==peer)return deny()
   sessions.delete(token)
   let body='';req.setEncoding('utf8')
   for await(const b of req){body+=b;if(body.length>4800)return deny(413)}
   const p=JSON.parse(body)
   if(!api.ready()||s.scope!==JSON.stringify(enrolled())||Date.now()>=s.until||Date.now()>=Date.parse(user.until)||!user.companies.includes(p.business))return deny()
   if(p.op==='push'){
    if(!push||user.push!==true)return deny()
    push.register(peer,user,p.endpoint,await api.view(user))
    return res.end('{"ok":true}')
   }
   const result=await api.change(user,p)
   if(!result.ok)return deny(409)
   res.end('{"ok":true}')
  }catch{deny()}
 })
 if(push){
  const timer=setInterval(()=>void push.tick(),60000);timer.unref()
  server.once('close',()=>{clearInterval(timer);push.close()})
 }
 server.maxConnections=25
 return server
}
module.exports={team,notifier}

