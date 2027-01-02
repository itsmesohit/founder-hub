import React,{useEffect,useState} from 'react'
import {Activity,History,ChevronRight,ArrowUpRight,CircleCheck,Clock3,AlertCircle} from 'lucide-react'
import {agents,operations,studio,type Action} from '@/lib/agents'
import {waiting,type Business} from '@/lib/model'

type Row={seq:number,business:string,agent:string,action:Action,automatic:number,run:string,task:string,created:string,started:string,closed:string,phase:string,steps:[string,string][]}
type Page={runs:Row[],more:boolean,paused:boolean,count:number}
const labels:Record<string,string>={
 resources:'Waiting for local resources',queued:'Queued for automatic start',manual:'Queued for a worker',connecting:'Connecting to the worker',started:'Worker accepted task',files:'Reading selected attachments',working:'Preparing the task',model:'Waiting for a model response',response:'Model replied',editing:'Editing project files',testing:'Running project checks',reviewer:'Waiting for the reviewer',reviewing:'Preparing code review',research:'Researching sources',saving:'Saving the result',submitted:'In review',blocked:'Blocked',stopped:'Stopped',interrupted:'Interrupted · verify before retrying',missing_key:'Needs a key in Connections',quota:'Daily limit reached or set to zero',cooldown:'Waiting for provider rate limit',startup_failed:'Check worker and System checks',policy:'Check local profile access'
}
const display=(phase:string)=>labels[phase]||'Waiting'
const day=(value:string)=>new Date(value).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Kolkata',hour12:false})
const clock=(start:string,end:string)=>{
 const s=Math.max(0,Math.floor(((end?Date.parse(end):Date.now())-Date.parse(start))/1000))
 return (s>=3600?Math.floor(s/3600)+'h ':'')+(s>=60?Math.floor(s/60)%60+'m ':'')+s%60+'s'
}
const warning=new Set(['resources','blocked','interrupted','missing_key','quota','cooldown','startup_failed','policy'])
const checks:Record<string,[string,number?]>={
 auto_paused:['Automatic starts are paused. Resume them under Workers when you are ready.',1],
 business_paused:['This business or its jobs are paused. Review the business and its worker settings.',1],
 dependency:['Finish the prerequisite task first.'],
 assignment:['Check the task status and assigned role.'],
 authorization:['Authorization expired or the task, policy or files changed. Review the task before queuing it again.'],
 active:['A worker has already claimed this run. Open live logs for progress.'],
 gone:['This job is no longer queued. Refresh the task.'],
 stopped:['Emergency stop is on. Inspect interrupted jobs before unlocking workers.',1],
 locked:['Unlock the Windows session to continue.'],
 leased:['Another job holds this resource. Check running and interrupted jobs first.',1],
 busy:['Another local operation is running. Wait for it to finish, then check again.'],
 role_limit:['This agent reached its daily limit across assignments. Check again after 05:30 IST.'],
 task_limit:['This task reached its daily model limit. Check again after 05:30 IST.'],
 business_limit:['This business reached its daily model limit. Check again after 05:30 IST.'],
 device_limit:['This PC reached its daily model limit. Check again after 05:30 IST.'],
 file_type:['The role or model cannot accept this attachment type. Review the files or choose a compatible model.'],
 reviewer:['The selected reviewer is unavailable. Review the coding assignment.'],
 missing_key:['Save the required model key for this agent or reviewer in Connections.',2],
 search_key:['Save the Brave search key for this business as FH_KEY_SEARCH in Connections.',2],
 serper_key:['This plan includes Serper. Save FH_KEY_SERPER for this business in Connections.',2],
 tavily_key:['This plan includes Tavily. Save FH_KEY_TAVILY for this business in Connections.',2],
 reach_key:['This plan includes Agent Reach. Configure its local bridge and FH_KEY_REACH in Connections.',2],
 quota:['APIClaw is paused or out of local requests. Check the daily limit in Connections.',2],
 cooldown:['APIClaw is temporarily rate limited. Check Connections before retrying.',2],
 vault:['Could not read saved credentials. Check the Windows account and Connections.',2],
 core:['Check the local OpenHuman connection and the role’s OpenHuman permission.',2],
 delegation:['This business has OpenHuman delegation turned off. Review its settings.',2],
 policy:['Check this business’s local profile and the role’s tool permissions.',1],
 sample_unavailable:['Cannot read available system resources. Run System checks before retrying.',4],
 cpu_load:['CPU load is high. Wait for it to drop. The task stays queued.',1],
 cpu_slots:['Other jobs or the CPU reserve use the available threads. Check active workers.',1],
 ram_slots:['The memory reserved for jobs and Windows leaves too little RAM. Close unused apps or wait.',1],
 disk_slots:['Running jobs have reserved the remaining disk space. Wait for cleanup or check free space.',4],
 heavy_ram:['Heavy work needs at least 4 GB of free RAM. Close unused apps or wait.',4],
 heavy_disk:['Heavy work needs at least 20 GB of free disk space. Check storage.',4],
 light_ram:['This job needs at least 1.5 GB of free RAM. Close unused apps or wait.',4],
 light_disk:['This job needs at least 1 GB of free disk space. Check storage.',4],
 automatic:['Local checks passed. This job can start automatically when its turn arrives.'],
 manual:['Local checks passed. Use Run once or a matching worker session for this manual job.',1]
}
export function QueueCheck({business,run}:{business:string,run:string}){
 const [state,setState]=useState('')
 const inspect=async()=>{
  setState('checking')
  try{setState(await window.computer.inspect(business,run))}catch{setState('policy')}
 }
 const result=state&&state!=='checking'?(checks[state]||checks.policy):null
 return <div className="queueCheck">
  <button type="button" className="secondary" disabled={state==='checking'} onClick={inspect}>{state==='checking'?'Checking…':'Check readiness'}</button>
  <small role="status">{result?result[0]:'Local checks only. No API request.'}</small>
  {result&&result[1]!==undefined&&<button type="button" className="text" onClick={()=>window.computer.open(business,result[1])}>{result[1]===2?'Connections':result[1]===4?'System checks':'Workers'} <ArrowUpRight size={14}/></button>}
 </div>
}

