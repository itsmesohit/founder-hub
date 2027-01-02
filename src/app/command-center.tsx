import {supportDraft,feedbackGroups,currentFacts,lessons,dailyReport,documentation,findRelated,graph,feedbackSummary,observationText} from '@/lib/intelligence'
import React,{useState} from 'react'
import {agents,canDraft,studio} from '@/lib/agents'
import {tracePassages,comparisonSheet,sourceReview,supportedBrief,intentGroups} from '@/lib/research'
import {operatingPlan,pilotStatus,rolloutSteps,comparison,ranked,marketSignals,pulse,weeklyExperiment,trialStatus,type Assessment,type Comparison,type Trial} from '@/lib/insights'
import {today,type Business} from '@/lib/model'
import {reconciliation} from '@/lib/settlements'
type Props={items:Business[],query:string,open:(c:Business,id:string)=>void,send:(c:Business,op:string,payload:any)=>Promise<void>}
const when=(at:number)=>new Date(at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' IST'
function ComparePlans({prior,baseline,orders,visits,busy,save}:{prior?:Trial,baseline:string,orders:number,visits:number,busy:boolean,save:(v:Comparison)=>void}){
 const [preview,show]=useState<Comparison>()
 const [error,warn]=useState('')
 if(prior&&!prior.result)return <p>Record the previous outcome before comparing follow-up proposals.</p>
 return <details><summary>Compare two proposals</summary>
  <p>Use your estimates. Rank by expected lift in basis points multiplied by confidence and divided by hours. One hundred basis points equals one percentage point. The experiment target remains 0.5 percentage points.</p>
  {prior&&<p>Last test · {prior.proposal} · {trialStatus(prior)} · {prior.result?.reference}</p>}
  <form className="form" onChange={()=>show(undefined)} onSubmit={e=>{
   e.preventDefault()
   const form=new FormData(e.currentTarget)
   const options=[0,1].map(i=>({proposal:form.get('proposal'+i),effect:Number(form.get('effect'+i)),
    confidence:Number(form.get('confidence'+i)),hours:Number(form.get('hours'+i)),unknown:form.get('unknown'+i)}))
   const v=comparison.safeParse({options,baseline,orders,visits,after:prior?.id||'',reason:form.get('reason')})
   if(v.success){show(v.data);warn('')}else warn('Enter distinct proposals and review the required estimates.')
  }}>
   {[0,1].map(i=><fieldset key={i}><legend>Option {i+1}</legend>
    <label>Hypothesis and test<textarea name={'proposal'+i} minLength={5} maxLength={500} required/></label>
    <label>Expected lift in basis points<input type="number" min={1} max={10000} name={'effect'+i} required/></label>
    <label>Confidence in percent<input type="number" min={1} max={100} name={'confidence'+i} required/></label>
    <label>Hours required<input type="number" min={1} max={1000} name={'hours'+i} required/></label>
    <label>Key uncertainty<input name={'unknown'+i} required minLength={3} maxLength={240}/></label>
   </fieldset>)}
   <label>{prior?'What did the previous measurement change?':'Evidence behind these estimates'}<textarea name="reason" required minLength={5} maxLength={400}/></label>
   <button disabled={busy} className="secondary">Rank options</button>
   {error&&<small>{error}</small>}
  </form>
  {preview&&<section>
   {ranked(preview.options).map((x,i)=><p key={i}>{i+1}. {x.proposal} · {x.score.toFixed(2)} weighted basis points per hour · Unknown · {x.unknown}</p>)}
   <button className="secondary" disabled={busy} onClick={()=>save(preview)}>Save top option and baseline</button>
  </section>}
 </details>
}
function Company({c,open,send}:{c:Business}&Pick<Props,'open'|'send'>){
 const s=studio(c),roles=agents(c).filter(canDraft).map(p=>p.name)
 const [manager,lead]=useState(roles[0]),[reviewer,review]=useState(roles.at(-1))
 const [goal,describe]=useState(''),[research,enable]=useState(false)
 const [message,say]=useState(''),[busy,wait]=useState(false)
 const [question,ask]=useState('')
 const suggestion=question? supportDraft(c,question):undefined
 const [term,search]=useState(''),[raw,feedback]=useState('')
 const plan=operatingPlan(c),planning=s.planning,scheduled=!!planning&&planning.until>Date.now()&&!planning.held
 const score=pulse(c),experiment=weeklyExperiment(c),balance=reconciliation(s.metrics,s.book,today())
 const [signalId,selectSignal]=useState('')
 const signals=marketSignals(c),signal=signals.find(x=>x.receipt===signalId)
 const comments=React.useRef<HTMLTextAreaElement>(null)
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
  const plan=research?{kind:'plan',...(data.has('providers')?{providers:data.getAll('providers')}:{}),queries:lines('queries'),origins:lines('origins'),target:Number(data.get('target')),region:String(data.get('region')||'ALL').toUpperCase(),limit:5,cap:12,render:false,assisted:false,modelQueries:false,retain:true,grant:true,resume:false}:undefined
  const contract=data.get('kpi')||data.get('scope')||data.get('exclude')||data.get('acceptCheck')?
   {version:1,kpi:data.get('kpi'),scope:data.get('scope'),exclude:data.get('exclude'),accept:data.get('acceptCheck')}:undefined
  const done=await run('mission',{...(contract?{contract}:{}),...(data.has('typed')?{...(data.has('monitor')?{monitor:true}:{}),ranked:data.has('ranked'),typed:data.has('quotesOnly')?1:2}:{}),manager,reviewer,goal,delegation:data.has('delegate'),director:data.has('director'),inputs:data.getAll('inputs'),budget:Number(data.get('budget')),repeat:data.get('repeat'),expiresDays:Number(data.get('days')),team:data.getAll('team'),includeMetrics:data.has('metrics'),autopilot:data.has('auto'),research:plan,authorize:data.has('authorize')},'Goal saved. Follow assignments in Agent logs.')
  if(done){form.reset();describe('');enable(false);form.closest('details')?.removeAttribute('open')}
 }
 const goals=s.missions||[]
 const [source,selectSource]=useState('')
 const eligibleFacts=c.tasks.filter(t=>t.status==='Done'&&!t.internalCycle&&!t.diagnostic&&t.evidence.trim().length>=8)
 const factTask=eligibleFacts.find(t=>t.id===source)
 const previous=goals.find(m=>m.typed&&m.receipt&&m.phase==='stopped'&&m.issue==='Completed'&&m.expires>Date.now())
 return <article className="opcard">
  <div className="subhead"><h2>{c.name}</h2><span className="tag">{s.paused||c.stage==='Paused'?'Paused':goals.filter(m=>m.phase!=='stopped').length+' active goals'}</span></div>
  <p className="intro">{score.summary}</p>
  <div className="callout">{score.issue} <button className="text" onClick={e=>{describe(score.issue);e.currentTarget.closest('article')!.querySelector('details')!.open=true}}>Use as goal</button></div>
  <details><summary>New managed goal</summary>
   <form className="form" onSubmit={create}>
    <label>Objective and acceptance criteria<textarea required minLength={5} maxLength={1600} value={goal} onChange={e=>describe(e.target.value)} rows={3} placeholder="Compare two onboarding flows and propose a measurable test."/></label>
    <details><summary>Evidence-based local plan · optional</summary>
     <p>Fill in all four fields and select completed work or metrics below. Use Once and leave public research, delegation, director and automatic acceptance off. The manager can combine approved readings, calculations and drafts. Each reading counts as a job. Independent review and founder acceptance are required.</p>
     {['Metric and target','Included work','Excluded work','Acceptance check'].map((label,i)=><label key={i}>{label}<input name={['kpi','scope','exclude','acceptCheck'][i]} minLength={3} maxLength={180}/></label>)}
    </details>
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
    <label className="tick"><input type="checkbox" name="director"/>Run a business review with opportunities, engineering work and a weekly marketing experiment. Shares report totals and relevant failure titles with the selected team. Select two specialists, metrics and at least five jobs.</label>
    <label className="tick"><input type="checkbox" name="metrics"/>Include this business’s seven-day summary in model requests</label>
    <label className="tick"><input type="checkbox" checked={research} onChange={e=>enable(e.target.checked)}/>Run a fixed public search before every cycle</label>
    {research&&<fieldset><legend>Search scope</legend>
     <label className="tick"><input type="checkbox" name="typed"/>Check page quotations against inspected sources for this company goal. Use founder review, no delegation or director. Include cited findings, unknowns and a proposed experiment. Interpretations still need human review.</label>
     <label className="tick"><input type="checkbox" name="quotesOnly"/>For checked research, request quotations only</label>
     <label className="tick"><input type="checkbox" name="monitor"/>Authorize weekly monitoring with fixed roles and cited findings. Select Weekly and at least eight days. Each founder acceptance permits another search after seven days, within expiry. Each cycle can incur new fees.</label>
     <label className="tick"><input type="checkbox" name="ranked"/>For checked research, choose the selected specialist with research permission, a model check within seven days and the lowest estimated cost. No automatic fallback.</label><p>Enable research on the first selected specialist. Every cycle may send these queries, retrieve up to 12 pages and share excerpts with the selected roles. Provider fees can apply.</p>
     <fieldset><legend>Search routing</legend><small>Leave empty for Brave. Only selected services receive public queries. Local SearXNG first, then the most suitable engine. Up to one request per selected service per query. Provider charges can apply.</small>
 {['searxng','brave','serper','tavily','reach'].map(k=><label key={k} className="tick"><input type="checkbox" name="providers" value={k} />{k==='reach'?'Agent Reach · local bridge':k}</label>)}</fieldset>
     <label>Public queries, one per line, up to 8<textarea name="queries" required rows={2}/></label>
     <label>Approved origins, one per line, up to 24<textarea name="origins" required rows={2} placeholder="https://example.org"/></label>
     <label>Country code for queries · two letters or ALL<input name="region" defaultValue="ALL" required pattern="[A-Za-z]{2}|ALL" maxLength={3}/></label>
     <label>Minimum distinct sites<input name="target" type="number" min={1} max={12} defaultValue={1} required/></label></fieldset>}
    <label className="tick"><input type="checkbox" name="delegate"/>Allow each specialist one extra handoff to another selected role within the job budget</label>
    <label className="tick"><input type="checkbox" name="auto"/>Finish internal work automatically when the independent reviewer returns PASS</label>
    <small>Cycles include planning, independent assignments, review and at most one revision. Repeats wait for the prior cycle to finish. Keep this PC awake and the app open. Publishing, code changes, messages and deployments need separate permissions.</small>
    <label className="tick"><input type="checkbox" required name="authorize"/>I authorize these model calls and selected searches for {c.name} until expiry. Provider usage may be billed.</label>
    <button className="primary" disabled={busy||roles.length<3||manager===reviewer}>Start goal</button>
   </form>
  </details>
  <details><summary>Weekly engineering and growth assignments · {scheduled?'On':planning?.held?'Check settings':'Off'}</summary>
   <p>Every seven days for four weeks, create these two tasks using the latest closed days. The first pair is due immediately. Planning waits for both tasks to close. Running an agent requires a separate authorization.</p>
   {plan.actions.map(a=><section key={a.title}><strong>{a.title} · {a.assignee}</strong><p style={{whiteSpace:'pre-line'}}>{a.details}</p></section>)}
   {!!plan.open&&<p>Waiting for {plan.open} previous assignments.</p>}
   {planning&&scheduled&&<p>Next eligible turn · {when(Math.max(Date.now(),planning.next))} · Ends {when(planning.until)}. Automatic work must be running.</p>}
   {planning?.held&&<p>Planning stopped after an error. Review roles and storage before enabling it again.</p>}
   <button className="secondary" disabled={busy||!scheduled&&(s.paused||c.stage==='Paused')} onClick={()=>run('weeklyPlanning',{enabled:!scheduled},scheduled?'Weekly planning stopped':'Four weeks of local planning enabled')}>{scheduled?'Stop weekly planning':'Enable four weeks of planning'}</button>
  </details>
  {(s.checkedDisabled||goals.some(m=>m.typed))&&<details><summary>Checked research settings</summary>
    <p>Disabling checked research revokes active checked goals for {c.name}. Existing records remain available. Check any interrupted request before starting again.</p>
    <button className="secondary" disabled={busy} onClick={()=>run('checkedDispatch',{enabled:!!s.checkedDisabled},s.checkedDisabled?'Checked research enabled':'Checked goals revoked')}>{s.checkedDisabled?'Enable checked research':'Disable and stop checked goals'}</button>
  </details>}
  {!s.checkedDisabled&&previous?.research&&<details><summary>New brief with last approved sources</summary>
   <form className="form" key={previous.id} onSubmit={async e=>{
    e.preventDefault()
    const form=e.currentTarget,data=new FormData(form)
    if(await run('repeatChecked',{id:previous.id,goal:data.get('brief'),authorize:data.has('authorize')},'New brief queued'))form.reset()
   }}>
    <p>{previous.manager} → {previous.team[0]} → {previous.reviewer} · {previous.budget} jobs maximum · {previous.research.target} sites</p>
    <p>Queries · {previous.research.queries.join(' · ')}</p><p>Origins · {previous.research.origins.join(' · ')}</p>
    <label>Research brief<textarea required minLength={5} maxLength={1600} name="brief"/></label>
    <label className="tick"><input name="authorize" type="checkbox" required/>Authorize these searches and model calls for one day. Usage may be billed. The brief cannot change the search scope.</label>
    <button className="primary" disabled={busy||s.paused}>Start checked brief</button>
   </form>
  </details>}
  <details><summary>Knowledge and lessons</summary>
    <label>Find related work<input type="search" value={term} onChange={e=>search(e.target.value)} placeholder="Traffic, failed tests, costs…"/></label>
    {findRelated(c,term).slice(0,6).map(r=><button className="taskRow" key={r.task!.id} onClick={()=>open(c,r.task!.id)}>{r.task!.title} · {r.label}</button>)}
    <ArchiveSearch key={c.id+'-'+c.rev} c={c} term={term} open={open}/>
    {lessons(c,term).map(f=><button key={f.id} className="taskRow" onClick={()=>open(c,f.source)}>Prior remedy · {f.passage} · Check applicability</button>)}
    <details><summary>Company facts · {currentFacts(c).length} current</summary>
     <p>Only cited passages from approved work qualify. Saving the same name adds a revision. Previous versions stay in the local history. Facts do not grant permissions.</p>
     {currentFacts(c).map(f=><button key={f.id} className="taskRow" onClick={()=>open(c,f.source)}><span>{f.faq?'FAQ · ':''}{f.key} · v{f.version} · {f.passage}<small>{f.confidence} confidence · {f.owner} · expires {f.expires}</small></span></button>)}
     {!!s.facts?.length&&<details><summary>Revision history</summary>{[...s.facts].reverse().map(f=><p key={f.id+':'+f.version}>{f.key} · v{f.version} · {f.passage} · {f.confidence} · {f.owner} · {f.source} · {f.expires}</p>)}</details>}
     {!!eligibleFacts.length&&<form className="form" onSubmit={async e=>{
      e.preventDefault()
      const form=e.currentTarget,data=new FormData(form)
      if(!data.get('incident'))data.delete('incident')
      if(await run('recordFact',{...Object.fromEntries(data),...(data.has('faq')?{faq:true}:{})},'Cited fact recorded')){form.reset();selectSource('')}
     }}>
      <label>Fact name<input name="key" minLength={3} maxLength={80} required/></label>
      <label>Approved outcome<select name="source" required value={source} onChange={e=>selectSource(e.target.value)}><option value="">Select a source</option>{eligibleFacts.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      {factTask&&<pre className="pre">{factTask.evidence}</pre>}
      <label>Exact supporting passage<textarea name="passage" minLength={8} maxLength={600} required/></label>
      <label>Confidence<select name="confidence">{['Low','Medium','High'].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Expires on<input type="date" name="expires" required/></label>
      <label>Optional blocker this remedy addresses<select name="incident"><option value="">None</option>{c.tasks.filter(t=>t.status==='Blocked'&&!t.diagnostic&&!t.internalCycle).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      <label className="tick"><input type="checkbox" name="faq"/>Approve this public passage for support drafts. Use the exact question as the fact name and select High confidence. Never include private information.</label>
      <button className="secondary" disabled={busy}>Record passage</button>
     </form>}
    </details>
    <details><summary>Relationships</summary>{graph(c).edges.slice(0,90).map((edge,i)=><p key={i}>{edge.from} → {edge.kind} → {c.tasks.find(t=>t.id===edge.to)?.title||edge.to}</p>)}</details>
    <details><summary>Current business notes</summary><pre className="pre">{documentation(c)}</pre></details>
   </details>
   <details><summary>Customer support</summary>
    <p>Check a redacted question against approved public answers in Knowledge and lessons → Company facts. Drafts quote one current answer exactly. Review the source before use. No message is sent.</p>
    <label>Question without customer details<input name="supportQuestion" value={question} maxLength={500} onChange={e=>ask(e.target.value)}/></label>
    {suggestion&&<section aria-label="Support review">
     {suggestion.source?<><strong>Draft for review</strong><blockquote>{suggestion.source.passage}</blockquote>
      <button className="text" onClick={()=>open(c,suggestion.source!.source)}>Inspect source · v{suggestion.source.version} · expires {suggestion.source.expires}</button></>:
      <p>Human review required · {suggestion.reason}</p>}
     <form className="form" onSubmit={async e=>{
      e.preventDefault()
      const f=e.currentTarget,d=new FormData(f)
      if(await run('supportCase',{reference:d.get('caseRef'),assignee:d.get('owner'),reason:suggestion.reason||'Manual review'},'Human review assigned. See Tasks.')){f.reset();ask('')}
     }}>
      <label>Opaque case reference<input name="caseRef" required maxLength={40} minLength={3} placeholder="CASE-012"/></label>
      <label>Human owner<select name="owner">{['Founder',...c.members.map(m=>m.email)].map(x=><option key={x}>{x}</option>)}</select></label>
      <small>The task records the reference and reason only. Keep customer details in the original support system.</small>
      <button className="secondary" disabled={busy}>Assign human review</button>
     </form>
    </section>}
   </details>
   <details><summary>Content calendar</summary>
    <form className="form" onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);void run('calendar',Object.fromEntries(d),'Seven dated tasks created. Review them under Tasks.')}}>
    <label>Weekly theme<input required name="theme" minLength={3} maxLength={200}/></label>
    <label>First date<input type="date" name="start" required/></label>
    <label>Owner<select name="assignee">{['Founder',...roles,...c.members.map(m=>m.email)].map(r=><option key={r}>{r}</option>)}</select></label>
    <button className="secondary" disabled={busy}>Plan seven drafts</button></form>
    <small>Creates tasks only. To schedule a reviewed post use Run agent → Call a connected app.</small>
   </details>
   {c.tasks.some(t=>t.comments?.length)&&<details><summary>Team discussions</summary>{c.tasks.filter(t=>t.comments?.length).map(t=><section key={t.id}><button className="text" onClick={()=>open(c,t.id)}>{t.title}</button>{t.comments?.map((m,i)=><p key={i}>{m.by} · {m.text}</p>)}</section>)}</details>}
   <details><summary>Conversations · {s.inbox?.length||0}</summary>
    <p>Messages from your configured contacts. Authorizing a draft shares this message with the selected model. Use Local workers → Connections to review and reply.</p>
    {s.inbox?.map(m=><section key={m.id}><strong>{m.channel} · {when(m.at)} · {m.status||'Received'}</strong><p>{m.text}</p>
     {m.task?<button className="text" onClick={()=>open(c,m.task!)}>Inspect support draft</button>:!m.status&&<form className="form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void run('supportDraft',{id:m.id,role:f.get('role'),authorize:f.has('allow')},'Support draft queued')}}>
     <select name="role">{roles.map(r=><option key={r}>{r}</option>)}</select><label><input type="checkbox" name="allow" required/> Authorize model draft</label><button className="secondary" disabled={busy}>Draft reply</button></form>}
     {m.reply&&<p>{m.reply}{m.receipt&&<small> · Provider receipt {m.receipt}</small>}</p>}</section>)}
    </details>
   <details><summary>Feedback themes</summary><label>One comment per line. Local analysis only.<textarea ref={comments} rows={4} maxLength={50000} value={raw} onChange={e=>feedback(e.target.value)}/></label><p>{feedbackSummary(raw)}</p><small>First 500 lines. Themes may overlap. Contact masking is approximate. Text stays on this screen.</small>
    {feedbackGroups(raw).groups.map(g=><details key={g.tag}><summary>{g.severity} · {g.tag} · {g.count}</summary>
     {g.examples.map(x=><button key={x.line} className="taskRow" onClick={()=>{
      const offset=raw.split('\n').slice(0,x.line-1).reduce((n,line)=>n+line.length+1,0)
      comments.current?.focus();comments.current?.setSelectionRange(offset,offset+raw.split('\n')[x.line-1].length)
     }}>Line {x.line} · {x.example}</button>)}</details>)}</details>
   <details><summary>Business metrics · {s.metrics?.length||0} days</summary>
   {s.experiments?.map(trial=><details key={trial.id}>
    <summary>{trial.start} · {trialStatus(trial)}</summary>
    {trial.comparison&&<details><summary>Comparison and rationale</summary>
     <p>{trial.comparison.reason} · Prior experiment {trial.comparison.after||'none'}</p>
     {ranked(trial.comparison.options).map(x=><p key={x.proposal}>{x.proposal} · {x.effect} basis points · {x.confidence}% confidence · {x.hours} h · {x.unknown}</p>)}
    </details>}
    {trial.signal&&<button className="taskRow" onClick={()=>open(c,trial.signal!.source)}>Source change · {trial.signal.site} · {trial.signal.at}</button>}
    <p>{trial.proposal} · {trial.owner} · {trial.start} to {trial.end}</p>
    <p>Baseline {trial.baseline} · {trial.expected} vs control</p><small>{trial.stop}</small>
    {trial.result?<section><p>Source · {trial.result.reference} · recorded {trial.recorded}</p>
     {(['control','variant'] as const).map(key=>{const a=trial.result![key];return <p key={key}>{key} · {a.orders} orders / {a.visits} visits · {trial.baselineRows[0].currency} {(a.net/100).toFixed(2)} net</p>})}
     <small>Reported observations only. Check cohort selection, statistical uncertainty and source records before acting.</small></section>
     :trialStatus(trial)==='Measurement due'&&<form className="form" onSubmit={e=>{
       e.preventDefault()
       const d=new FormData(e.currentTarget)
       const arm=(name:string)=>({visits:Number(d.get(name+'Visits')),orders:Number(d.get(name+'Orders')),net:Math.round(100*Number(d.get(name+'Net')))})
       void run('measureTrial',{id:trial.id,result:{control:arm('Control'),variant:arm('Variant'),incident:d.has('incident'),reference:d.get('reference')}},'Result recorded')
     }}>
     {['Control','Variant'].map(name=><fieldset key={name}><legend>{name}</legend>
      <label>Visits<input type="number" name={name+'Visits'} required min={1}/></label>
      <label>Orders<input type="number" name={name+'Orders'} required min={0}/></label>
      <label>Net after costs and refunds · {trial.baselineRows[0].currency}<input type="number" step="0.01" name={name+'Net'} required/></label>
     </fieldset>)}
     <label>Source reference<input name="reference" required minLength={3} maxLength={200}/></label>
     <label className="tick"><input type="checkbox" name="incident"/>Tracking issue or duplicate order</label>
     <button disabled={busy} className="secondary">Record final counts once</button>
    </form>}
   </details>)}
   {experiment&&!s.experiments?.some(t=>t.end>=experiment.start)?<section><strong>Experiment draft · {experiment.owner}</strong>
    {!!signals.length&&<label>Optional competitor observation<select value={signalId} onChange={e=>selectSignal(e.target.value)}>
     <option value="">No linked observation</option>
     {signals.map(v=><option key={v.receipt} value={v.receipt}>{v.site} · {v.region} · {v.at.slice(0,10)}</option>)}</select></label>}
    {signal&&<section><p>Prior passage · {signal.previous}</p><p>New passage · {signal.passage}</p>
     <p>Unknown · {signal.unknown} · Use before {when(signal.expires)}</p><p>Effect on this company is unmeasured. Review the suggested test against the orders-per-visit target.</p></section>}
    <p>{experiment.start} to {experiment.end} · Baseline {experiment.baseline} · {experiment.expected}</p>
    <small>Stop for tracking errors, duplicate orders or lower net income per visit than the control. Saving records a plan only.</small>
    <ComparePlans key={[experiment.start,score.now.orders,score.now.visits,signalId,s.experiments?.[0]?.id].join('/')} prior={s.experiments?.[0]} baseline={experiment.baseline} orders={score.now.orders} visits={score.now.visits} busy={busy} save={v=>void run('planTrial',{proposal:ranked(v.options)[0].proposal,start:experiment.start,receipt:signalId||undefined,comparison:v},'Ranked experiment saved')}/>
    <form className="form" onSubmit={e=>{e.preventDefault();void run('planTrial',{receipt:signalId||undefined,proposal:new FormData(e.currentTarget).get('proposal'),start:experiment.start},'Baseline saved')}}>
     <label>Hypothesis and test<textarea required name="proposal" minLength={5} key={signalId} maxLength={500} defaultValue={signal?.proposal||experiment.proposal}/></label>
     <button disabled={busy} className="secondary">Save experiment plan</button></form>
    </section>:experiment?null:<small>Experiment pending · Supply 14 complete days with traffic in both weeks for an active company.</small>}
   {!!s.corrections?.length&&<details><summary>Previous daily values · {s.corrections.length}</summary>
    {s.corrections.slice(-30).reverse().map(({previous:r,at},i)=><p key={i}>{r.day} · replaced {when(Date.parse(at))} · {r.currency} {((r.revenue-r.expense-(r.refunds||0))/100).toFixed(2)} net · {r.visits} visits · {r.orders} orders</p>)}</details>}
   <p className="pre">{observationText(c)||"Connect Google reporting from Local workers to add measured totals."}</p>
   <form className="form" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f);if(await run('metrics',{csv:d.get('csv'),replace:d.has('replace')},'Metrics saved'))f.reset()}}>
    <label>Paste daily CSV rows<textarea name="csv" required maxLength={75000} rows={4} placeholder={'day,currency,revenue,expense,visits,orders\n2026-12-01,INR,1200,450,300,9'}/></label>
    <small>Use a single currency in major units. For gross revenue, append a refunds column to the header and each row. Otherwise supply revenue after refunds. Comparisons require two complete weeks.</small>
    <label className="tick"><input type="checkbox" name="replace"/>Replace existing dates in this import</label>
    <button className="secondary" disabled={busy}>Import rows</button>
    {s.metrics?.slice(0,14).map(r=><small key={r.day}>{r.day} · {r.currency} {(r.revenue/100).toFixed(2)} revenue · {((r.refunds??0)/100).toFixed(2)} refunds · {(r.expense/100).toFixed(2)} expenses · {r.visits} visits · {r.orders} orders</small>)}
   </form>
  </details>
  <details><summary>Reconcile receipts · {s.book?.rows.length||0} entries</summary>
   <p>{balance.summary}</p>
   {balance.hold&&<p role="alert">Correct mismatched receipts or daily figures before planning a new experiment.</p>}
   <form className="form" onSubmit={async e=>{
    e.preventDefault()
    const form=e.currentTarget,d=new FormData(form)
    if(await run('reconcileDay',{csv:d.get('transactions'),replace:d.has('correct')},'Receipts reconciled'))form.reset()
   }}>
    <p>Import daily business metrics first. Include every sale and refund, recurring bill, one-off expense, provider charge and allocated cost for each day. Use opaque references without customer details.</p>
    <label>Paste receipts with header<textarea required maxLength={75000} name="transactions" rows={5} placeholder={'day,currency,type,reference,order,amount\n2026-12-01,INR,sale,receipt1,order1,150\n2026-12-01,INR,bill,bill1,,20'}/></label>
    <small>Use sale or refund with an order ID. Leave order blank for bill, oneoff, provider and allocation. Use closed with zero for a statement with no activity. Refunded sales must be in the register.</small>
    <label className="tick"><input name="correct" type="checkbox"/>Replace all receipts for submitted dates and retain previous entries</label>
    <button className="secondary" disabled={busy}>Reconcile days</button>
   </form>
   {!!s.book&&<details><summary>Inspect receipts · {s.book.history.length} superseded</summary>
    {s.book.rows.map(r=><small key={r.ref}>{r.day} · {r.ref} · {r.kind} {r.order} · {r.currency} {(r.amount/100).toFixed(2)}</small>)}
    {s.book.history.map(({at,previous:r},i)=><small key={i}>Replaced {at} · {r.day} · {r.ref} · {r.kind} {r.order} · {r.currency} {(r.amount/100).toFixed(2)}</small>)}
   </details>}
  </details>
  <details><summary>Rollout review · {pilotStatus(c)}</summary>
   <p>Stop owner · Founder. Budget · {s.dailyLimit??250} model attempts per day. Outcome · {c.goal||'Set the company goal'} · {c.measure||'Add a measure'}.</p>
   <p>Choose four distinct completed tasks with evidence from the last 30 days. Verify the evidence yourself. This record cannot start work or enable a service.</p>
   <form className="form" key={s.pilot?.at||0} onSubmit={e=>{
    e.preventDefault()
    const d=new FormData(e.currentTarget)
    void run('pilotReview',{tasks:d.getAll('proof'),fallback:d.get('fallback')},'Rollout review saved. No permissions changed.')
   }}>
    {rolloutSteps.map((label,i)=><label key={label}>{label}
     <select required name="proof" defaultValue={s.pilot?.proofs[i]?.id||''}>
      <option value="">Select completed work</option>
      {eligibleFacts.map(t=><option key={t.id} value={t.id}>{t.title} · {t.updated.slice(0,10)}</option>)}
     </select>
    </label>)}
    <label>Manual fallback<textarea name="fallback" required minLength={12} maxLength={260} defaultValue={s.pilot?.fallback} placeholder="Who takes over and how to continue if a worker stops"/></label>
    <button disabled={busy} className="secondary">Record rollout review</button>
   </form>
   {s.pilot&&<><small>Recorded {when(s.pilot.at)} · {s.pilot.fallback}</small>
    {s.pilot.proofs.map(({id},i)=>c.tasks.some(t=>t.id===id)&&<button key={id} className="text" onClick={()=>open(c,id)}>Inspect {rolloutSteps[i]}</button>)}
    <button disabled={busy} className="text" onClick={()=>run('pilotReview',{withdraw:true},'Record withdrawn.')}>Withdraw review</button></>}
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
   {m.contract&&<section><p>Target · {m.contract.kpi} · Scope · {m.contract.scope}</p>
    <p>Excluded · {m.contract.exclude} · Accept when · {m.contract.accept}</p>
    {m.steps.map((item,i)=><p key={i}>{i+1} · {item.tool} · {item.role} · {item.task} · {item.after?'After '+[item.after,...item.also||[]].join(', '):'Independent'}</p>)}
    {m.receipt&&<small>Local evidence receipt · {m.receipt.slice(0,16)}</small>}</section>}
   {m.typed&&<div>
    <button className="secondary" disabled={busy} onClick={()=>run('pauseJobs',{paused:!s.paused},s.paused?'Company resumed':'Company claims paused')}>{s.paused?'Resume company':'Pause company'}</button>
    {!!m.accepted?.length&&<details><summary>Accepted monitoring reports · {m.accepted.length}</summary>
     {m.accepted.map(a=><button key={a.round} className="taskRow" onClick={()=>open(c,a.source)}>Cycle {a.round} · {when(a.at)} · {a.receipt.slice(0,12)}</button>)}
    </details>}
    {m.unknown&&<p>Unknown outcome · {m.unknown}. Check activity before retrying.</p>}
    {(()=>{const rows=c.tasks.find(t=>t.id===m.source)?.research?.artifact.rows||[]
     const prior=goals.slice(goals.indexOf(m)+1).find(x=>x.typed&&x.receipt&&x.issue==='Completed'&&JSON.stringify(x.research)===JSON.stringify(m.research))
     const baseline=m.accepted?.filter(a=>a.round<m.round).at(-1)?.source||prior?.source
     const review=sourceReview(rows,c.tasks.find(t=>t.id===baseline)?.research?.artifact.rows)
     const brief=m.typed===2&&m.receipt?supportedBrief(c.tasks.find(t=>t.id===m.steps[0]?.id)?.evidence||'',rows,m.phase==='sleep'||m.phase==='stopped'):null
     return <details open={m.phase==='decision'}><summary>{review.length} of {m.research?.target} sites inspected</summary>
      <p>Traffic and demand are unknown. Repeated text may be syndicated. Compare flagged figures before relying on them.</p>
      {m.research&&<ComparisonSheet plan={m.research} rows={rows}/>}
      {m.research&&<details><summary>Search intent · {m.research.region}</summary>
       <p>Estimated from query wording. Search volume remains unknown.</p>
       {intentGroups(m.research,rows).map(g=><p key={g.intent}>{g.intent} · {g.queries.join(' / ')} · Inspected sources {g.ids.join(', ')||'none'}</p>)}
      </details>}
      {brief&&<section aria-label="Cited findings">
       <h4>Findings for founder review</h4><p>Only exact quotations are matched against the source. Topics, proposed tests and unknowns require your judgment.</p>
       {brief.findings.map(f=>{
        const r=rows.find(r=>r.id===f.id)!
        return <details key={f.id}><summary>[{r.id}] {r.target} · Review topic · {f.interpretation}</summary>
         <blockquote>{f.quote}</blockquote><p>{r.url} · {r.at}</p><p>Full passage · {r.claim}</p></details>
       })}
       <h4>Unknowns</h4><ul>{brief.unknowns.map((s,i)=><li key={i}>{s}</li>)}</ul>
       <h4>Proposed experiment · sources {brief.proposal.ids.join(', ')}</h4>
       <p>{brief.proposal.test}</p><p>Measure · {brief.proposal.metric}</p><p>Stop rule · {brief.proposal.stop}</p>
      </section>}
      {review.map(({row:r,duplicates,possibleConflicts,change,prior:old})=><details key={r.id}>
       <summary>[{r.id}] {r.target} · {change}{duplicates.length?' · Repeated text':''}{possibleConflicts.length?' · Check figures':''}</summary>
       <p>{r.url} · {r.method} · {r.at}</p><blockquote>{r.claim}</blockquote>
       {r.seo?<p>Page checks · Canonical {r.seo.canonical} · {r.seo.robots} · {r.seo.headings} H1 headings · Title {r.seo.title?'present':'missing'} · Sitemap link {r.seo.sitemap}{r.seo.refresh?' · Meta refresh detected':''}. Page markup only. Index status and the linked sitemap are unverified.</p>:<small>Page metadata unavailable</small>}
       {change==='Changed passage'&&<p>Prior passage · {old}</p>}
       {!!duplicates.length&&<p>Same text as sources {duplicates.join(', ')}</p>}
       {!!possibleConflicts.length&&<p>Similar text with different figures in sources {possibleConflicts.join(', ')}</p>}
      </details>)}
      {rows.filter(r=>!r.claim).map(r=><p key={r.id}>[{r.id}] {r.url} · {r.failure}</p>)}
      <strong>Analyst response</strong><div className="pre">{c.tasks.find(t=>t.id===m.steps[0]?.id)?.evidence}</div>
      <strong>Independent review</strong><div className="pre">{c.tasks.find(t=>t.id===m.review)?.evidence}</div>
      {m.receipt&&<small>Coverage receipt · {m.receipt}</small>}
     </details>})()}
   </div>}
   {m.issue&&<p>{m.issue}</p>}
   {m.engineering?<button className="taskRow" onClick={()=>open(c,m.engineering!.task)}>Engineering handoff · {c.tasks.find(t=>t.id===m.engineering!.task)?.status||'Inspect archive'}</button>:
    m.receipt&&m.issue==='Completed'&&(m.typed===2||m.contract)&&m.expires>Date.now()&&<details>
     <summary>Prepare local change from accepted work</summary>
     <p>Use a registered repository alias and two API roles enabled for code and review. Authorizing starts the worker when available. The selected roles receive your instructions, acceptance checks and the prior recommendation. Model usage may be billed.</p>
     <form className="form" onSubmit={e=>{
      e.preventDefault()
      const d=new FormData(e.currentTarget)
      void run('engineerOutcome',{...Object.fromEntries(d),id:m.id,receipt:m.receipt,turns:Number(d.get('turns')),authorize:d.has('authorize')},'Queued one local change and independent review')
     }}>
      <label>Repository alias<input required name="project" pattern="[a-zA-Z][a-zA-Z0-9_\-]{0,47}" maxLength={48}/></label>
      <label>Engineering owner<select name="assignee" required>{agents(c).filter(p=>canDraft(p)&&p.tools.includes('code')).map(p=><option key={p.name}>{p.name}</option>)}</select></label>
      <label>Independent code reviewer<select name="reviewer" required>{agents(c).filter(p=>canDraft(p)&&p.tools.includes('review')).map(p=><option key={p.name}>{p.name}</option>)}</select></label>
      <label>Exact local change<textarea name="objective" required minLength={10} maxLength={800}/></label>
      <label>Acceptance checks<textarea name="accept" required minLength={10} maxLength={500}/></label>
      <label>Maximum author turns plus one reviewer request<input name="turns" type="number" required defaultValue={6} min={3} max={12}/></label>
      <label className="tick"><input type="checkbox" name="authorize" required/>Authorize this local change and checks only. No push, PR or deployment.</label>
      <button className="primary" disabled={busy||s.paused}>Authorize local work</button>
     </form>
    </details>}
   {Array.from(new Set([m.prior,m.source,m.plan,...m.history,...m.steps.map(x=>x.id),m.review])).filter(Boolean).map(id=>{
    const t=c.tasks.find(x=>x.id===id)
    return t&&<button key={id} className="taskRow" onClick={()=>open(c,t.id)}><span className="flex1">{t.title}<small>{t.assignee} · {t.by}</small></span><span>{t.status}</span></button>
   })}
   {m.steps.filter(x=>!x.id).map(x=><p key={x.task}>{x.role} waiting for {[x.after,...x.also||[]].filter(Boolean).join(', ')} · {x.task}</p>)}
   {m.typed&&m.phase==='decision'&&!m.review&&<button disabled={busy||s.paused} className="secondary" onClick={()=>run('retrySources',{id:m.id,authorize:true},'Resuming missing evidence')}>Authorize retry of missing sources · usage may be billed</button>}
   {m.typed&&m.phase==='decision'&&m.review&&!m.receipt&&(m.typed===2&&!supportedBrief(c.tasks.find(t=>t.id===m.steps[0]?.id)?.evidence||'',c.tasks.find(t=>t.id===m.source)?.research?.artifact.rows||[])?<button disabled={busy||s.paused||m.used+2>m.budget} className="secondary" onClick={()=>run('retryAnalysis',{id:m.id,authorize:true},'Requested fresh analysis and review')}>Retry analysis and review · 2 jobs</button>:<button disabled={busy} className="secondary" onClick={()=>run('retryReview',{id:m.id},'Requested another review')}>Retry review only · 1 job</button>)}
   {m.phase==='decision'&&(!m.typed||m.receipt)&&<details><summary>Read final report</summary><div className="pre">{c.tasks.find(t=>t.id===m.review)?.evidence}</div><button disabled={busy} className="primary" onClick={()=>run('acceptCycle',{id:m.id},'Cycle accepted')}>Accept cycle</button></details>}
   {m.phase!=='stopped'&&<button disabled={busy} className="secondary" onClick={()=>run('stopMission',{id:m.id},'Authorization revoked. Check in-flight activity in Agent logs.')}>Stop goal</button>}
  </section>)}
 </article>
}
type Briefing={day:string,at:string,summary:{id:string,name:string,metrics:string,paused:boolean,
 plan?:ReturnType<typeof operatingPlan>,assessment?:Assessment,reconciliation?:string,
 allowance?:{utc:string,used:number,reserved:number,remaining:number},
 exceptions?:{id:string,owner:string,reason:string,due:string}[],trials?:{id:string,owner:string,end:string,outcome:string}[],
 capacity?:{week:string,waiting:number,active:number,limit:number,roles:{name:string,open:number,blocked:number}[]},sources:{name:string,at:string,end:string}[],goals:{id:string,owner:string,phase:string,receipt:boolean,unknown:boolean,jobs:number,next:string,reviewAt?:string}[]}[]}
