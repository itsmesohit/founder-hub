'use strict'
const fs=require('node:fs'),path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {createHash,randomUUID}=require('node:crypto')
function fingerprint(db){
 const digest=createHash('sha256')
 let records=0,files=0
 for(const r of db.prepare('SELECT id,revision,data FROM portfolio ORDER BY id').iterate()){
  digest.update(JSON.stringify([r.id,r.revision,r.data]))
  records++
 }
 for(const b of db.prepare('SELECT id,content FROM blobs ORDER BY id').iterate()){
  digest.update(JSON.stringify([b.id,b.content.length])).update(b.content)
  files++
 }
 if(!records||!db.prepare("SELECT 1 FROM portfolio WHERE id='owner'").get())throw Error('Incomplete workspace')
 return {records,files,sha256:digest.digest('hex')}
}
function inspect(db){
 db.exec('PRAGMA trusted_schema=OFF')
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA user_version').get().user_version!==1)throw Error('Incompatible workspace')
}
function checkSnapshot(file,expected){
 const db=new DatabaseSync(file,{readOnly:true,allowExtension:false})
 try{
  inspect(db)
  const authority=['run_log','run_grants','job_leases','checked_claims','local_identity']
  if(fingerprint(db).sha256!==expected||authority.some(table=>db.prepare('SELECT 1 FROM '+table+' LIMIT 1').get())||
    db.prepare('SELECT paused FROM run_settings WHERE id=1').get()?.paused!==1)throw Error('Rollback check failed')
 }finally{db.close()}
}
async function openProfile(base,version,hub,gate){
 const file=path.join(base,'portfolio.sqlite'),stamp=path.join(base,'local-version')
 const old=fs.existsSync(stamp)?fs.readFileSync(stamp,'utf8').trim():'unversioned'
 const valid=/^\d+\.\d+\.\d+$/
 if(!valid.test(version)||old!=='unversioned'&&!valid.test(old))throw Error('Invalid application version')
 if(old!=='unversioned'&&old.localeCompare(version,'en',{numeric:true})>0)throw Error('Use a separate rollback profile')
 const exists=fs.existsSync(file)
 if(!exists&&fs.existsSync(stamp))throw Error('Missing workspace')
 let receipt
 if(exists&&old!==version){
  gate.block()
  const dir=path.join(base,'rollback',randomUUID())
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  const out=path.join(dir,'portfolio.sqlite')
  const db=new DatabaseSync(file,{readOnly:true,allowExtension:false})
  let copy
  try{
   inspect(db)
   const before=fingerprint(db)
   db.prepare('VACUUM INTO ?').run(out)
   copy=new DatabaseSync(out,{allowExtension:false})
   inspect(copy)
   if(fingerprint(copy).sha256!==before.sha256)throw Error('Snapshot mismatch')
   copy.exec('PRAGMA secure_delete=ON; BEGIN IMMEDIATE')
   if(copy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='run_log'").get())copy.exec('DELETE FROM run_log')
   copy.exec('CREATE TABLE IF NOT EXISTS run_settings(id INTEGER PRIMARY KEY,paused INTEGER NOT NULL); INSERT OR REPLACE INTO run_settings VALUES(1,1)')
   await hub.sanitizeSnapshot(copy)
   copy.exec('COMMIT; VACUUM')
   receipt={from:old,to:version,at:new Date().toISOString(),...fingerprint(copy)}
  }catch(e){copy?.close();copy=null;fs.rmSync(dir,{recursive:true,force:true});throw e}
  finally{copy?.close();db.close()}
  checkSnapshot(out,receipt.sha256)
  fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify(receipt,null,2),{mode:0o600,flag:'wx',flush:true})
 }
 hub.init(base)
 try{
  if(gate.stopped)await hub.pauseAutomatic(true)
  if(receipt){
   // Older signatures do not cover dispatch mode. Never re-sign a pending action.
   await hub.restoreJournal()
   hub.database().prepare("UPDATE run_grants SET expires=0 WHERE run IN (SELECT run FROM run_log WHERE started='' AND closed='')").run()
   await hub.releaseExpired()
  }
  if(old!==version){
   const tmp=stamp+'.'+randomUUID()
   fs.writeFileSync(tmp,version,{mode:0o600,flag:'wx',flush:true})
   fs.renameSync(tmp,stamp)
  }
 }catch(e){hub.close();throw e}
 return receipt
}
module.exports={openProfile,checkSnapshot}
