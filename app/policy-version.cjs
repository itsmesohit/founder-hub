'use strict'
const {createHash}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const {idFor}=require('./core.cjs')
// Separate identity from the portable database. Keep tool grants specific
// to this host, role and configured resources. Model keys may be saved later.
function policyVersion(base,config,company,actor,action){
 const device=path.join(base,'device-id')
 if(!fs.existsSync(device))fs.writeFileSync(device,require('node:crypto').randomUUID(),{flag:'wx',mode:0o600,flush:true})
 const scoped=[fs.readFileSync(device,'utf8'),company,idFor(company),actor,action]
 if(action!=='model'){
  const c=config(company).c
  const a=c.agents.find(x=>x.name===actor)
  if(!a||c.business!==company||!a.tools.includes(action))return ''
  const {agents,localGrants,notifications,openhuman,...resources}=c
  if(action==='openhuman'||(['research','code'].includes(action)&&a.tools.includes('openhuman')))resources.openhuman=openhuman
  if(action==='openhuman'&&openhuman?.enabled!==true)return ''
  scoped.push(resources,a)
 }
 return createHash('sha256').update(JSON.stringify(scoped)).digest('hex')
}
module.exports={policyVersion}
