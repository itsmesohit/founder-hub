import {pilotStatus} from '../lib/insights'
import {useState} from 'react'
import {active,flag,priorities,today,waiting,type Business,type Task} from '../lib/model'
export function watchlist(items:Business[],at=Date.now()){
 const rank=(t:Task)=>priorities.indexOf(t.priority)*10+(t.status==='Blocked'?6:0)+(t.due&&t.due<today()?4:0)
 return items.flatMap(c=>c.tasks.filter(active).map(t=>{
  const age=Math.max(0,Math.floor((at-Date.parse(t.updated))/3600000))
  const blocked=waiting(t,c)
  const reason=flag(t)||(blocked?'Waiting for dependency':t.queued?'Worker queued':t.status)
  return {c,t,age,reason,score:rank(t),owner:t.assignee||'Founder',evidence:t.planStep?.evidence||c.measure||'Attach a verifiable result',
    next:t.due||t.planStep?.check||new Date(Date.parse(t.updated)+86400000).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}
 })).sort((x,y)=>y.score-x.score||y.age-x.age)
}
export function Operations({items,open}:{items:Business[],open:(k:string,c:Business,id:string)=>void}){
 const [mode,set]=useState(()=>localStorage.getItem('fh-digest')||'off')
 const list=watchlist(items)
 const decisions=list.filter(x=>['Blocked','In review'].includes(x.t.status))
 const top=decisions.slice(0,3)
 const quiet=list.filter(x=>['Check job','Check worker'].includes(x.reason))
 const day=today(),monday=new Date(day)
 monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7)
 const period=mode==='daily'?day:monday.toISOString().slice(0,10)
 const [seen,mark]=useState(()=>localStorage.getItem('fh-last-review'))
 const due=mode!=='off'&&seen!==mode+period
 return <details className="callout" open={due||undefined}>
 <summary>Founder review · {list.length} open · {decisions.filter(x=>x.t.status==='Blocked').length} blocked · {quiet.length} need a worker check {due?'· Digest ready':''}</summary>
 <div className="line"><label>Show on this dashboard<select value={mode} onChange={e=>{localStorage.setItem('fh-digest',e.target.value);set(e.target.value)}}>
 <option value="off">On demand</option><option value="daily">Daily digest</option><option value="weekly">Weekly review</option></select></label>
 {due&&<button className="secondary" onClick={()=>{localStorage.setItem('fh-last-review',mode+period);mark(mode+period)}}>Dismiss this digest</button>}</div>
 {list.some(x=>x.t.details.endsWith('Local draft. No publication permission.'))&&<details><summary>Editorial calendar</summary>
 {list.filter(x=>x.t.details.endsWith('Local draft. No publication permission.')).sort((a,b)=>a.t.due.localeCompare(b.t.due)).map(({c,t})=><button className="taskRow" key={c.id+t.id} onClick={()=>open('details',c,t.id)}>{t.due} · {c.name} · {t.title}</button>)}</details>}
 {top.length>0&&<h3>Top decisions</h3>}
 {[...top,...list.filter(x=>!top.includes(x))].map(({c,t,reason,next,age,owner,evidence},index)=><div key={c.id+t.id}>
 {index===top.length&&<h3>Other open work</h3>}
 <button className="taskRow" onClick={()=>open('details',c,t.id)}><span style={{textAlign:'left'}}><b>{c.name} · {t.title}</b>
 <small>{owner} · {reason} · {age}h since update · Check {next}</small><small>Evidence goal · {evidence}</small></span></button></div>)}
 {!list.length&&<p>No open assignments.</p>}
 <h3>Rollout review</h3>
 {items.some(c=>c.tasks.some(t=>t.status==='Blocked'&&t.priority==='Urgent'))&&<p role="alert">Hold expansion. Resolve urgent blockers before adding another business.</p>}
 {items.filter(c=>c.stage==='Active'||c.stage==='Pilot'||['b01-example-shop','b03-demo'].includes(c.id)).map(c=><p key={c.id}><b>{c.name}</b> · {c.goal||'Set a goal first'}<br/>
 <small>{c.measure} · {c.studio?.dailyLimit??250} daily model attempts · Stop owner · Founder · {pilotStatus(c)}. {c.studio?.pilot?.fallback||'Record checks under Operations before expanding.'}</small></p>)}
 </details>
}
