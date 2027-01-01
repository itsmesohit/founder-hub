'use strict'
const {createServer}=require('node:https')
const {isIPv4}=require('node:net')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {randomBytes}=require('node:crypto')
const privateIP=s=>isIPv4(s)&&/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(s)
const resources={'/':['team.html','text/html'],'/team.js':['team.js','text/javascript'],'/manifest.webmanifest':['team.webmanifest','application/manifest+json'],'/sw.js':['team-sw.js','text/javascript'],'/logo.png':['logo.png','image/png']}
function team(config,api){
 const {host,port,key,cert,ca,devices}=config
 if(!privateIP(host)||!Number.isInteger(port)||port<1024||port>65535)throw Error('Use a private IPv4 address and a dedicated port')
 const origin='https://'+host+':'+port
 const sessions=new Map()
 const server=createServer({minVersion:'TLSv1.3',requestCert:true,rejectUnauthorized:true,key:readFileSync(key),cert:readFileSync(cert),ca:readFileSync(ca),requestTimeout:12000},async(req,res)=>{
  res.setHeader('cache-control','no-store, private')
  res.setHeader('content-security-policy',"default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
  res.setHeader('x-content-type-options','nosniff')
  const deny=(status=403)=>{res.writeHead(status);res.end('Access unavailable. Refresh or check device enrollment.')}
  try{
   const peer=req.socket.getPeerCertificate().fingerprint256
   const enrolled=()=>JSON.parse(readFileSync(devices,'utf8'))[peer]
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
    if(sessions.size>=250)return deny(429)
    const token=randomBytes(32).toString('hex')
    sessions.set(token,{peer,scope:JSON.stringify(user),until:Date.now()+120000})
    return res.end(JSON.stringify({view,token,role:user.role}))
   }
   const token=req.headers['x-team'],s=sessions.get(token)
   if(req.method!=='POST'||req.url!=='/api'||req.headers.origin!==origin||!s||s.peer!==peer)return deny()
   sessions.delete(token)
   let body='';req.setEncoding('utf8')
   for await(const b of req){body+=b;if(body.length>4800)return deny(413)}
   const p=JSON.parse(body)
   if(!api.ready()||s.scope!==JSON.stringify(enrolled())||Date.now()>=s.until||Date.now()>=Date.parse(user.until)||!user.companies.includes(p.business))return deny()
   const result=await api.change(user,p)
   if(!result.ok)return deny(409)
   res.end('{"ok":true}')
  }catch{deny()}
 })
 server.maxConnections=25
 return server
}
module.exports={team}

