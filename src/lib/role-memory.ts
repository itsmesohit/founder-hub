import {z} from 'zod'
import type {Profile} from './agents'
import type {Business} from './model'
export const categories=['Fact','Decision','Private note','Scratch'] as const
const schema=z.object({
 version:z.number().int().positive().optional(),id:z.string().uuid(),category:z.enum(categories),source:z.string().trim().min(1).max(120),body:z.string().trim().min(1).max(1500),
 updated:z.string().datetime(),expires:z.string().datetime().nullable(),include:z.boolean()
}).strict()
export const memories=z.array(schema).max(40).refine(rows=>new Set(rows.map(x=>x.id)).size===rows.length,'Duplicate memory entry')
export type Entry=z.infer<typeof schema>
// Names are immutable on this edition and unique within the business.
// The scoped key stays stable across startup, profile changes and reassignment.
// A copied company receives a new scope because it receives a different id.
export const roleId=(company:string,name:string)=>JSON.stringify([company,name])
export const activeEntries=(rows:Entry[]=[],now=Date.now())=>rows.filter(x=>(!x.expires||Date.parse(x.expires)>now)&&(x.category!=='Scratch'||Date.parse(x.updated)+86400000>now))
export function normalizeEntries(draft:unknown,existing:Entry[]=[],now=Date.now()){
 const parsed=memories.parse(draft)
 const date=new Date(now).toISOString()
 return parsed.map(x=>{
  const old=existing.find(m=>m.id===x.id)
  const same=old&&old.category===x.category&&old.body===x.body&&old.source===x.source&&old.include===x.include&&old.expires===x.expires
  if(same)return old
  const expiry=x.category==='Scratch'?new Date(now+86400000).toISOString():x.expires
  return {...x,version:(old?.version??(old?1:0))+1,include:x.category!=='Private note'&&x.include,updated:date,expires:expiry}
 }).filter(x=>!x.expires||Date.parse(x.expires)>now)
}
const tokenize=(s:string)=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]
// Build on demand from one live role. No long-lived copy or index on disk.
export function scopedSearch(rows:Entry[],query:string){
 const active=activeEntries(rows)
 const terms=tokenize(query)
 if(!terms.length)return active
 const index=new Map<string,Set<string>>()
 for(const item of active)for(const token of tokenize([item.category,item.source,item.body].join(' '))){
  if(!index.has(token))index.set(token,new Set())
  index.get(token)!.add(item.id)
 }
 return active.filter(x=>terms.every(q=>index.get(q)?.has(x.id)))
}
export function contextForRole(p?:Profile){
 if(!p)return ''
 return [p.memory,...activeEntries(p.entries).filter(x=>x.include&&x.category!=='Private note').map(x=>'['+x.category+' · '+x.source+'] '+x.body)].filter(Boolean).join('\n').slice(0,10000)
}
export function removePrivate(c:Business,input:string){
 let out=input
 for(const p of c.studio?.profiles||[]){
  const entries=[p.memory,...(p.entries||[]).map(e=>e.body)].flatMap(s=>[s,...s.split(/\r?\n/)])
  for(const txt of new Set(entries)){
   const value=txt.trim()
   if(value.length<6||!out.toLowerCase().includes(value.toLowerCase()))continue
   out=out.replace(new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),'[private context removed]')
  }
 }
 return out
}
