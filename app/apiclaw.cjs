'use strict'
// The desktop alone decrypts the shared provider key. Store only daily counts
// and throttling times in this ledger, independent of portfolio restoration.
const {DatabaseSync}=require('node:sqlite')
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto')
const {ensure,InputError}=require('./core.cjs')
const KEY='FH_KEY_APICLAW', URL='https://apiclaw.biz/chat/completions', MODEL='claude-opus-5-6', LIMIT=1000
const matches=p=>p?.secret===KEY&&p.format==='Chat Completions'&&p.endpoint===URL&&typeof p.model==='string'&&p.model.trim()&&p.model.length<=160
function checkScope(job,policy,payload){
 ensure(job&&policy.business===job.business&&payload.job===job.id,'APIClaw requires an active assignment.')
 const role=payload.agent===job.agent?job:job.action==='code'&&payload.agent===job.reviewer?.agent?job.reviewer:null
 const grant=policy.agents.find(a=>a.name===payload.agent)
 ensure(matches(role)&&matches(grant)&&grant.model===role.model&&payload.model===role.model,'APIClaw role, endpoint or model changed.')
 ensure(role===job||grant.tools.includes('review'),'Reviewer access is missing.')
}
function validate(content){
 if(typeof content==='string'){ensure(content.trim()&&Buffer.byteLength(content)<8000000,'Check the text length.');return}
 ensure(Array.isArray(content)&&content.length>=2&&content.length<=20&&content[0]?.type==='text'&&typeof content[0].text==='string','Check APIClaw content.')
 ensure(Buffer.byteLength(JSON.stringify(content))<=44000000,'Reduce the size of the attachments.')
 for(const part of content.slice(1)){
  const url=part?.image_url?.url
  ensure(part?.type==='image_url'&&typeof url==='string'&&/^data:(?:image\/(?:jpeg|png|webp|gif)|application\/pdf);base64,[a-zA-Z0-9+/]+=*$/u.test(url),'Use inline images or PDFs for APIClaw.')
 }
}
function openAccount(dir,safe,{clock=()=>Date.now(),request=(...args)=>fetch(...args)}={}){
 const keyfile=path.join(dir,'apiclaw.bin')
 const db=new DatabaseSync(path.join(dir,'apiclaw.sqlite'),{allowExtension:false})
 db.exec('PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF; CREATE TABLE IF NOT EXISTS usage(day TEXT PRIMARY KEY,n INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,cap INTEGER NOT NULL,hold INTEGER NOT NULL); INSERT OR IGNORE INTO settings VALUES(1,1000,0)')
 const stmt=db.prepare('INSERT INTO usage(day,n) SELECT ?,1 WHERE (SELECT cap FROM settings WHERE id=1)>0 ON CONFLICT(day) DO UPDATE SET n=n+1 WHERE n<(SELECT cap FROM settings WHERE id=1) AND n<1000 RETURNING n')
 db.exec("CREATE TABLE IF NOT EXISTS outcome(id INTEGER PRIMARY KEY,at INTEGER NOT NULL,result TEXT NOT NULL)")
 const expire=()=>db.prepare('DELETE FROM outcome WHERE at<=?').run(clock()-86400000)
 const remember=result=>db.prepare('INSERT OR REPLACE INTO outcome(id,at,result) VALUES(1,?,?)').run(clock(),result)
 expire()
 let inflight=0
 function readKey(){
  ensure(fs.existsSync(keyfile),'Save your APIClaw key under Connections first.')
  ensure(safe.isEncryptionAvailable(),'Windows credential protection unavailable.')
  try{return safe.decryptString(fs.readFileSync(keyfile))}
  catch{throw new InputError('Cannot open your APIClaw key. Save it again in this Windows account.')}
 }
 function save(raw){
  ensure(!inflight,'Wait for the current request to finish.')
  ensure(typeof raw==='string'&&/^[\x21-\x7e]{6,8192}$/.test(raw.trim())&&!/^(?:your_api_key|bearer|api_key|fh_key_apiclaw|replace_me)$/i.test(raw.trim()),'Paste only your actual APIClaw key.')
  ensure(safe.isEncryptionAvailable(),'Windows credential protection unavailable.')
  const tmp=keyfile+'.'+randomUUID()+'.tmp'
  try{
   fs.writeFileSync(tmp,safe.encryptString(raw.trim()),{flag:'wx',mode:0o600})
   db.exec('DELETE FROM outcome')
   fs.renameSync(tmp,keyfile)
  }finally{fs.rmSync(tmp,{force:true})}
 }
 function state(){
  const now=clock(),day=new Date(now).toISOString().slice(0,10),reset=Date.parse(day+'T00:00:00Z')+86400000
  const {cap,hold}=db.prepare('SELECT cap,hold FROM settings WHERE id=1').get()
  ensure(Number.isInteger(cap)&&cap>=0&&cap<=LIMIT,'Check the local APIClaw usage ledger.')
  const used=db.prepare('SELECT n FROM usage WHERE day=?').get(day)?.n??0
  const left=Math.max(0,cap-used),saved=fs.existsSync(keyfile)
  const reason=!saved?'Save your APIClaw key under Connections.':!cap?'APIClaw is paused. Increase the local limit in Connections.':!left?'Local APIClaw limit reached. Resets at 00:00 UTC (05:30 IST).':hold>now?'APIClaw requests paused until '+new Date(hold).toISOString()+'. Check the provider limit.':''
  const outcome=saved?db.prepare('SELECT at,result FROM outcome WHERE at>?').get(now-86400000):undefined
  return {cap,used,left,day,reset,saved,hold,reason,model:MODEL,inflight:inflight>0,requests:inflight,outcome}
 }
 async function send(model,content,signal,reserved=false){
  ensure(reserved||!inflight,'A model request is already running.')
  validate(content)
  ensure(typeof model==='string'&&model.trim().length>0&&model.length<=160,'Check the APIClaw model.')
  const key=readKey()
  const body=JSON.stringify({model,messages:[{role:'user',content:typeof content==='string'?content:content.map((p,i)=>i?{type:'image_url',image_url:{url:p.image_url.url}}:{type:'text',text:p.text})}]})
  const s=state()
  ensure(!s.reason,s.reason)
  // Count each attempt before sending. Never automatically replay ambiguous requests.
  ensure(stmt.get(s.day),'Daily APIClaw limit reached.')
  inflight++
  let result='No response confirmed'
  try{
   remember(result)
   const r=await request(URL,{method:'POST',redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(120000)]):AbortSignal.timeout(120000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},body})
   if(!r.ok)result='HTTP '+Number(r.status)
   if(r.status===429){
    const retry=r.headers.get('retry-after'),now=clock()
    const until=retry&&/^\d+$/.test(retry)?now+Number(retry)*1000:Date.parse(retry||'')||now+60000
    db.prepare('UPDATE settings SET hold=max(hold,?) WHERE id=1').run(Math.min(s.reset,Math.max(now+60000,until)))
    throw new InputError('APIClaw returned 429. Check the plan and provider usage. The request was not retried.')
   }
   ensure(r.ok,'APIClaw HTTP '+r.status+'. '+([401,403].includes(r.status)?'Check your API key and plan access.':[400,404,422].includes(r.status)?'Check model availability, endpoint and file support.':'Check provider activity before retrying.'))
   const reader=r.body?.getReader()
   ensure(reader,'APIClaw returned an empty response.')
   let n=0,parts=[]
   for(;;){
    const {value,done}=await reader.read()
    if(done)break
    n+=value.length
    if(n>4000000){await reader.cancel();throw new InputError('APIClaw response exceeds the local size limit.')}
    parts.push(value)
   }
   const raw=JSON.parse(Buffer.concat(parts).toString('utf8')).choices?.[0]?.message?.content
   const text=Array.isArray(raw)?raw.map(p=>p?.type==='text'?p.text:'').join('\n'):raw
   ensure(typeof text==='string'&&text.trim(),'APIClaw returned no assistant text. Check the model and file support.')
   result='Response received'
   return text.replaceAll(key,'[redacted]')
  }catch(e){
   if(e instanceof InputError)throw e
   throw new InputError('APIClaw connection or response failed. Verify the provider usage before retrying.')
  }finally{inflight--;try{remember(result)}catch{}}
 }
 return {state,save,send,expire,close:()=>db.close(),
  forget(){ensure(!inflight,'Wait for the request to finish.');fs.rmSync(keyfile,{force:true});db.exec('DELETE FROM outcome')},
  setLimit(n){ensure(Number.isInteger(n)&&n>=0&&n<=LIMIT,'Use a daily limit from 0 to 1,000.');db.prepare('UPDATE settings SET cap=? WHERE id=1').run(n)}
 }
}
module.exports={openAccount,checkScope,KEY,URL,MODEL}
