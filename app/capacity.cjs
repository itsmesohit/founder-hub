'use strict'
const os=require('node:os')
const lockId=(...parts)=>require('node:crypto').createHash('sha256').update(JSON.stringify(parts.map(v=>String(v).trim().toLowerCase()))).digest('hex')
const {isHeavy}=require('./continuity.cjs')
const GB=1073741824
// Estimates are scheduling reservations. The OS and container limits are still authoritative.
let sample,load
function pressure(){
 const at=Date.now()
 if(!sample||at-sample.at>=800){
  const next=os.cpus().reduce((a,c)=>({at,idle:a.idle+c.times.idle,
    total:a.total+Object.values(c.times).reduce((s,v)=>s+v,0)}),{at,idle:0,total:0})
  if(sample&&next.total>sample.total)load=Math.min(100,Math.max(0,Math.round(100*(1-(next.idle-sample.idle)/(next.total-sample.total)))))
  sample=next
 }
 return load
}
function measure(disk){
 const constrained=process.constrainedMemory?.()||Infinity
 return {ram:Math.min(os.totalmem(),constrained)/GB,free:Math.min(os.freemem(),process.availableMemory?.()??Infinity)/GB,
 load:pressure(),disk,cores:os.availableParallelism?.()||os.cpus().length}
}
function weight(type){
 if(type==='Ollama')return {ram:5,cpu:4,disk:6}
 if(['code','computer','pull'].includes(type))return {ram:3,cpu:3,disk:5}
 return isHeavy(type)?{ram:1.75,cpu:2,disk:1}:{ram:0.75,cpu:1,disk:0.1}
}
function request(c,run){
 const role=c.agents.find(x=>x.name===run.agent)
 const type=role?.format==='Ollama'&&(run.action==='model'||run.analyse)?'Ollama':run.action
 const locks=[]
 if(run.action==='browse'&&run.params.profile&&run.params.profile!=='public'){
  const profile=c.browserProfiles?.[run.params.profile]
  if(profile?.account)locks.push('browser:'+lockId(profile.origin,profile.account))
  if(profile?.secret)locks.push('session:'+lockId(profile.secret))
 }
 if(['inbox','draft','send'].includes(run.action)&&c.mailbox?.email)locks.push('mail:'+lockId(c.mailbox.email))
 if(run.action==='code')locks.push('repo:'+String(c.repositories?.[run.params.project]?.path||c.business+'/'+run.params.project).toLowerCase())
 if(run.params.engine==='openhuman')locks.push('core:'+c.business+'/'+run.agent)
 if(run.params.artifact)locks.push('export:'+String(c.desktop?.exportFolder).toLowerCase())
 if(type==='Ollama')locks.push('model:'+new URL(role.endpoint).origin)
 return {business:c.business,id:run.id,type,locks}
}
// Only fixed reason codes cross the desktop bridge. Do not expose another
// job's identity, repository, role or account when reporting contention.
const resourceCodes=new Set(['sample_unavailable','cpu_load','cpu_slots','ram_slots','disk_slots','heavy_ram','heavy_disk','light_ram','light_disk','leased'])
function minimum(type,free,disk){
 if(!Number.isFinite(free)||!Number.isFinite(disk)||free<0||disk<0)return 'sample_unavailable'
 const heavy=isHeavy(type)
 if(free<(heavy?4:1.5))return heavy?'heavy_ram':'light_ram'
 if(disk<(heavy?20:1))return heavy?'heavy_disk':'light_disk'
 return ''
}
class Pool {
 constructor(sample){
  this.jobs=new Map()
  this.peaks={jobs:0,cpu:null,free:null,disk:null}
  this.sample=()=>{
   const m=sample(),p=this.peaks
   if(Number.isFinite(m.load))p.cpu=Math.max(p.cpu??0,m.load)
   for(const key of ['free','disk'])if(Number.isFinite(m[key]))p[key]=Math.min(p[key]??Infinity,m[key])
   return m
  }
 }
 canStart(item,m=this.sample(),running=[...this.jobs.values()]){
  if(running.some(j=>j.id===item.id||j.locks.some(l=>item.locks.includes(l))))return 'leased'
  if(![m.ram,m.cores].every(n=>Number.isFinite(n)&&n>0))return 'sample_unavailable'
  const reason=minimum(item.type,m.free,m.disk)
  if(reason)return reason
  if(m.load>=(isHeavy(item.type)?90:97))return 'cpu_load'
  const reserved=running.reduce((sum,j)=>{
   const w=weight(j.type);return {ram:sum.ram+w.ram,cpu:sum.cpu+w.cpu,disk:sum.disk+w.disk}
  },{...weight(item.type)})
  const reserve=Math.max(1.5,m.ram*.16)
  if(reserved.cpu>Math.max(3,Math.floor(m.cores*.82)))return 'cpu_slots'
  if(reserved.ram>m.ram-reserve||reserved.ram>m.free-.6)return 'ram_slots'
  if(reserved.disk>m.disk-.5)return 'disk_slots'
  return ''
 }
 acquire(item){
  const why=this.canStart(item)
  if(why)return why
  this.jobs.set(item.id,item)
  this.peaks.jobs=Math.max(this.peaks.jobs,this.jobs.size)
  return ''
 }
 release(id){this.jobs.delete(id)}
 snapshot(){
  const m=this.sample()
  const extra=type=>{
   const running=[...this.jobs.values()]
   let n=0
   for(;;){
    const next={id:'sample-'+n,type,locks:[]}
    if(this.canStart(next,m,running))return n
    running.push(next);n++
   }
  }
  return {peaks:{...this.peaks},running:this.jobs.size,load:m.load,cores:m.cores,free:Math.floor(m.free*10)/10,disk:m.disk,ram:Math.round(m.ram),light:extra('model'),browser:extra('research'),heavy:extra('code')}
 }
}
module.exports={Pool,request,measure,weight,minimum,isHold:code=>resourceCodes.has(code)}