function BriefingArchive(){
 const [days,setDays]=useState<Briefing[]>([]),[status,setStatus]=useState('')
 const refresh=async()=>{
  setStatus('Loading…')
  try{
   const r=await fetch('/api/briefings',{cache:'no-store'})
   if(!r.ok)throw Error()
   const rows:Briefing[]=await r.json()
   setDays(rows);setStatus(rows.length?'':'No snapshots yet. Automatic work must be running.')
  }catch{setStatus('Unable to load the briefing archive.')}
 }
 const gap=days.length?1+Math.round((Date.parse(days[0].day)-Date.parse(days[days.length-1].day))/86400000)-days.length:0
 return <details onToggle={e=>{if(e.currentTarget.open)void refresh()}}>
  <summary>Saved daily briefings</summary><p role="status">{status}</p>
  {!!days.length&&<p>{days.length} days captured · {gap} missing between snapshots · First automatic turn at or after 08:30 IST each day. Job counts do not measure business success.</p>}
  {days.map(d=><details key={d.day}><summary>{d.day} · {d.summary.length} companies</summary>
   <small>Captured {when(Date.parse(d.at))}</small>
   {d.summary.map(c=><section key={c.id}><strong>{c.name}{c.paused?' · Paused':''}</strong><p>{c.metrics}</p>
    {c.assessment&&<section>
     <strong>{c.assessment.priority} · {c.assessment.owner}</strong>
     <small>Through {c.assessment.through} · {c.assessment.days}/14 days reported · {c.assessment.matched}/14 reconciled · Snapshot v{c.assessment.version} · Company revision {c.assessment.revision}</small>
     {c.assessment.incident&&<p>{c.assessment.incident.severity} · {c.assessment.incident.state} · Opened {c.assessment.incident.opened} · Last verified comparison · {c.assessment.incident.evidence}</p>}
     <p>{c.assessment.next}</p>
    </section>}
    {c.plan&&<details><summary>Proposed work for the week of {c.plan.week}</summary>
     {c.plan.actions.map(a=><section key={a.title}><strong>{a.assignee} · {a.title}</strong><p style={{whiteSpace:'pre-line'}}>{a.details}</p></section>)}
    </details>}
    {c.reconciliation&&<small>Receipts · {c.reconciliation}</small>}
    {c.allowance&&<small>Company requests · {c.allowance.utc} UTC · {c.allowance.used} consumed · {c.allowance.reserved} reserved · {c.allowance.remaining} remaining · Provider charges unknown</small>}
    {c.capacity&&<details><summary>Weekly resource review · {c.capacity.week}</summary>
     <p>{c.capacity.active} running · {c.capacity.waiting} waiting · {c.capacity.limit} model requests allowed per day</p>
     {c.capacity.roles.map(r=><p key={r.name}>{r.name} · {r.open} open · {r.blocked} blocked</p>)}
    </details>}
    {c.exceptions?.map(t=><p key={t.id}>{t.reason} · {t.owner} · {t.due} · {t.id.slice(0,8)}</p>)}
    {c.trials?.map(t=><p key={t.id}>Experiment ending {t.end} · {t.owner} · {t.outcome}</p>)}
    {c.sources.map(x=><small key={x.name}>{x.name} through {x.end} · imported {when(Date.parse(x.at))}</small>)}
    {c.goals.map(g=><p key={g.id}>{g.id.slice(0,8)} · {g.owner} · {g.phase} · {g.jobs} jobs · {g.next}{g.reviewAt&&g.phase!=='stopped'?' · Review by '+when(Date.parse(g.reviewAt)):''}{g.receipt?' · Coverage recorded':''}</p>)}
   </section>)}
  </details>)}
 </details>
}
export function CommandCenter({items,query,open,send}:Props){
 const [focus,filter]=useState('all')
 const sorted=items.map(c=>({c,p:pulse(c)})).sort((a,b)=>b.p.blocked-a.p.blocked||b.p.late-a.p.late)
 const shown=sorted.filter(({c,p})=>(focus==='all'||focus==='issues'&&(p.blocked||p.late)||focus==='active'&&studio(c).missions?.some(m=>m.phase!=='stopped'))&&[c.name,p.issue,...(studio(c).missions||[]).map(m=>m.goal)].join(' ').toLowerCase().includes(query.toLowerCase()))
 return <div className="opcenter"><h2>Portfolio operations</h2><p className="intro">Blocked and overdue work comes first. Each company keeps its own goals, roles, metrics and permissions.</p>
 <BriefingArchive/>
 <details className="callout"><summary>Daily consolidated report</summary><div className="pre">{dailyReport(items)}</div></details>
 <div className="line">{[['all','All'],['issues','Needs attention'],['active','Active goals']].map(([id,name])=><button key={id} className={focus===id?'primary':'secondary'} onClick={()=>filter(id)}>{name}</button>)}</div>
 {!shown.length&&<p>No businesses match these filters.</p>}
 {shown.map(({c})=><Company key={c.id} c={c} open={open} send={send}/>)}</div>
}

