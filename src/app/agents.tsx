'use client'
import {MemoryRecords} from './role-memory'
import {CommonSkill,SkillLibrary,Connections,McpSelect} from './maintenance'
import {useState,useEffect} from 'react'
import {Bell,Bot,Server,Plus,Download,Pause,Play,Clock3,ChevronRight,BrainCircuit,Settings2,ShieldCheck} from 'lucide-react'
import {canDraft,apiClaw,oldStarter,studio,agents,operations,formats,profile,examples,localConfig,runFor,type Action} from '@/lib/agents'
import {active,waiting,type Business,type Task} from '@/lib/model'
type Open=(k:string,c?:Business,id?:string)=>void
type Save=(op:string,payload:any,after?:(data:any)=>void)=>Promise<void>
const exampleURLs=['','https://api.example.com/v1/chat/completions','https://api.example.com/v1/responses','https://api.anthropic.com/v1/messages','https://generativelanguage.googleapis.com/v1beta/models','http://127.0.0.1:11434/api/chat','my-adapter']
export function AgentList({list,open,match,choose}:{list:Business[],open:Open,match:(...words:string[])=>boolean,choose:(c:Business)=>void}){
 const [filter,setFilter]=useState('')
 const c=list.find(b=>b.id===filter)||list[0]
 if(!c)return null
 const s=studio(c)
 return <>
 <div className="subhead controls"><h2>Agents</h2>{list.length>1&&<select aria-label="Choose business" value={c.id} onChange={e=>setFilter(e.target.value)}>{list.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select>}
 <button className="secondary" onClick={()=>open('maintenance',c)}>Maintenance</button>
 <button className="secondary" onClick={()=>open('toolbox',c)}>Local tools</button>
 <button className="secondary" onClick={()=>open('channels',c)}><Bell size={16}/>Alerts</button>
 <button className="secondary" onClick={()=>open('worker',c)}><Server size={16}/>Worker settings</button>
 <button className="primary" onClick={()=>open('profile',c)}><Plus size={16}/>Add agent</button></div>
 <div className="paper autoBanner"><div className="line"><span className="statIcon c0"><Clock3 size={21}/></span><div><b>{c.name} · {s.paused?'Queue paused':s.runs.length+' authorized job'+(s.runs.length===1?'':'s')}</b><small>Automatic drafts run while the app is open. Tool jobs need a worker.</small></div></div>
 {agents(c).some(canDraft)&&<button className="secondary" onClick={()=>open('testAgent',c)}><ShieldCheck size={16}/>Test agent</button>}
 <button className="secondary" onClick={()=>open('pauseJobs',c)}>{s.paused?<Play size={16}/>:<Pause size={16}/>}{s.paused?'Resume':'Pause'}</button>
 <button className="secondary" onClick={()=>choose(c)}>View tasks</button></div>
 {s.runs.length>0&&<div className="table runTable">{s.runs.map(r=><button className="taskRow" key={r.id} onClick={()=>open('details',c,r.task)}><Bot size={20}/><div className="flex1"><b>{c.tasks.find(t=>t.id===r.task)?.title}</b><small>{r.agent} · {operations[r.action]} · {r.device?'Device':'Cloud'}</small></div><span className="tag">{r.started?'Claimed':'Queued'}</span><ChevronRight size={16}/></button>)}</div>}
 <div className="tiles">{agents(c).filter(a=>match(a.name,a.parent,a.model,c.name)).map(a=>{
 const tasks=c.tasks.filter(t=>t.assignee===a.name&&active(t))
 return <button key={a.name} className="paper tile agentTile" onClick={()=>open('profile',c,a.name)}>
 <div className="line"><span className="statIcon c0"><Bot size={22}/></span><div className="flex1"><h3>{a.name}</h3><small>Reports to {a.parent||'Founder'}</small></div><Settings2 size={17}/></div>
 <p>{a.instructions||'Open the profile to set a role and memory.'}</p>
 <div className="line chipsRow"><span className="tag">{a.secret===apiClaw.secret?'APIClaw · ':''}{a.model||a.format}</span><span className="tag"><BrainCircuit size={14}/> {a.history.length+(a.memory?1:0)} {a.history.length+(a.memory?1:0)===1?"memory":"memories"}</span><span className="tag">{a.skills?.filter(x=>x.enabled).length||0} {a.skills?.filter(x=>x.enabled).length===1?"skill":"skills"}</span><span className="tag">{a.tools.length} {a.tools.length===1?"tool":"tools"}</span></div>
 {a.tools.includes('openhuman')&&<small className="devAccess">OpenHuman · role permission</small>}
 {(a.tools.includes('research')||a.tools.includes('code')||a.tools.includes('pull'))&&<small className="devAccess">{[a.tools.includes('research')&&'Web search',a.tools.includes('code')&&(a.format==='ChatGPT'?'Code needs API model':'Code & test'),a.tools.includes('pull')&&'Draft PR'].filter(Boolean).join(' · ')}</small>}
 <div className="line foot">{tasks.length} open · {tasks.filter(t=>!waiting(t,c)&&t.status==='To do'&&!runFor(c,t)).length} ready<ChevronRight size={16}/></div></button>})}</div>
 <div className="subhead"><small>Choose <b>Create &amp; run</b> for a draft. For tools, save the task and select <b>Run agent</b>. Parent agents do not inherit memory or permissions.</small><button className="text" onClick={()=>open('snapshots',c)}>Recovery</button><button className="text" onClick={()=>open('export',c)}>Manual job packs</button></div>
 </>
}
export function AgentEditor({c,id,open,busy}:{c:Business,id?:string,open:Open,busy:boolean}){
 const a=agents(c).find(a=>a.name===id)||profile()
 const [preset,set]=useState<string>(a.secret===apiClaw.secret?'APIClaw':a.format)
 const claw=preset==='APIClaw'
 const format=claw?apiClaw.format:preset
 const same=format===a.format&&claw===(a.secret===apiClaw.secret)
 const locked=!!id&&studio(c).runs.some(r=>r.agent===id||r.action==='code'&&r.params.reviewer===id)
 return <>
 {locked&&<div className="callout warn">Finish or cancel outstanding jobs to change this profile.</div>}
 <div className="two"><label>Agent name<input name="name" defaultValue={a.name} readOnly={!!id} maxLength={48} required placeholder="Content editor"/></label>
 <label>Reports to<select defaultValue={a.parent} name="parent"><option value="">Founder</option>{agents(c).filter(p=>p.name!==id).map(p=><option key={p.name}>{p.name}</option>)}</select></label></div>
 <label>Standing instructions<textarea rows={3} name="instructions" maxLength={3000} defaultValue={a.instructions} placeholder="Responsibilities, boundaries and quality checks"/></label>
 <CommonSkill/>
 <SkillEditor initial={a.skills||[]} company={c} role={a.name}/>
 <div className="line"><b>Model connection</b><small>{format==='ChatGPT'?'Manual only':'Local worker'}</small></div>
 <input type="hidden" name="format" value={format}/>
 <label>Model provider or API format<select value={preset} onChange={e=>set(e.target.value)}><option value="APIClaw">APIClaw · Pro</option>{formats.map(f=><option value={f} key={f}>{f==='ChatGPT'?'Manual · no model':f}</option>)}</select></label>
 {claw?<div className="agentFields" key="claw">
 <input name="endpoint" type="hidden" value={apiClaw.endpoint}/>
 <input name="secret" type="hidden" value={apiClaw.secret}/>
 <label>Exact APIClaw model ID<input name="model" required maxLength={160} defaultValue={same?a.model:apiClaw.model}/></label>
 <small>Chat Completions · apiclaw.biz · one shared key and a daily limit across all businesses. Model requests include the context and files you select.</small>
 <button type="button" className="secondary" onClick={()=>window.computer.open(c.id,2)}>Manage APIClaw key and usage</button></div>
 :format!=='ChatGPT'&&<div className="agentFields" key={format}>
 <label>{format==='Custom adapter'?'Adapter alias':format==='Gemini'?'Models URL without model ID':'Full request URL'}<input name="endpoint" required defaultValue={same?a.endpoint:['Chat Completions','Responses','Custom adapter'].includes(format)?'':exampleURLs[formats.indexOf(format as any)]} placeholder={exampleURLs[formats.indexOf(format as any)]}/></label>
 <div className="two"><label>Exact model ID<input name="model" required defaultValue={same?a.model:''} placeholder="provider/model"/></label>
 <label>Local key variable<input name="secret" pattern="FH_KEY_[A-Z0-9_]+" placeholder="FH_KEY_MODEL" defaultValue={same?a.secret:''}/></label></div>
 <small>Provide the key only on your worker. Leave the variable blank for an unauthenticated local model. The local worker updates on save. When changing providers, use a new key variable.</small></div>}
 <details className="agentFields"><summary>Provider permissions and limits</summary>
 <label>Data destination<select name="dataClass" defaultValue={a.dataClass||'provider'}><option value="provider">Selected provider</option><option value="local">Local Ollama only</option></select></label>
 <small>Allowed attachment types. The selected protocol must support them too.</small>
 {['text','image','pdf','office'].map(x=><label key={x} className="tick"><input type="checkbox" name="inputTypes" value={x} defaultChecked={!a.inputTypes||a.inputTypes.includes(x)}/>{x.toUpperCase()}</label>)}
 <label>Daily requests across this agent’s assignments<input name="roleLimit" min={0} max={1000} type="number" required defaultValue={a.roleLimit??1000}/></label>
 <label>Estimated cost per analysis in US cents · optional<input name="estimateCents" min={0} max={1000000} type="number" defaultValue={a.estimateCents??''}/></label>
 <small>{a.checkedAt?'Last model response check · '+new Date(a.checkedAt).toLocaleString():'No current model response check'} · Run Test agent to refresh. This does not verify research access or prices.</small>
 <label>Daily requests for each task<input name="jobLimit" min={0} max={1000} type="number" required defaultValue={a.jobLimit??40}/></label>
 <label>Daily requests across this company<input name="dailyLimit" min={0} max={1000} type="number" required defaultValue={studio(c).dailyLimit??250}/></label>
 <small>Resets daily at 00:00 UTC. Device task ceiling 1,000. Provider limits also apply. No automatic provider switching.</small></details>
 <MemoryRecords initial={a.entries||[]} agent={a.name}/>
 <label>Private agent memory<textarea name="memory" maxLength={6000} defaultValue={a.memory} rows={4} placeholder="Persistent preferences, context and lessons for this agent only"/></label>
 <small>Only the founder and this role’s model receive this context. Keep credentials out. Approved reports add a short excerpt to this role’s last six memories.</small>
 {a.history.length>0&&<details><summary>Approved work · {a.history.length}</summary>{a.history.map((entry,i)=><p key={i}>{entry}</p>)}<label className="tick"><input type="checkbox" name="forget"/>Clear these excerpts when saving</label></details>}
 <div><b>Device permissions</b><p>For OpenHuman, enable OpenHuman specialists here and register Core under Connections. Enable web search as well for search and coding queries.</p><p>For development, enable web search and code editing. Draft PRs are a separate permission, used only after a successful code review job. Coding requires a device API model or Ollama.</p><p>Every role can request an isolated computer. Jobs require your authorization and a matching worker policy. Enable additional tools below.</p></div>
 <div className="toolList">{Object.entries(operations).filter(([op])=>op!=='model'&&op!=='computer').map(([k,name])=><label key={k} className="tick"><input type="checkbox" name="tools" value={k} defaultChecked={a.tools.includes(k as Action)}/>{name}</label>)}</div>
 {id&&c.tasks.filter(t=>active(t)&&t.assignee===id).map(t=><button type="button" className="callout" key={t.id} onClick={()=>open('details',c,t.id)}>{t.title} · {t.status}</button>)}
 <div className="bottom"><button type="submit" className="primary" disabled={busy||locked}>{id?'Save profile':'Create agent'}</button></div></>
}
export function QueueForm({c,t,open,busy}:{c:Business,t:Task,open:Open,busy:boolean}){
 const a=agents(c).find(a=>a.name===t.assignee)!
 const [action,set]=useState<Action>('model')
 const [mode,setMode]=useState('script')
 const [graph,setGraph]=useState('')
 const previous=t.research?.plan
 const [engine,chooseEngine]=useState<string>(previous?.engine&&a.dataClass!=='local'&&a.tools.includes('openhuman')?previous.engine:'brave')
 const [ohMode,changeMode]=useState('catalog')
 const [plan,setPlan]=useState(!!previous)
 const [assisted,setAssisted]=useState(previous?.assisted||false)
 const reviewers=agents(c).filter(x=>x.name!==a.name&&x.tools.includes('review')&&x.format!=='ChatGPT')
 const device=action!=='model'||a.format!=='ChatGPT'
 const ready=device&&studio(c).paired&&!(action==='openhuman'&&t.attachments?.length)&&(action!=='code'||a.format!=='ChatGPT')
 return <>
 <div><h3>{t.title}</h3><p>{a.name} · {a.model||a.format} · {device?'Device worker':'Select a model in this agent’s profile'}</p></div>
 {action!=='openhuman'&&!!t.attachments?.length&&<div className="callout"><b>{action==='computer'?'Copied into this job’s desktop':['send','draft'].includes(action)?'All files below go to this mailbox and message':'Shared with this model'}</b>{t.attachments.map(id=><p key={id}>{c.files.find(f=>f.id===id)?.name}</p>)}<small>{action==='computer'?'The desktop prefixes each filename with its position, starting at 1. Run ls input to see the names.':'Use a supported file format. Model-specific limits apply.'}</small></div>}
 <label>Operation<select name="action" value={action} onChange={e=>set(e.target.value as Action)}>{(['model','computer',...(t.attachments?.length&&a.format==='ChatGPT'?[]:a.tools.filter(x=>x!=='pull'&&x!=='review'&&(!t.attachments?.length||x!=='routine')))] as Action[]).map(k=><option key={k} value={k}>{operations[k]}</option>)}</select></label>
 <button type="button" className="text" onClick={()=>open('profile',c,a.name)}>Edit model or tool permissions</button>
 {action==='openhuman'&&<div className="agentFields">
 <label>OpenHuman request<select name="ohMode" value={ohMode} onChange={e=>changeMode(e.target.value)}>
 <option value="catalog">List specialists and fingerprints</option>
 <option value="guide">Read a specialist guide</option>
 {a.dataClass!=='local'&&<option value="delegate">Request a specialist draft</option>}
 </select></label>
 <small>Set up Core in Local workers → Connections. Each business and role uses a separate folder. Providers and permissions remain under your control.</small>
 {ohMode!=='catalog'&&<label>Specialist ID<input name="specialist" maxLength={64} required placeholder="ID from the catalog"/></label>}
 {ohMode==='delegate'&&<>
 <label>Reviewed definition SHA-256<input name="definition" required minLength={64} maxLength={64} placeholder="Fingerprint from this role’s catalog"/></label>
 <label>Exact prompt for this specialist<textarea rows={5} name="ohPrompt" maxLength={4000} required placeholder="Include only approved context. Do not include secrets."/></label>
 <label className="tick"><input type="checkbox" name="delegate" required/>I reviewed the specialist, disabled its tools and nested agents, and accept possible provider charges outside the Hub quota.</label></>}
 {ohMode==='guide'&&<small>Review the returned guide. Once the task is done, import it as a disabled skill in this role’s profile.</small>}
 {!!t.attachments?.length&&<p className="error">Use a separate task without attachments. This connector takes only the reviewed text.</p>}
 <label className="tick" key={ohMode}><input type="checkbox" required name="ohConfirmed"/>Authorize only this OpenHuman request. No automatic retry.</label></div>}
 {action==='computer'&&<>
 <label>Control mode<select name="computerMode" value={mode} onChange={e=>setMode(e.target.value)}>
 <option value="script">Run an exact Bash command</option>
 {a.format!=='ChatGPT'&&<><option value="terminal">Agent controls the terminal</option><option value="vision">Agent controls desktop and terminal</option></>}
 </select></label>
 {mode==='script'?<label>Bash commands<textarea name="command" className="code" rows={5} maxLength={8000} required placeholder={'pwd\nls -la input\npython3 --version'}/></label>:<label>Maximum model turns, including final answer<input type="number" name="steps" min={2} max={12} defaultValue={6} required/></label>}
 <label>Optional approved text export<input name="artifact" placeholder="result.txt" maxLength={64}/><small>Save this file in the guest home. Requires a dedicated export folder. Existing files stay unchanged.</small></label>
 <div className="callout"><b>Private Linux desktop · Offline</b><p>Each session starts fresh. Task files are copied to the input folder. A named UTF-8 text artifact up to 64 KB can return with the report.</p>
 {a.format==='ChatGPT'&&<p>For automatic control, select an API model in this role’s profile.</p>}{mode==='vision'&&<p>The selected vision model receives screenshots of this guest desktop, including any open files.</p>}</div>
 <a className="text" href="/kit/computer-guide.txt" download>Download computer setup guide</a></>}
 {action==='routine'&&<><label>Approved local action name<input name="routine" pattern="[a-zA-Z][a-zA-Z0-9_\-]*" maxLength={48} required placeholder="projectCheck"/></label>
 <p>The device operator defines the program, arguments, folder and permitted roles locally. This action runs on the actual worker computer and returns its text output.</p></>}
 {action==='code'&&<div className="agentFields">
 <div className="two"><label>Repository alias<input name="project" pattern="[a-zA-Z][a-zA-Z0-9_\-]*" maxLength={48} required placeholder="web"/></label>
 <label>Model turn limit<input name="turns" type="number" min={3} max={30} defaultValue={12} required/></label></div>
 <label>Code context<select name="graph" value={graph} onChange={e=>setGraph(e.target.value)}><option value="">Repository files and configured guides</option><option value="local">Local CodeGraph</option><option value="spanner">SpannerCG · shared repository</option></select></label>
 {graph&&<label>Symbol or file<input name="symbol" required maxLength={300} placeholder="OrderService or cart.ts"/></label>}
 {graph==='spanner'&&<small>Requires explicit whole-repository access. Shared results can include code outside the editable paths.</small>}
 <label>Independent reviewer<select name="reviewer"><option value="">Founder review only</option>{reviewers.map(x=><option key={x.name} value={x.name}>{x.name} · {x.model}</option>)}</select></label>
 <small>{reviewers.length?'A second model request receives the task, diff and test evidence. A request for changes blocks the candidate.':'To add a reviewer, enable code review on another API profile and allow that role on the worker.'}</small>
 <p>The worker reads the configured local branch, edits a separate checkout and runs required checks offline. Source files and check output may be sent to this agent’s model.</p>
 <div className="callout"><b>Stop for local review</b><p>Inspect the staged diff in VS Code, Cursor or your terminal. Pushing and opening a draft PR require a separate decision.</p></div>
 {a.format==='ChatGPT'&&<p className="error">Select an API model or Ollama in this agent’s profile before coding.</p>}
 <a className="text" href="/kit/engineering-guide.txt" download>Repository and test setup</a>
 </div>}
 {(action==='research'||(action==='code'&&a.tools.includes('research')))&&<>
 {a.dataClass!=='local'&&a.tools.includes('openhuman')&&<label>Search provider<select name="engine" value={engine} onChange={e=>chooseEngine(e.target.value)}>
 <option value="brave">Brave Search</option><option value="openhuman">OpenHuman · local SearXNG</option></select></label>}
 {engine==='openhuman'&&<small>Only public queries go to OpenHuman. SearXNG may use public engines. No Brave fallback. Resume with the same provider.</small>}
 {action==='research'&&<label className="tick"><input type="checkbox" id="researchPlan"  checked={plan} onChange={e=>setPlan(e.target.checked)}/>Plan several public searches</label>}
 {action==='research'&&plan?<div className="agentFields">
 {engine!=='openhuman'&&<fieldset><legend>Search routing</legend><small>Leave empty for Brave. Only selected services receive public queries. Local SearXNG first, then the most suitable engine. Up to one request per selected service per query. Provider charges can apply.</small>
 {['searxng','brave','serper','tavily','reach'].map(k=><label key={k} className="tick"><input type="checkbox" name="providers" value={k} defaultChecked={previous?.providers?.includes(k as any)}/>{k==='reach'?'Agent Reach · local bridge':k}</label>)}</fieldset>}
 <input type="hidden" name="multi" value="yes"/>
 {previous&&<label className="tick"><input type="checkbox" name="continuePlan" defaultChecked/>Resume saved evidence. Append new queries and origins after the existing lines. Uncheck to replace this report.</label>}
 <label>Public queries · one per line, up to 8<textarea name="queries" rows={4} maxLength={2410} required defaultValue={previous?.queries.join('\n')}/></label>
 <label>Permitted HTTPS origins · one per line<textarea name="origins" rows={3} required maxLength={6150} placeholder="https://example.com" defaultValue={previous?.origins.join('\n')}/></label>
 <small>Use Local workers → Connections → Permitted research pages to allow these sites for this business. Other matches remain leads.</small>
 <div className="pair"><label>Target sites<input required name="target" type="number" min={1} max={20} defaultValue={previous?.target||10}/></label>
 <label>Region<input name="region" key={engine} required readOnly={engine==='openhuman'} defaultValue={engine==='openhuman'?'ALL':previous?.region||'ALL'} maxLength={3} placeholder="ALL, IN, US"/></label></div>
 <div className="pair"><label>Results per query<input required name="limit" type="number" min={1} max={5} defaultValue={previous?.limit||5}/></label>
 <label>Page attempts per run<input required name="cap" type="number" min={1} max={24} defaultValue={previous?.cap||24}/></label></div>
 <label className="tick"><input type="checkbox" name="render" defaultChecked={previous?.render}/>Render inline scripts in an offline browser on permitted pages</label>
 <label className="tick"><input type="checkbox" name="assisted" checked={assisted} onChange={e=>setAssisted(e.target.checked)}/>These queries include model suggestions</label>
 {assisted&&<label className="tick"><input type="checkbox" name="modelQueries" required/>I authorize the exact suggested queries shown above</label>}
 <label className="tick"><input type="checkbox" name="retain" required/>I have permission to keep result URLs and short page excerpts with this task</label>
 <label className="tick"><input type="checkbox" name="toolAuto"/>Start this approved search plan automatically when workers resume</label>
 <label className="tick"><input type="checkbox" name="researchGrant"  required/>Authorize this list for {engine==='openhuman'?'OpenHuman via SearXNG':'selected services or Brave by default'}. Up to 8 queries, 24 page attempts and one optional model request. Check plan costs first.</label>
 </div>:<>
 <label>Web search query{action==='code'?' (optional)':''}<input name="query" maxLength={300} required={action==='research'||engine==='openhuman'} placeholder="Public documentation or search terms"/></label>
 <label>Results<input name="limit" type="number" min={1} max={5} defaultValue={3} required/></label>
 <small>Only your query goes to {engine==='openhuman'?'OpenHuman via SearXNG':'Brave Search'}. Approved sites use Blood Browser when configured, with Chromium as fallback. Other sources are labeled as snippets. Keep the query public.</small></>}
 {action==='research'&&a.format!=='ChatGPT'&&<label className="tick"><input type="checkbox" name="analyse" required={!!t.attachments?.length}/>Ask this model to summarize sources with citations</label>}</>}
 {!['openhuman','computer','routine','model','research','code'].includes(action)&&<div className="agentFields" key={action}>
 {action==='mcp'?<McpSelect c={c} name={a.name}/>:action==='send'||action==='draft'?<><label>Recipient<input type="email" required name="to"/></label><label>Subject<input name="subject" required/></label><label>Exact message<textarea name="text" required rows={5}/></label></>:<label>Action parameters · JSON<textarea className="code" name="params" required rows={8} maxLength={12000} defaultValue={JSON.stringify(examples[action],null,2)}/></label>}
 <small>{({browse:'Public and signed profiles support read, wait and assert. Only synthetic staging permits fill and click outside forms. Choose the profile and account in the JSON. No downloads.',inbox:'Returns selected message headers only. Use a limit of 1 to 10.',app:'Use a named app from your local worker policy.',aws:'Choose a configured AWS workflow and a reviewed image digest.',github:'Use a workflow alias and allowed input names.',read:'Read a text file in your dedicated folder.',write:'Create a new text file. Existing files are protected.'} as any)[action]}</small>
 {a.format!=='ChatGPT'&&!['send','draft'].includes(action)&&<label className="tick"><input name="analyse" required={!!t.attachments?.length} type="checkbox"/>Also send the result to this agent’s model for analysis</label>}
 </div>}
 {device&&!studio(c).paired&&<button type="button" className="secondary" onClick={()=>open('worker',c)}>Pair a worker first</button>}
 <div className={'callout '+(action==='model'?'':'warn')}>{action==='model'?'The model receives this assignment, the business brief and this agent’s memory. Usage may be billed.':action==='computer'?(mode==='script'?'This runs the entered script once in the guest.':'This lets the selected model operate inside the guest until its turn or time limit. Provider calls may incur charges.'):action==='code'?'This job can make multiple model calls. Provider and optional search fees may apply. No push or deployment.':action==='research'?'Search and optional model calls may incur fees.': 'The worker will execute these exact parameters once. External effects can happen before you review the result. Keep secrets out of this form.'} See Agent logs for progress. Use Local workers for manual jobs.</div>
 {studio(c).paused&&<small>The job will wait until the queue resumes.</small>}
 {action==='app'&&<fieldset><legend>Optional scheduled publication</legend><small>Only for the exact approved social payload and account. Choose local time up to 23 hours ahead. The worker has 15 minutes to start. Missed windows expire.</small><input type="datetime-local" name="publishTime"/><label className="tick"><input type="checkbox" name="scheduleConfirmed"/>I authorize automatic publication of this exact post at that time</label></fieldset>}
 {['code','computer'].includes(action)&&<label className="tick"><input type="checkbox" name="parallelConsent"/>Start this exact job automatically when capacity is available. Other authorized jobs can run at the same time. No PR or deployment.</label>}
 {action==='model'&&canDraft(a)&&<label className="tick"><input type="checkbox" name="startDraft" defaultChecked/>Start automatically when ready</label>}
 <label className="tick"><input type="checkbox" key={action+mode} required/>I authorize this operation for {c.name} on this device. The grant expires in 24 hours.</label>
 <div className="bottom"><button type="submit" className="primary" disabled={busy||!ready}>{action==='model'?'Queue assignment':'Authorize and queue'}</button></div></>
}
export function WorkerPanel({c,busy,save,download}:{c:Business,busy:boolean,save:Save,download:(name:string,data:unknown)=>void}){
 const s=studio(c)
 const [last,setLast]=useState('Checking…')
 useEffect(()=>{
  if(!s.paired)return
  let mounted=true
  fetch('/api/admin?business='+encodeURIComponent(c.id),{cache:'no-store'}).then(r=>r.json()).then((v:any)=>{
    if(mounted)setLast(v.lastSeen?new Date(v.lastSeen).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST':'No checks yet')
  }).catch(()=>{if(mounted)setLast('Unavailable')})
  return()=>{mounted=false}
 },[c.id,s.paired])
 return <>
 <div className="callout"><b>Local worker · {c.name}</b><p>Your business is linked on this PC. No login or pairing key is needed.</p><small>Last check · {last}</small></div>
 {s.profiles.some(oldStarter)&&<div className="callout"><b>Switch previous starter models</b><p>Switch {s.profiles.filter(oldStarter).length} QuickRouter starter profiles in this business to APIClaw · {apiClaw.model}. This keeps instructions, permissions and memory. Future model calls will send their context to APIClaw.</p>
 <button className="secondary" type="button" disabled={busy||!!s.runs.length} onClick={()=>save('switchStarters',{})}>Switch starter profiles to APIClaw</button>
 {s.runs.length>0&&<small>Finish or cancel pending jobs first.</small>}</div>}
 <p>The app updates the role list when you save. Add provider keys only in Connections. For local models, choose Ollama in the agent profile and specify the installed model name.</p>
 <button type="button" className="primary" onClick={()=>window.computer.open(c.id,1)}>Open local workers</button>
 <button type="button" className="secondary" onClick={()=>window.computer.open(c.id,2)}>Manage connections</button>
 <p>Use Policy folder under Workers to add permitted repositories, websites and other resources. Git and Docker are required for isolated code tests.</p>
 <Connections c={c} download={download}/>
 </>
}
function SkillEditor({initial,company,role}:{initial:import('@/lib/agents').Skill[],company:Business,role:string}){
 const guides=company.tasks.filter(t=>t.openHumanGuide?.role===role&&t.evidence.startsWith('OpenHuman guide · '+t.openHumanGuide.id+'\n')&&t.status==='Done'&&t.assignee===role&&/^OpenHuman guide · [a-zA-Z][a-zA-Z0-9_-]{0,63}\n/.test(t.evidence)&&t.evidence.length<=12000).slice(0,20)
 const [entries,set]=useState(initial),[note,error]=useState('')
 const patch=(i:number,v:object)=>set(entries.map((a,j)=>i===j?{...a,...v,...(!('enabled' in v)?{enabled:false}:{})}:a))
 return <>
 <details><summary>OpenHuman · specialist skills</summary>
 <p>Run OpenHuman specialists → Read a specialist guide on this role. Review the result before marking the task done. Import it here, inspect the full text and choose when it may apply. Permissions never come from a guide.</p>
 {guides.map(g=><button key={g.id} className="secondary" type="button" disabled={entries.length>=12||entries.some(e=>e.origin==='OpenHuman '+g.id)} onClick={()=>set([...entries,{name:g.evidence.split('\n')[0].slice(0,70),body:g.evidence.slice(g.evidence.indexOf('\n')+1),enabled:false,origin:'OpenHuman '+g.id,license:'Verify upstream terms',jobs:['model','research','code','review','computer']}])}>Import disabled · {g.evidence.split('\n')[0]}</button>)}
 </details>
 <SkillLibrary entries={entries} add={s=>set([...entries,s])}/>
 <input type="hidden" name="skills" value={JSON.stringify(entries)}/>
 <div className="line"><b>Skills · {entries.length} / 12</b><button className="secondary" type="button" disabled={entries.length>=12} onClick={()=>set([...entries,{name:'',body:'',enabled:true}])}><Plus size={16}/>Add skill</button></div>
 {entries.map((a,i)=><div className="plan" key={i}>
 <div className="line"><label className="tick"><input type="checkbox" checked={a.enabled} onChange={e=>patch(i,{enabled:e.target.checked})}/>Enabled</label><button type="button" className="text" onClick={()=>set(entries.filter((_,n)=>n!==i))}>Remove</button></div>
 <small>Version {a.version||1} · {a.origin||'Founder'} · {a.license||'Private'} · {a.checksum?.slice(0,12)||'Save to fingerprint'}</small>
 {a.previous&&<details><summary>Previous version {a.previous.version||1} · {a.previous.origin||'Founder'}</summary>
  <pre className="pre">{a.previous.body}</pre>
  <button type="button" className="secondary" onClick={()=>patch(i,{...a.previous,enabled:false})}>Restore as disabled draft</button>
  <small>Save, review the restored instructions, then enable separately.</small>
 </details>}
 <small>Changes disable this skill until reviewed after saving. Allowed work</small>
 <div className="line">{['model','research','code','review','computer'].map(x=><label key={x} className="tick"><input type="checkbox" checked={!a.jobs||a.jobs.includes(x)} onChange={e=>patch(i,{jobs:e.target.checked?[...(a.jobs||[]),x]:(a.jobs||['model','research','code','review','computer']).filter(k=>k!==x)})}/>{x}</label>)}</div>
 <input aria-label="Skill name"  placeholder="Skill name, e.g. release checklist" value={a.name} required maxLength={70} onChange={e=>patch(i,{name:e.target.value})}/>
 <textarea aria-label="Skill instructions" rows={4} required maxLength={12000} value={a.body} placeholder="Include the procedure, checks and expected output." onChange={e=>patch(i,{body:e.target.value})}/>
 </div>)}
 <label className="text importSkill">Import Markdown or text skills<input type="file" multiple accept=".md,.txt" hidden onChange={async e=>{
 const el=e.target,files=Array.from(el.files||[]);el.value='';error('')
 try{
  if(entries.length+files.length>12||files.some(f=>f.size>50000||!/\.(txt|md)$/i.test(f.name)))throw Error()
  const more=await Promise.all(files.map(async f=>({name:f.name.replace(/\.(md|txt)$/i,'').slice(0,70),body:await f.text(),enabled:false,origin:f.name.slice(-160),license:'Review required'})))
  if(more.some(m=>!m.body.trim()||m.body.length>12000))throw Error()
  set([...entries,...more])
 }catch{error('Use up to 12 text skills with 1–12,000 characters each.')}
 }}/></label>
 {note&&<small role="alert">{note}</small>}
 <small>Enabled skills are included in each new model request for this agent. Review imported instructions before enabling. Skills cannot grant tool permissions.</small>
 </>
}

export function Channels({c,open,busy}:{c:Business,open:Open,busy:boolean}){
 const s=studio(c)
 const docs={
 Slack:['Create a Slack app with chat:write and install it in your workspace. Invite the bot to a private channel or use its direct conversation.','FH_KEY_SLACK · FH_SLACK_CHANNEL'],
 Telegram:['Create a Telegram bot with BotFather. Start a private chat with it and obtain your chat ID.','FH_KEY_TELEGRAM · FH_TELEGRAM_CHAT'],
 WhatsApp:['Use a WhatsApp Business Platform sender, an opted-in recipient and an approved two-field message template. The guide includes a sample.','FH_KEY_WHATSAPP · FH_WHATSAPP_PHONE_ID · FH_WHATSAPP_TO · FH_WHATSAPP_TEMPLATE · FH_WHATSAPP_VERSION · FH_WHATSAPP_LANGUAGE']
 }
 return <>
 <div className="callout"><b>Dashboard notifications are on</b><p>New questions, approval requests and reviews appear in Decisions. Open an alert to respond.</p></div>
 {!s.paired&&<button type="button" className="secondary" onClick={()=>open('worker',c)}>Set up a worker to send messages</button>}
 <p>Choose where to send new alerts. Messages include the business name, role, request type and a reminder to check the local dashboard. Answer in the hub.</p>
 {(['Slack','Telegram','WhatsApp'] as const).map(n=><div className="plan" key={n}><label className="tick"><input type="checkbox" value={n} name="channels" disabled={!s.paired} defaultChecked={s.channels?.includes(n)}/>{n}</label>
 <p>{docs[n][0]}</p><small>{docs[n][1]}</small></div>)}
 <small>Set these values on the worker. Save here and start the worker. Provider costs may apply. Unchecking a channel cancels pending notifications for it.</small>
 <a className="text" href="/kit/worker-guide.txt" download>Download connection instructions</a>
 <div className="bottom"><button type="button" className="secondary" onClick={()=>open('worker',c)}>Worker settings</button><button className="primary" type="submit" disabled={!s.paired||busy}>Save alerts</button></div>
 </>
}
