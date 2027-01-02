// Portable archives contain validated records and original file bytes, never
// arbitrary SQLite pages, credentials, subscriptions, or a runnable queue.
import {createCipheriv,createDecipheriv,createHash,randomBytes,scrypt} from 'node:crypto'
import {open,unlink} from 'node:fs/promises'
import type {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import type {Business} from './lib/model'
import {studio} from './lib/agents'
import {prepareCopy} from './transfer'
import {pack} from './lib/store'

const MAGIC=Buffer.from('FHSAFE01')
const SALT=16, IV=12, HEADER=MAGIC.length+SALT+IV, TAG=16
const MAX_BYTES=256*1024*1024
const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex')
const amount=z.number().int().min(0).max(1000)
const usageSchema=z.object({day:z.string().date(),device:amount,companies:z.array(z.object({
 id:z.string().max(100),limit:amount.optional(),
 tasks:z.array(z.object({id:z.string().max(100),used:amount})).max(1000),
 roles:z.array(z.object({name:z.string().max(48),used:amount,roleLimit:amount.optional(),jobLimit:amount.optional()})).max(32)
})).max(100)})
const meta=z.object({
 usage:usageSchema.optional(),
 version:z.literal(1),date:z.string().datetime(),snapshot:z.string().uuid(),
 companies:z.array(z.unknown()).min(1).max(100),
 files:z.array(z.object({company:z.string(),id:z.string(),size:z.number().int().positive(),sha256:z.string().regex(/^[0-9a-f]{64}$/),body:z.string()}))
})
function derive(pass:string,salt:Buffer){
 if(typeof pass!=='string'||pass.trim().length<12||pass.length>256)throw Error('Passphrase must be 12–256 characters')
 return new Promise<Buffer>((resolve,reject)=>scrypt(pass,salt,32,{N:32768,r:8,p:3,maxmem:67108864},(err,key)=>err?reject(err):resolve(key)))
}
async function seal(data:Buffer,pass:string){
 const salt=randomBytes(SALT),iv=randomBytes(IV)
 const header=Buffer.concat([MAGIC,salt,iv]),key=await derive(pass,salt)
 try{
  const cipher=createCipheriv('aes-256-gcm',key,iv)
  cipher.setAAD(header)
  return Buffer.concat([header,cipher.update(data),cipher.final(),cipher.getAuthTag()])
 }finally{key.fill(0);data.fill(0)}
}
async function load(file:string,pass:string){
 const fd=await open(file,'r')
 let bytes:Buffer
 try{
  const st=await fd.stat()
  if(!st.isFile()||st.size>MAX_BYTES+HEADER+TAG||st.size<=HEADER+TAG)throw Error('Invalid archive size')
  bytes=await fd.readFile()
  if(bytes.length!==st.size||!bytes.subarray(0,MAGIC.length).equals(MAGIC))throw Error('Unknown archive')
 }finally{await fd.close()}
 const key=await derive(pass,bytes.subarray(MAGIC.length,HEADER-IV))
 try{
  const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(HEADER-IV,HEADER))
  cipher.setAAD(bytes.subarray(0,HEADER))
  cipher.setAuthTag(bytes.subarray(-TAG))
  const plain=Buffer.concat([cipher.update(bytes.subarray(HEADER,-TAG)),cipher.final()])
  try{return meta.parse(JSON.parse(plain.toString('utf8')))}finally{plain.fill(0)}
 }finally{key.fill(0)}
}
const summary=(companies:Business[])=>{
 const total=(n:(c:Business)=>number)=>companies.reduce((count,c)=>count+n(c),0)
 return {businesses:companies.length,tasks:total(c=>c.tasks.length),ideas:total(c=>c.ideas.length),
  notes:total(c=>c.notes.length),roles:total(c=>studio(c).profiles.length),files:total(c=>c.files.length),
  bytes:total(c=>c.files.reduce((sum,f)=>sum+f.size,0))}
}
function deviceTotal(d:DatabaseSync,day:string){
 const row=d.prepare('SELECT COALESCE((SELECT sum(attempts) FROM model_attempts WHERE day=?),0)+(SELECT count(*) FROM checked_claims WHERE day=? AND reserved=1) n').get(day,day)!
 return Number(row.n)
}
export async function createPortable(d:DatabaseSync,companies:Business[],file:string,pass:string){
 const original=summary(companies)
 if(original.bytes>160*1024*1024)throw Error('Attachment limit')
 const files:z.infer<typeof meta>['files']=[]
 const get=d.prepare('SELECT content FROM blobs WHERE id=?')
 const clean=companies.map(c=>{
  for(const f of c.files){
   const raw=get.get((f.sourceBusiness||c.id)+'/'+f.id)?.content
   if(!(raw instanceof Uint8Array)||raw.byteLength!==f.size)throw Error('Missing attachment')
   files.push({company:c.id,id:f.id,sha256:hash(raw),size:f.size,body:Buffer.from(raw).toString('base64')})
  }
  const profiles=studio(c).profiles.map(({name,parent,instructions,memory,history,entries,skills})=>({name,parent,instructions,memory,history,entries:entries?.filter(x=>x.category!=='Scratch'),skills:skills?.map(({name,body})=>({name,body}))}))
  return {...c,log:[],members:[],studio:{profiles,facts:studio(c).facts,experiments:studio(c).experiments,corrections:studio(c).corrections,book:studio(c).book,metrics:studio(c).metrics},tasks:c.tasks.map(({candidate,...t})=>({...t,queued:t.queued?true:undefined}))}
 })
 const date=new Date().toISOString(),day=date.slice(0,10)
 const usage={day,device:deviceTotal(d,day),companies:companies.map(c=>{
  const s=studio(c),carry=s.carry?.day===day?s.carry:undefined
  const tasks=new Map<string,number>(carry?.tasks.map(x=>[x.id,x.used]))
  const roles=new Map<string,number>(carry?.roles.map(x=>[x.name,x.used]))
  const add=(map:Map<string,number>,key:string,n:number)=>map.set(key,(map.get(key)??0)+n)
  for(const row of d.prepare('SELECT task,attempts FROM model_attempts WHERE day=? AND business=?').all(day,c.id))add(tasks,String(row.task),Number(row.attempts))
  for(const row of d.prepare('SELECT role,attempts FROM role_attempts WHERE day=? AND business=?').all(day,c.id))add(roles,String(row.role),Number(row.attempts))
  for(const row of d.prepare('SELECT x.artifact,g.agent FROM checked_claims x JOIN run_grants g ON g.run=x.run WHERE x.day=? AND x.business=? AND x.reserved=1').all(day,c.id)){
   add(tasks,String(row.artifact),1);add(roles,String(row.agent),1)
  }
  return {id:c.id,limit:s.dailyLimit,tasks:Array.from(tasks,([id,used])=>({id,used})),
   roles:s.profiles.map(({name,roleLimit,jobLimit})=>({name,used:roles.get(name)??0,roleLimit,jobLimit}))}
 })}
 const archive={version:1,date,usage,snapshot:crypto.randomUUID(),companies:clean,files}
 const bytes=Buffer.from(JSON.stringify(archive))
 if(bytes.length>MAX_BYTES)throw Error('Archive too large')
 const encrypted=await seal(bytes,pass)
 const fd=await open(file,'wx',0o600)
 try{
  try{await fd.writeFile(encrypted);await fd.sync()}finally{await fd.close()}
  const checked=await inspectPortable(file,pass)
  if(checked.snapshot!==archive.snapshot||JSON.stringify(checked.summary)!==JSON.stringify(original))throw Error('Verification failed')
  return checked.summary
 }catch(e){await unlink(file).catch(()=>{});throw e}
}
export async function inspectPortable(file:string,pass:string){
 const archive=await load(file,pass)
 const files=new Map(archive.files.map(f=>[f.company+'/'+f.id,f]))
 if(files.size!==archive.files.length)throw Error('Duplicate attachment')
 const records=await prepareCopy({owner:true,companies:archive.companies},async(company,id)=>{
  const key=company+'/'+id,f=files.get(key)
  if(!f)throw Error('Missing attachment')
  const bytes=Buffer.from(f.body,'base64')
  if(f.size!==bytes.length||hash(bytes)!==f.sha256)throw Error('Attachment verification failed')
  files.delete(key)
  return bytes
 })
 if(files.size||new Set(records.map(r=>r.source)).size!==records.length)throw Error('Invalid manifest')
 for(const {copy,source} of records){
  copy.studio={paused:true,facts:studio(copy).facts,experiments:studio(copy).experiments,corrections:studio(copy).corrections,book:studio(copy).book,metrics:studio(copy).metrics,runs:[],profiles:studio(copy).profiles.map(p=>({...p,secret:'',endpoint:'',model:'',format:'ChatGPT',tools:[]}))}
  if(archive.usage){
   const previous=archive.usage.companies.find(x=>x.id===source)
   if(!previous||archive.usage.day!==archive.date.slice(0,10))throw Error('Missing allowance record')
   copy.studio.dailyLimit=previous.limit
   for(const p of copy.studio.profiles){
    const limits=previous.roles.find(x=>x.name===p.name)
    if(!limits)throw Error('Missing role usage')
    p.roleLimit=limits.roleLimit;p.jobLimit=limits.jobLimit
   }
   copy.studio.carry={day:archive.usage.day,tasks:previous.tasks,roles:previous.roles.map(({name,used})=>({name,used}))}
  }
  if(new Set(copy.tasks.map(t=>t.id)).size!==copy.tasks.length)throw Error('Duplicate task')
  if(new Set(studio(copy).profiles.map(a=>a.name)).size!==studio(copy).profiles.length)throw Error('Duplicate role')
  copy.log=[]
  await pack(copy)
 }
 return {usage:archive.usage,date:archive.date,snapshot:archive.snapshot,records,summary:summary(records.map(r=>r.copy))}
}
// This is only called with an in-memory verified archive in the main process.
// Every restored business gets an independent ID and its own attachment bytes.
export async function restorePortable(d:DatabaseSync,saved:Awaited<ReturnType<typeof inspectPortable>>){
 d.exec('BEGIN IMMEDIATE')
 try{
  const tag='portable/'+saved.snapshot
  if(d.prepare('SELECT 1 FROM imports WHERE source=?').get(tag))throw Error('Already restored')
  const add=d.prepare("INSERT INTO portfolio VALUES(?,'local',0,?)")
  const insert=d.prepare('INSERT INTO blobs VALUES(?,?)')
  const get=d.prepare('SELECT content FROM blobs WHERE id=?')
  for(const {copy,files} of saved.records){
   const encoded=await pack(copy)
   add.run(copy.id,encoded)
   if(d.prepare('SELECT data FROM portfolio WHERE id=?').get(copy.id)?.data!==encoded)throw Error('Record mismatch')
   for(const f of files){
    const k=copy.id+'/'+f.id
    insert.run(k,f.bytes)
    const read=get.get(k)?.content
    if(!(read instanceof Uint8Array)||hash(read)!==hash(f.bytes))throw Error('Write verification failed')
   }
  }
  const day=new Date().toISOString().slice(0,10)
  if(saved.usage?.day===day){
   // Apply a floor once to the device total. A local restore must not count the same calls twice.
   const missing=saved.usage.device-deviceTotal(d,day)
   if(missing>0)d.prepare('INSERT INTO model_attempts VALUES(?,?,?,?)').run(day,'!recovery',saved.snapshot,missing)
  }
  d.prepare('INSERT INTO imports VALUES(?,?)').run(tag,saved.records[0].copy.id)
  d.exec('COMMIT')
  return saved.summary
 }catch(e){if(d.isTransaction)d.exec('ROLLBACK');throw e}
}