export function AgentLogs({companies,business,query,open,initial='live'}:{companies:Business[],business?:string,query:string,open:(c:Business,id:string)=>void,initial?:string}){
 const [tab,setTab]=useState(initial),[company,setCompany]=useState(business||''),[agent,setAgent]=useState('')
 const [cursors,setCursors]=useState<number[]>([]),[data,setData]=useState<Page|null>(null),[error,setError]=useState(false)
 const [details,setDetails]=useState<Record<string,boolean>>({})
 const live=tab==='live'
 const eligible=companies.filter(c=>!company||company===c.id)
 const names=[...new Set(eligible.flatMap(c=>agents(c).map(a=>a.name)))].sort()
 const endpoint='/api/runs?'+new URLSearchParams({business:company,agent,view:tab,before:String(cursors.at(-1)||'')})
 useEffect(()=>{
  let closed=false,timer:ReturnType<typeof setTimeout>
  setData(null);setError(false)
  const load=async()=>{
   try{
    const r=await fetch(endpoint,{cache:'no-store'})
    if(!r.ok)throw Error()
    const page=await r.json()
    if(!closed){setData(page);setError(false)}
   }catch{if(!closed)setError(true)}
   if(!closed)timer=setTimeout(load,document.hidden?8000:live?1100:3600)
  }
  void load()
  return()=>{closed=true;clearTimeout(timer)}
 },[endpoint])
 const rows=(data?.runs||[]).flatMap(r=>{
  const c=eligible.find(x=>x.id===r.business),t=c?.tasks.find(x=>x.id===r.task)
  return c&&t&&[t.title,c.name,r.agent,operations[r.action],display(r.phase)].join(' ').toLowerCase().includes(query.trim().toLowerCase())?[{r,c,t}]:[]
 })
 const choose=(s:string)=>{setCursors([]);setTab(s)}
 return <div className="runPanel">
  <div className="runFilters">
   <div className="runSwitcher">{['live','history'].map(v=><button key={v} aria-pressed={tab===v} onClick={()=>choose(v)}>{v==='live'?<Activity size={16}/>:<History size={16}/>}{v==='live'?'Live':'History'}{tab===v&&data?' · '+data.count:''}</button>)}</div>
   {!business&&<select aria-label="Filter business" value={company} onChange={e=>{setCursors([]);setCompany(e.target.value);setAgent('')}}><option value="">All businesses</option>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
   <select aria-label="Filter agent" value={agent} onChange={e=>{setCursors([]);setAgent(e.target.value)}}><option value="">All agents</option>{names.map(n=><option key={n}>{n}</option>)}</select>
   <button className="secondary" onClick={()=>window.computer.open(company,1)}>Worker controls</button>
  </div>
  <div className="runMeta"><span className={error?'disconnected':''}>{error?'Update failed · reconnecting':live?'Live updates · IST':'Last 24 hours · IST'}</span>
   <span>{live?'Key events only · History clears after 24 hours.':'Only key events are kept. Task reports stay in Decisions or Tasks.'}</span></div>
  {data?.paused&&live&&<div className="callout warn">Automatic starts are paused. Use Worker controls to resume them.</div>}
  {rows.map(({r,c,t})=>{
   const active=!!r.started&&!r.closed&&r.phase!=='interrupted'
   const paused=!r.started&&!r.closed&&(studio(c).paused||c.stage==='Paused'||r.automatic&&data?.paused)
   const state=paused?'Paused':!r.started&&!r.closed&&waiting(t,c)?'Waiting for prerequisite':display(r.phase)
   const expanded=details[r.run]??active
   const Icon=warning.has(r.phase)?AlertCircle:active?Activity:r.phase==='submitted'?CircleCheck:Clock3
   return <article key={r.run} className={'runCard '+(active?'activeRun':'')}>
    <button className="runLine" aria-expanded={expanded} onClick={()=>setDetails(old=>({...old,[r.run]:!expanded}))}>
     <ChevronRight className={expanded?'turn':''} size={17}/>
     <div className="flex1"><small>{c.name} · {r.agent}</small><b>{t.title}</b><small>{operations[r.action]} · {r.automatic?'Automatic':'Manual'} · {day(r.created)}</small></div>
     <span className={'runBadge '+(warning.has(r.phase)?'caution':active||r.phase==='submitted'?'success':'')}><Icon size={15}/>{state}</span>
     <span className="runTime">{clock(r.started||r.created,r.closed)}<small>{r.started?'run time':r.closed?'total':'waiting'}</small></span>
    </button>
    {expanded&&<div className="runSteps">
     {!r.started&&!r.closed&&<QueueCheck business={c.id} run={r.run}/>}
     <ol>{!r.steps.length&&<li>No new events in the last 24 hours.</li>}{r.steps.map(([at,code],i)=><li key={i}><time dateTime={at}>{day(at)}</time><span>{display(code)}</span></li>)}</ol>
     <div className="runFoot"><small>Run {r.run.slice(0,8)} · {r.steps.length} events</small><button className="secondary" onClick={()=>open(c,t.id)}>{r.closed?'View task & result':'Open task'} <ArrowUpRight size={15}/></button></div>
    </div>}
   </article>
  })}
  {data&&!rows.length&&<div className="table runEmpty"><Clock3 size={24}/><h3>{query||agent?'No matching runs on this page':live?'No tasks running or queued':'No completed runs yet'}</h3><small>{live?'Assign a task to an agent with automatic start enabled.':'Finished runs appear here with their event history.'}</small>{live&&<button className="text" onClick={()=>choose('history')}>View history →</button>}</div>}
  {!data&&!error&&<small>Loading agent logs…</small>}
  {data&&(!!cursors.length||data.more)&&<div className="runFoot"><button className="secondary" disabled={!cursors.length} onClick={()=>setCursors(x=>x.slice(0,-1))}>Newer</button><small>Page {cursors.length+1}</small><button className="secondary" disabled={!data.more} onClick={()=>setCursors(x=>[...x,data.runs.at(-1)!.seq])}>Older</button></div>}
 </div>
}