function ComparisonSheet({plan,rows}:{plan:import('@/lib/research').Plan,rows:import('@/lib/research').Artifact['rows']}){
 const {sites,count,missing,groups}=comparisonSheet(plan,rows)
 return <details aria-label="Source comparison"><summary>Compare sources · {count} inspected · {missing} missing</summary>
  <p>{missing?'Partial report. Resolve missing pages before making a recommendation.':'Page coverage reached. Confirm each passage and inspect conflicts.'} Keyword matches are reading aids. Traffic, popularity, weaknesses and commercial impact are unknown without separate evidence.</p>
  {sites.map(({row,play,price,experience,duplicates,possibleConflicts})=><details key={row.id}>
   <summary>[{row.id}] {row.target} · {row.at.slice(0,10)}</summary>
   <p>{row.method} · {row.url}</p>
   {duplicates.length>0&&<p>Repeated passage · {duplicates.join(', ')}</p>}
   {possibleConflicts.length>0&&<p>Review differing figures · {possibleConflicts.join(', ')}</p>}
   {Object.entries({'Gameplay':play,'Pricing and ads':price,'User experience':experience}).map(([name,text])=><details key={name}>
    <summary>{name} · {text||'Unknown'}</summary><blockquote>{row.claim}</blockquote><small>Source [{row.id}] · {row.at}</small>
   </details>)}
  </details>)}
  {rows.filter(r=>r.failure).map(r=><p key={r.id}>Unverified · {r.target} · {r.failure}</p>)}
  {!missing&&<details><summary>Plan a game discovery trial · proposed 90 days</summary>
   <p>Ideas for a test only. Confirm an unmet need with players before scheduling any build.</p>
   <ol>{['Daily word ladder','Number path','Pattern memory','Clue matching','Letter grid','Logic islands','Picture pairs','Sequence repair','Category sorting','Timed mental arithmetic'].map(idea=><li key={idea}>{idea}</li>)}</ol>
   <h4>Days 1–30 · Validate interest</h4>
   {groups.map(g=><p key={g.intent}>{g.region} · {g.intent} · {g.queries.join(' / ')} · {g.intent==='Transaction'?'Test a transparent pricing page.':g.intent==='Comparison'?'Compare verified features with citations.':g.intent==='Information'?'Write rules and worked examples.':'Check search intent with players first.'} {g.ids.length?'Review sources '+g.ids.join(', '):'No supporting pages.'}</p>)}
   <h4>Days 31–60 · Prototype one game</h4>
   <p>Test the shortest playable round. Check mobile access, guest progress, retries and consent before measuring completion.</p>
   <h4>Days 61–90 · Compare return visits</h4>
   <p>Compare one consented cohort against an unchanged version. Stop for lost progress or unreliable data. Bring the measured result to the founder before any launch.</p>
  </details>}
 </details>
}

