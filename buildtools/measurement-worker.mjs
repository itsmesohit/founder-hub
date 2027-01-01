// Separate from the desktop and model queue. Only operator-provided aggregate counters cross this boundary.
import {readFileSync,statSync} from 'node:fs'
import {createServer,request} from 'node:https'
import {DatabaseSync} from 'node:sqlite'
import {createHash,randomUUID} from 'node:crypto'
import {availableParallelism,freemem} from 'node:os'
import {isIPv4} from 'node:net'
import assert from 'node:assert/strict'
const privateHost=host=>isIPv4(host)&&/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(host)
const load=file=>{
 assert(statSync(file).size<1000000)
 return JSON.parse(readFileSync(file,'utf8'))
}
const tls=config=>({key:readFileSync(config.key),cert:readFileSync(config.cert),ca:readFileSync(config.ca),
 minVersion:'TLSv1.3',rejectUnauthorized:true})
const id=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(s)
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
const n=x=>Number.isSafeInteger(x)&&x>=0&&x<=9999999999
function validate(job){
 assert(job&&id(job.id)&&id(job.business)&&job.operation==='compareRates')
 assert(Array.isArray(job.counts)&&job.counts.length===4&&job.counts.every(n)&&job.counts[1]>0&&job.counts[3]>0)
 return {id:job.id,business:job.business,operation:'compareRates',counts:job.counts}
}
export function compareRates(job){
 const [a,b,c,d]=validate(job).counts.map(BigInt)
 const delta=c*b-a*d
 return {deltaNumerator:String(delta),denominator:String(b*d),targetMet:200n*delta>=b*d}
}
function dbFor(file){
 const d=new DatabaseSync(file,{allowExtension:false})
 d.exec('PRAGMA synchronous=FULL;CREATE TABLE IF NOT EXISTS checks(id TEXT PRIMARY KEY,device TEXT NOT NULL,business TEXT NOT NULL,scope TEXT NOT NULL,lease TEXT NOT NULL,expires INTEGER NOT NULL,receipt TEXT,completed INTEGER,closed INTEGER);CREATE TABLE IF NOT EXISTS devices(device TEXT PRIMARY KEY,seen INTEGER NOT NULL,cores INTEGER NOT NULL,freeMiB INTEGER NOT NULL)')
 return d
}
// Local operator only. Closing an expired claim keeps its original ID permanently ineligible.
export function abandon(config,job,at=Date.now()){
 assert(id(job))
 const d=new DatabaseSync(config.database,{allowExtension:false})
 try{
  const result=d.prepare('UPDATE checks SET closed=? WHERE id=? AND expires<=? AND receipt IS NULL AND closed IS NULL').run(at,job,at)
  assert.equal(result.changes,1,'Only an expired, unresolved claim can be closed')
 }finally{d.close()}
}
export function overview(config,now=Date.now()){
 const d=new DatabaseSync(config.database,{readOnly:true,allowExtension:false})
 try{
  const policy=load(config.devices)
  return {
   devices:d.prepare('SELECT * FROM devices').all().map(r=>{
    const p=Object.entries(policy).find(([fingerprint])=>hash(fingerprint)===r.device)?.[1]
    return {...r,state:!p||!(Date.parse(p.until)>now)?'revoked':r.seen>now||now-r.seen>30000?'stale':p.drain===false?'ready':'draining'}
   }),
   jobs:d.prepare('SELECT id,business,device,expires,receipt,completed,closed FROM checks').all().map(r=>({
    ...r,state:r.closed?'abandoned':r.receipt?'verified':r.expires<=now?'reconcile':'leased'
   }))
  }
 }finally{d.close()}
}
export function controller(config,clock=Date.now){
 assert(privateHost(config.host))
 const d=dbFor(config.database)
 const server=createServer({...tls(config),requestCert:true,requestTimeout:10000,headersTimeout:5000},async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type','application/json')
  const send=data=>res.end(JSON.stringify(data))
  try{
   assert(req.method==='POST'&&req.socket.authorized&&privateHost(req.socket.remoteAddress))
   const peer=req.socket.getPeerCertificate().fingerprint256,device=hash(peer)
   let body=''
   for await(const b of req){body+=b;assert(body.length<=4096)}
   const p=JSON.parse(body),at=clock(),access=load(config.devices)[peer]
   assert(access&&Date.parse(access.until)>at&&Array.isArray(access.companies)&&access.companies.every(id)&&access.companies.length)
   const permitted=access.companies
   if(req.url==='/heartbeat'){
    assert(n(p.cores)&&p.cores>0&&p.cores<=4096&&n(p.freeMiB))
    d.prepare('INSERT OR REPLACE INTO devices VALUES(?,?,?,?)').run(device,at,p.cores,p.freeMiB)
    return send({drain:access.drain!==false})
   }
   const current=d.prepare('SELECT * FROM devices WHERE device=?').get(device)
   assert(current&&current.seen<=at&&at-current.seen<=30000)
   const entries=load(config.jobs)
   assert(Array.isArray(entries)&&entries.length<=500&&new Set(entries.map(x=>x.id)).size===entries.length)
   const jobs=entries.filter(x=>permitted.includes(x.business)).map(validate)
   const scope=job=>hash([job,device,access.until,permitted])
   if(req.url==='/claim'){
    assert(access.drain===false&&current.freeMiB>=128)
    // Hold an unresolved device even across host restarts. The operator must reconcile an expired lease.
    if(d.prepare('SELECT 1 FROM checks WHERE device=? AND receipt IS NULL AND closed IS NULL').get(device))return send({hold:true})
    const job=jobs.find(j=>!d.prepare('SELECT 1 FROM checks WHERE id=?').get(j.id))
    if(!job)return send({idle:true})
    const lease=randomUUID(),expires=Math.min(at+60000,Date.parse(access.until))
    d.prepare('INSERT INTO checks(id,device,business,scope,lease,expires) VALUES(?,?,?,?,?,?)').run(job.id,device,job.business,scope(job),lease,expires)
    return send({job,lease,expires})
   }
   assert(req.url==='/finish')
   const job=jobs.find(j=>j.id===p.id)
   assert(job&&typeof p.lease==='string')
   const result=compareRates(job)
   assert.deepEqual(p.result,result)
   const receipt=hash([scope(job),p.lease,result,at])
   const row=d.prepare('UPDATE checks SET receipt=?,completed=? WHERE id=? AND device=? AND scope=? AND lease=? AND expires>? AND receipt IS NULL AND closed IS NULL')
    .run(receipt,at,job.id,device,scope(job),p.lease,at)
   assert.equal(row.changes,1)
   return send({receipt})
  }catch{res.statusCode=403;send({denied:true})}
 })
 server.maxConnections=12
 server.on('close',()=>d.close())
 return server
}
// Client makes outbound requests only. Nothing in a response is treated as an instruction.
export function contact(config,path,payload={}){
 assert(privateHost(config.host)&&['/heartbeat','/claim','/finish'].includes(path))
 return new Promise((resolve,reject)=>{
  const req=request({...tls(config),host:config.host,port:config.port,path,method:'POST',agent:false,timeout:8000,headers:{'Content-Type':'application/json'}},res=>{
   let raw=''
   res.on('data',chunk=>{raw+=chunk;if(raw.length>8192)res.destroy(Error('Oversized reply'))})
   res.on('error',reject)
   res.on('end',()=>{
    try{assert.equal(res.statusCode,200);resolve(JSON.parse(raw))}catch{reject(Error('Measurement access denied'))}
   })
  })
  req.on('error',reject)
  req.on('timeout',()=>req.destroy(Error('Measurement request timed out')))
  req.end(JSON.stringify(payload))
 })
}
export async function once(config){
 const state=await contact(config,'/heartbeat',{cores:availableParallelism(),freeMiB:Math.floor(freemem()/1048576)})
 if(state.drain!==false)return {drain:true}
 const next=await contact(config,'/claim')
 if(!next.job)return {idle:!!next.idle,hold:!!next.hold}
 const job=validate(next.job)
 assert(typeof next.lease==='string'&&next.lease.length===36)
 const response=await contact(config,'/finish',{id:job.id,lease:next.lease,result:compareRates(job)})
 assert(/^[a-f0-9]{64}$/.test(response.receipt))
 return {id:job.id,receipt:response.receipt}
}
if(import.meta.main){
 const config=load(process.argv[3]),action=process.argv[2]
 if(action==='status')console.log(JSON.stringify(overview(config),null,2))
 else if(action==='abandon')abandon(config,process.argv[4])
 else if(action==='once')console.log(JSON.stringify(await once(config)))
 else{
  assert(action==='serve'&&Number.isInteger(config.port)&&config.port>0&&config.port<=65535)
  controller(config).listen(config.port,config.host,()=>console.log('Measurement checks listening on the configured private address'))
 }
}
