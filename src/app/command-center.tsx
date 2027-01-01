import React,{useState} from 'react'
import {agents,canDraft,studio} from '@/lib/agents'
import {pulse} from '@/lib/insights'
import type {Business} from '@/lib/model'
type Props={items:Business[],query:string,open:(c:Business,id:string)=>void,send:(c:Business,op:string,payload:any)=>Promise<void>}
const when=(at:number)=>new Date(at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' IST'
function Company({c,open,send}:{c:Business}&Pick<Props,'open'|'send'>){
 const s=studio(c),roles=agents(c).filter(canDraft).map(p=>p.name)
 const [manager,lead]=useState(roles[0]),[reviewer,review]=useState(roles.at(-1))
 const [goal,describe]=useState(''),[research,enable]=useState(false)
 const [message,say]=useState(''),[busy,wait]=useState(false)
 const score=pulse(c)
 const run=async(op:string,payload:any,ok:string)=>{
  if(busy)return false
  wait(true);say('')
  try{await send(c,op,payload);say(ok);return true}
  catch(e){say(e instanceof Error?e.message:'Could not save changes. Refresh and try again.');return false}
  finally{wait(false)}
 }
 const create=async(e:React.FormEvent<HTMLFormElement>)=>{
  e.preventDefault()
  const form=e.currentTarget,data=new FormData(form)
  const lines=(name:string)=>String(data.get(name)||'').split('\n').map(x=>x.trim()).filter(Boolean)
  const plan=research?{kind:'plan',queries:lines('queries'),origins:lines('origins'),target:Number(data.get('target')),region:'ALL',limit:5,cap:12,render:false,assisted:false,modelQueries:false,retain:true,grant:true,resume:false}:undefined
  const done=await run('mission',{manager,reviewer,goal,inputs:data.getAll('inputs'),budget:Number(data.get('budget')),repeat:data.get('repeat'),expiresDays:Number(data.get('days')),team:data.getAll('team'),includeMetrics:data.has('metrics'),autopilot:data.has('auto'),research:plan,authorize:data.has('authorize')},'Goal saved. Follow assignments in Agent logs.')
  if(done){form.reset();describe('');enable(false);form.closest('details')?.removeAttribute('open')}
 }
 const goals=s.missions||[]
 return <article className="opcard">
  <div className="subhead"><h2>{c.name}</h2><span className="tag">{s.paused||c.stage==='Paused'?'Paused':goals.filter(m=>m.phase!=='stopped').length+' active goals'}</span></div>
  <p className="intro">{score.summary}</p>
  <div className="callout">{score.issue} <button className="text" onClick={e=>{describe(score.issue);e.currentTarget.closest('article')!.querySelector('details')!.open=true}}>Use as goal</button></div>
  <details><summary>New managed goal</summary>
   <form className="form" onSubmit={create}>
    <label>Objective and acceptance criteria<textarea required minLength={5} maxLength={1600} value={goal} onChange={e=>describe(e.target.value)} rows={3} placeholder="Compare two onboarding flows and propose a measurable test."/></label>
    <div className="two"><label>Manager<select value={manager} onChange={e=>lead(e.target.value)}>{roles.map(n=><option key={n}>{n}</option>)}</select></label>
    <label>Independent reviewer<select value={reviewer} onChange={e=>review(e.target.value)}>{roles.map(n=><option key={n}>{n}</option>)}</select></label></div>
    <fieldset><legend>Specialists</legend>{roles.filter(r=>r!==manager&&r!==reviewer).map(r=><label className="tick" key={r}><input type="checkbox" name="team" value={r} defaultChecked/>{r}</label>)}</fieldset>
    <div className="two"><label>Schedule<select name="repeat"><option value="once">Once</option><option value="daily">Every 24 hours</option><option value="weekly">Every 7 days</option></select></label>
    <label>Expires in days<input type="number" required name="days" min={1} max={30} defaultValue={7}/></label></div>
    <label>Maximum jobs per cycle<input type="number" name="budget" required min={research?4:3} max={20} defaultValue={6}/></label>
    {c.tasks.some(t=>t.status==='Done'&&!t.diagnostic&&t.evidence)&&<details><summary>Include completed work</summary>
     <small>Choose up to three results for this team. Each selected title and the first 650 characters of its evidence go to the models. Files stay separate.</small>
     {c.tasks.filter(t=>t.status==='Done'&&!t.diagnostic&&t.evidence).map(t=><label key={t.id} className="tick"><input type="checkbox" name="inputs" value={t.id}/>{t.title} · {t.assignee}</label>)}
    </details>}
    <label className="tick"><input type="checkbox" name="metrics"/>Include this business’s seven-day summary in model requests</label>
    <label className="tick"><input type="checkbox" checked={research} onChange={e=>enable(e.target.checked)}/>Run a fixed public search before every cycle</label>
    {research&&<fieldset><legend>Search scope</legend><p>Enable research on the first selected specialist. Every cycle may send these queries, retrieve up to 12 pages and share excerpts with the selected roles. Provider fees can apply.</p>
     <label>Public queries, one per line, up to 8<textarea name="queries" required rows={2}/></label>
     <label>Approved origins, one per line, up to 24<textarea name="origins" required rows={2} placeholder="https://example.org"/></label>
     <label>Minimum distinct sites<input name="target" type="number" min={1} max={12} defaultValue={1} required/></label></fieldset>}
    <label className="tick"><input type="checkbox" name="auto"/>Finish internal work automatically when the independent reviewer returns PASS</label>
    <small>Cycles include planning, independent assignments, review and at most one revision. Repeats wait for the prior cycle to finish. Keep this PC awake and the app open. Publishing, code changes, messages and deployments need separate permissions.</small>
    <label className="tick"><input type="checkbox" required name="authorize"/>I authorize these model calls and selected searches for {c.name} until expiry. Provider usage may be billed.</label>
    <button className="primary" disabled={busy||roles.length<3||manager===reviewer}>Start goal</button>
   </form>
  </details>
  <details><summary>Business metrics · {s.metrics?.length||0} days</summary>
   <form className="form" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f);if(await run('metrics',{csv:d.get('csv'),replace:d.has('replace')},'Metrics saved'))f.reset()}}>
    <label>Paste daily CSV rows<textarea name="csv" required maxLength={75000} rows={4} placeholder={'day,currency,revenue,expense,visits,orders\n2026-12-01,INR,1200,450,300,9'}/></label>
    <small>One currency per business. Enter amounts in major units. Comparisons require two complete weeks.</small>
    <label className="tick"><input type="checkbox" name="replace"/>Replace existing dates in this import</label>
    <button className="secondary" disabled={busy}>Import rows</button>
    {s.metrics?.slice(0,14).map(r=><small key={r.day}>{r.day} · {r.currency} {(r.revenue/100).toFixed(2)} revenue · {(r.expense/100).toFixed(2)} expenses · {r.visits} visits · {r.orders} orders</small>)}
   </form>
  </details>
  <details><summary>Human team · {c.members.length}</summary>
   <form className="form" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f);if(await run('addContact',{name:d.get('name'),email:d.get('email')},'Local contact saved. Choose them in New task.'))f.reset()}}>
    <p>Add local assignees for this business. No invitations, account access or messages are sent. Mobile devices enroll separately.</p>
    <div className="two"><label>Name<input name="name" maxLength={48} required/></label><label>Email<input name="email" type="email" required maxLength={250}/></label></div>
    <button className="secondary" disabled={busy}>Add teammate</button>
   </form>
   {c.members.map(p=><div key={p.email} className="subhead"><span>{p.name} · {p.email}</span><button className="secondary" disabled={busy} onClick={()=>run('removeContact',{email:p.email},'Contact removed')}>Remove</button></div>)}
  </details>
  {c.tasks.filter(t=>t.feedback?.length&&['Blocked','In review'].includes(t.status)).map(t=><button key={t.id} className="taskRow" onClick={()=>open(c,t.id)}>Review notes · {t.title} ({t.feedback!.length})</button>)}
  {message&&<p role="status" className="callout">{message}</p>}
  {goals.map(m=><section key={m.id}>
   <div className="subhead"><strong>{m.goal}</strong><span className="tag">{m.phase}</span></div>
   <p>{m.manager} → {m.team.join(', ')} → {m.reviewer}</p>
   <small>Cycle {m.round} · {m.used}/{m.budget} jobs · {m.repeat} · {m.autopilot?'Internal completion':'Founder review'} · {m.phase==='sleep'?'Next '+when(m.next)+' · ':''}Expires {when(m.expires)}</small>
   {m.issue&&<p>{m.issue}</p>}
   {Array.from(new Set([m.prior,m.source,m.plan,...m.history,...m.steps.map(x=>x.id),m.review])).filter(Boolean).map(id=>{
    const t=c.tasks.find(x=>x.id===id)
    return t&&<button key={id} className="taskRow" onClick={()=>open(c,t.id)}><span className="flex1">{t.title}<small>{t.assignee} · {t.by}</small></span><span>{t.status}</span></button>
   })}
   {m.steps.filter(x=>!x.id).map(x=><p key={x.task}>{x.role} waiting for item {x.after} · {x.task}</p>)}
   {m.phase==='decision'&&<details><summary>Read final report</summary><div className="pre">{c.tasks.find(t=>t.id===m.review)?.evidence}</div><button disabled={busy} className="primary" onClick={()=>run('acceptCycle',{id:m.id},'Cycle accepted')}>Accept cycle</button></details>}
   {m.phase!=='stopped'&&<button disabled={busy} className="secondary" onClick={()=>run('stopMission',{id:m.id},'Authorization revoked. Check in-flight activity in Agent logs.')}>Stop goal</button>}
  </section>)}
 </article>
}
export function CommandCenter({items,query,open,send}:Props){
 const [focus,filter]=useState('all')
 const sorted=items.map(c=>({c,p:pulse(c)})).sort((a,b)=>b.p.blocked-a.p.blocked||b.p.late-a.p.late)
 const shown=sorted.filter(({c,p})=>(focus==='all'||focus==='issues'&&(p.blocked||p.late)||focus==='active'&&studio(c).missions?.some(m=>m.phase!=='stopped'))&&[c.name,p.issue,...(studio(c).missions||[]).map(m=>m.goal)].join(' ').toLowerCase().includes(query.toLowerCase()))
 return <div className="opcenter"><h2>Portfolio operations</h2><p className="intro">Blocked and overdue work comes first. Each company keeps its own goals, roles, metrics and permissions.</p>
 <div className="line">{[['all','All'],['issues','Needs attention'],['active','Active goals']].map(([id,name])=><button key={id} className={focus===id?'primary':'secondary'} onClick={()=>filter(id)}>{name}</button>)}</div>
 {!shown.length&&<p>No businesses match these filters.</p>}
 {shown.map(({c})=><Company key={c.id} c={c} open={open} send={send}/>)}</div>
}