export function PassageChecks({research}:{research:import('@/lib/research').ResearchState}){
 const [text,set]=useState<string>()
 const {plan,artifact:a}=research
 const value=text??a.draft
 const check=tracePassages(plan,a.rows,value)
 return <details><summary>Check citations · {check.matched} of {check.checks.length} lines matched · {check.gaps.length} query gaps</summary>
  <small>Paste one exact passage per line with its source, for example [2]. Matching text cannot confirm truth. Local only. Edits here do not change the report.</small>
  <textarea aria-label="Passages to check" rows={5} maxLength={48000} value={value} onChange={e=>set(e.target.value)}/>
  {check.checks.map((r,i)=><details key={i}><summary>Line {i+1} · {r.status}</summary>
   <p>{r.line}</p><small>Matching sources · {r.exact.join(', ')||'none'} · Mismatched citations · {r.missing.join(', ')||'none'} · Different figures · {r.conflicts.join(', ')||'none'}</small>
  </details>)}
  {!!check.omitted&&<p>{check.omitted} more lines need a separate check.</p>}
  {check.gaps.map(q=><p key={q}>No inspected page for “{q}”</p>)}
  {check.issues.map(s=><p key={s.id}>SEO · [{s.id}] {s.target} · {s.fixes.join(' · ')}</p>)}
 </details>
}

