'use strict'
const fs=require('node:fs'),path=require('node:path')
const day=86400000
const date=at=>new Date(at+330*60000).toISOString().slice(0,10)
const isHeavy=task=>['openhuman','computer','code','pull','research','browse','Ollama'].includes(task)
function enough(memory,disk,task){
 const heavy=isHeavy(task)
 return memory>=(heavy?4:1.5)*1073741824&&disk!=null&&disk>=(heavy?20:1)
}
function create({folder,hub,vault,atomic,clock=Date.now}){
 const file=path.join(folder,'nightly.bin'),pulse=path.join(folder,'continuity.json')
 let active=false,lastTry=0,warning='',record={}
 try{record=JSON.parse(fs.readFileSync(pulse,'utf8'))}catch{}
 function status(){
  return {enabled:fs.existsSync(file),warning,last:record.last||'',restore:record.restore||'',lost:record.gaps||0,rotate:record.changed&&clock()-record.changed>90*day}
 }
 function configure(target,pass){
  if(active)throw Error('Backup running')
  if(!target){fs.rmSync(file,{force:true});warning='';return}
  if(!vault.isEncryptionAvailable()||pass.trim().length<12||pass.length>256||!path.isAbsolute(target)||!fs.statSync(target).isDirectory()||fs.realpathSync(target)!==target)throw Error('Check removable storage and encryption')
  if(process.platform==='win32'&&path.parse(target).root.toLowerCase()===path.parse(folder).root.toLowerCase())throw Error('Pick a separate drive')
  atomic(file,vault.encryptString(JSON.stringify({target,pass})))
  record.last='';record.restore='';record.changed=clock();lastTry=0;warning=''
  atomic(pulse,JSON.stringify(record))
 }
 async function run(idle=true){
  if(active)return
  active=true
  try{
   const at=clock(),key=date(at)
   if(record.seen&&at-record.seen>180000)record.gaps=(record.gaps||0)+Math.floor((at-record.seen)/60000)-1
   record.seen=at;atomic(pulse,JSON.stringify(record))
   if(!idle||!fs.existsSync(file)||record.last===key||lastTry&&at-lastTry<3600000)return
   const local=new Date(at+330*60000)
   if(local.getUTCHours()<2)return
   lastTry=at
   const {target,pass}=JSON.parse(vault.decryptString(fs.readFileSync(file)))
   if(fs.realpathSync(target)!==target)throw Error('Storage changed')
   const dest=path.join(target,'Founder-Hub-'+key+'-'+require('node:crypto').randomUUID()+'.fhsafe')
   await hub.encryptedBackup(dest,pass)
   if(record.restore?.slice(0,7)!==key.slice(0,7)){
    await hub.restoreDrill(dest,pass)
    record.restore=key
   }
   record.last=key;warning=''
   atomic(pulse,JSON.stringify(record))
  }catch{warning='Check backup drive, free space and passphrase. Automatic retry in one hour.'}
  finally{active=false}
 }
 return {status,configure,run,busy:()=>active}
}
module.exports={create,enough,date,isHeavy}
module.exports.rotate=(businesses,last)=>{
 const cut=businesses.indexOf(last)+1
 return [...businesses.slice(cut),...businesses.slice(0,cut)]
}
