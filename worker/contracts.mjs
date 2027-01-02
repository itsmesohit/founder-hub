import {EffectError} from './effects.mjs'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {realpath,lstat} from 'node:fs/promises'
import {isAbsolute} from 'node:path'
const ok=v=>{if(!v)throw new EffectError('Connector disabled or contract mismatch. Check operation, schemas, secret alias, destination, executable and cost.')}
// Deliberately small closed schemas. Unsupported shapes need a reviewed adapter.
export function validate(schema,value){
 ok(schema&&value!==null&&!Array.isArray(value)&&typeof value==='object'&&JSON.stringify(value).length<=16000)
 ok(Object.keys(schema).length===Object.keys(value).length)
 for(const [k,type] of Object.entries(schema)){
  ok(/^[a-zA-Z][a-zA-Z0-9_]{0,50}$/.test(k)&&!/^(command|shell|args|host|url|endpoint|program|__proto__|constructor)$/i.test(k))
  ok(Object.hasOwn(value,k)&&['number','string','boolean'].includes(type)&&typeof value[k]===type&&(type!=='number'||Number.isFinite(value[k])))
 }
}
export async function contract(target,name,input){
 const m=target.manifest
 ok(target.enabled===true&&m?.operation===name&&m.input&&m.output&&Array.isArray(m.scopes)&&m.scopes.length&&m.scopes.every(x=>typeof x==='string'&&x.trim())&&['public','internal','restricted'].includes(m.dataClass)&&m.audit==='receipt'&&m.rollback&&m.cost)
 ok((target.key||'')===m.secretAlias&&(!target.key||/^FH_KEY_APP_[A-Z0-9_]+$/.test(target.key)))
 validate(m.input,input)
 const bin=target.module||target.command
 if(bin){
  ok(m.destination==='local'&&!target.url&&isAbsolute(bin)&&await realpath(bin)===bin&&(await lstat(bin)).isFile())
  const sha=createHash('sha256')
  for await(const b of createReadStream(bin))sha.update(b)
  ok(sha.digest('hex')===m.sha256)
  if(target.command)ok(JSON.stringify(target.args)===JSON.stringify(m.args)&&JSON.stringify(target.secrets||{})===JSON.stringify(m.secrets||{}))
 }else{
  const u=new URL(target.url)
  ok(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!u.search&&u.href===m.destination)
 }
 return value=>{validate(m.output,value);return value}
}
