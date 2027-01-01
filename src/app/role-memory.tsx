import {useState,useEffect} from 'react'
import {related} from '@/lib/insights'
import {type Entry,categories,activeEntries} from '@/lib/role-memory'
export function MemoryRecords({initial,agent}:{initial:Entry[],agent:string}){
 const [rows,setRows]=useState(()=>activeEntries(initial))
 const [query,search]=useState('')
 const [allow,setAllow]=useState(false)
 const [message,setMessage]=useState('')
 useEffect(()=>{const timer=setInterval(()=>setRows(r=>activeEntries(r)),30000);return()=>clearInterval(timer)},[])
 const update=(id:string,changes:Partial<Entry>)=>setRows(r=>r.map(x=>x.id===id?{...x,...changes}:x))
 const add=()=>{setRows(r=>[{id:crypto.randomUUID(),updated:new Date().toISOString(),category:'Fact',source:'Founder',body:'',include:false,expires:null},...r]);search('')}
 return <details className="agentFields">
 <summary>Memory records · {rows.length} / 40</summary>
 <input type="hidden" name="entries" value={JSON.stringify(rows)}/>
 <small>Search within this role. Edits replace the current record on Save profile. Existing backups are separate. Private notes stay out of model requests. Scratch expires after 24 hours.</small>
 <input type="search" aria-label="Search this agent’s memory" placeholder="Search words in this role" value={query} onChange={e=>search(e.target.value)}/>
 <button className="secondary" type="button" onClick={add} disabled={rows.length>=40}>Add memory</button>
 {query&&<small>Ranked by matching words in the source and record. Expired items are excluded.</small>}
 {(query?related(rows,query).map(d=>d.item):rows).map(r=><section key={r.id} className="agentFields">
 <div className="two"><label>Kind · revision {r.version??1}<select value={r.category} onChange={e=>update(r.id,{category:e.target.value as Entry['category'],include:false,expires:null})}>{categories.map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Source<input value={r.source} maxLength={120} onChange={e=>update(r.id,{source:e.target.value})}/></label></div>
 <textarea aria-label="Memory text" rows={3} value={r.body} maxLength={1500} placeholder="One fact, decision or note" onChange={e=>update(r.id,{body:e.target.value})}/>
 <small>Updated {new Date(r.updated).toLocaleString()} {r.expires?' · Expires '+new Date(r.expires).toLocaleString():''}</small>
 {r.category!=='Private note'&&<label className="tick"><input type="checkbox" checked={r.include} onChange={e=>update(r.id,{include:e.target.checked})}/>Include in this role’s model context</label>}
 <button className="text" type="button" onClick={()=>setRows(list=>list.filter(x=>x.id!==r.id))}>Remove record</button>
 </section>)}
 {rows.length>0&&<><label className="tick"><input type="checkbox" checked={allow} onChange={e=>setAllow(e.target.checked)}/>Allow copying matching records for {agent||'this agent'} to the system clipboard, including private notes</label>
 <button type="button" className="secondary" disabled={!allow} onClick={async()=>{try{await navigator.clipboard.writeText(JSON.stringify(query?related(rows,query).map(d=>d.item):rows,null,2));setMessage('Copied. Protect your clipboard history.')}catch{setMessage('Clipboard not available.')}setAllow(false)}}>Copy visible records</button><small>{message}</small></>}
 </details>
}