function ArchiveSearch({c,term,open}:{c:Business,term:string,open:Props['open']}){
 const [hits,setHits]=useState<{term:string,total:number,results:{id:string,offset:number}[]}>()
 const [state,setState]=useState('')
 async function search(){
  setState('Searching…')
  try{
   const response=await fetch('/api/knowledge',{method:'POST',headers:{'x-founder-hub':'1','content-type':'application/json'},body:JSON.stringify({query:term,rev:c.rev,business:c.id})})
   if(!response.ok)throw Error()
   setHits({...await response.json(),term});setState('')
  }catch{setState('Refresh the company and try again. Use up to 240 characters.')}
 }
 return <div><button type="button" className="secondary" disabled={!term.trim()||state==='Searching…'} onClick={search}>Search full history</button>
  <small role="status">{state}</small>
  {!state&&hits?.term===term&&<section>
   <small>{hits.results.length} matches across {hits.total} completed or blocked tasks · local words and related concepts</small>
   {hits.results.map(row=>{
    const t=c.tasks.find(v=>v.id===row.id)
    return t&&<button type="button" className="taskRow" key={row.id} onClick={()=>open(c,t.id)}><span>{t.title}<small>{(t.status==='Done'?t.evidence:t.reason).slice(row.offset,row.offset+240)}</small></span></button>
   })}
  </section>}
 </div>
}
