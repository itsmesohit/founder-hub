import {constants} from 'node:fs'
import {open,mkdir,realpath} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
export const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
export class EffectError extends Error{}
// Use write-through on open. FileHandle.sync() is unavailable in a
// permission-limited child, even when the file itself is permitted.
export function createDurable(file){
 if(!Number.isInteger(constants.O_SYNC)||constants.O_SYNC===0)throw new EffectError('A runtime with write-through file support is required.')
 return open(file,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|constants.O_SYNC,0o600)
}
export async function once(business,identity,verify,run){
 if(!/^[\w-]+$/.test(business))throw new EffectError('Invalid company.')
 const dir=resolve('.founder-'+business,'effects')
 await mkdir(dir,{recursive:true,mode:0o700})
 if(await realpath(dir)!==dir)throw new EffectError('Check the local receipt directory.')
 await verify()
 const key=hash(identity)
 const f=await createDurable(join(dir,key+'.jsonl')).catch(()=>{throw new EffectError('Existing or inaccessible receipt '+key.slice(0,12)+'. Reconcile before repeating. Nothing sent.')})
 const append=async receipt=>{await f.writeFile(JSON.stringify({at:new Date().toISOString(),...receipt})+'\n')}
 try{
  await append({status:'unconfirmed',key})
  await verify()
  const result=await run()
  if(!result?.id||!result.visibility)throw Error('Missing provider receipt')
  await append({status:'accepted',id:result.id,visibility:result.visibility})
  return result
 }catch{throw new EffectError('Action unconfirmed • receipt '+key.slice(0,12)+'. Check the destination. No automatic retry.')}
 finally{await f.close()}
}
export function mailBody(p,files=[]){
 const encode=s=>Buffer.from(s).toString('base64')
 const wrap=s=>s.match(/.{1,76}/g).join('\r\n')
 const text=['Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',wrap(encode(p.text))]
 const mime=['To: '+p.to,'Subject: =?UTF-8?B?'+encode(p.subject)+'?=','MIME-Version: 1.0']
 if(files.length){
  const boundary='fh-'+randomUUID()
  mime.push('Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,...text)
  let size=0
  for(const f of files){
   size+=f.size
   if(size>12000000||!/^([\w -]+\.)+[\w]+$/.test(f.name)||f.name.length>128||!['image/jpeg','image/png','text/plain','application/pdf'].includes(f.mime)||Buffer.from(f.data,'base64').toString('base64')!==f.data||Buffer.byteLength(f.data,'base64')!==f.size)throw new EffectError('Use reviewed, plainly named text, JPEG, PNG or PDF files up to 12 MB combined.')
   mime.push('--'+boundary,'Content-Type: '+f.mime,'Content-Disposition: attachment; filename="'+f.name+'"','Content-Transfer-Encoding: base64','',wrap(f.data))
  }
  mime.push('--'+boundary+'--')
 }else mime.push(...text)
 return Buffer.from(mime.join('\r\n')).toString('base64url')
}
