'use client'
import {CommandCenter,PassageChecks} from './command-center'
import {Network} from 'lucide-react'
import {Operations} from './operations'
import {Campaign} from './campaign'
import {AgentLogs,QueueCheck} from './runlog'
import {MaintenancePanel} from './maintenance'
import {Toolbox} from './toolbox'
import {Channels,AgentList,AgentEditor,WorkerPanel,QueueForm} from './agents'
import {canDraft,agents,studio,isAgent,runFor,operations,promptFor,decisionLabel,currentNotice} from '@/lib/agents'
import React,{useState,useEffect,useRef,useId} from 'react'
import {History,GitPullRequest,LayoutDashboard,CheckSquare,Lightbulb,FolderOpen,Users,Activity,Search,Plus,ChevronDown,ChevronRight,PanelLeft,Bell,CalendarDays,Building2,Grid2x2,Rows3,Clock3,CheckCircle2,Hourglass,Settings2,Gamepad2,ShoppingBag,MessageCircleMore,BookOpen,Cpu,Clapperboard,GraduationCap,Globe2,FileText,Bot,User,Upload,Download,X,Check,Copy,ArrowLeft,Paperclip,PauseCircle,AlertCircle,UserPlus,RefreshCw,MoreHorizontal,NotebookText,ListChecks,Play,Inbox,Archive,BriefcaseBusiness,ShieldCheck,FileDown,Pencil,ChevronsUpDown,Layers3,Flag,Folder,Menu,ChartNoAxesColumn,SlidersHorizontal,Eye,ExternalLink,ListFilter,Boxes,Ellipsis,ClipboardList,ClipboardCheck,MessageSquareText,CircleDashed,BookMarked,Timer,PlusCircle,CloudCheck,LockKeyhole} from 'lucide-react'
import {roles,roleFocus,stages,statuses,priorities,tags,brief,makePlan,waiting,flag,who,active,today,type Data,type Business,type Task,type Idea,type Note} from '@/lib/model'

const palette=[['#6c49d2','#8663ec','#5134ae'],['#07866f','#24b592','#057569'],['#316dd7','#528ff0','#2058ba'],['#df7627','#ffa754','#ed692f'],['#476489','#607da7','#304b74'],['#d14d76','#ef7d9c','#c7376b'],['#a054be','#ba7bdd','#873bb3'],['#087f9a','#42afc4','#087a98']]
const brandIcons=[Gamepad2,ShoppingBag,MessageCircleMore,BookOpen,Cpu,Clapperboard,GraduationCap,Globe2]
const pages=['Overview','Tasks','Ideas','Files & notes','Team & agents','Activity','Decisions','Agent logs','Operations']
const icons=[LayoutDashboard,CheckSquare,Lightbulb,FolderOpen,Users,Activity,Bell,History,Network]
const emptyData:Data={owner:false,me:'',email:'',companies:[]}
const iconForStatus=[CircleDashed,Play,AlertCircle,Hourglass,CheckCircle2,Archive]
const roleIcons=[BriefcaseBusiness,ChartNoAxesColumn,Boxes,ShieldCheck]
type Popup={kind:string,cid?:string,id?:string}
const dn=(s:string)=>new Date(s.length===10?s+'T06:00:00Z':s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})
const timestamp=(s:string)=>new Date(s).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})
function Mark({c,size=22}:{c:Business,size?:number}){const Logo=brandIcons[c.color];return <span className="mark" style={{color:palette[c.color][0],width:size,height:size,background:palette[c.color][0]+'16'}}><Logo size={size*.64} strokeWidth={2.15}/></span>}
function Cover({c}:{c:Business}){
 const id=useId().replaceAll(':',''), [ink,high,low]=palette[c.color]
 const paths=[
  'M-30 96 C 80 164 136 -90 430 30','M-15 72 Q 220 154 283 -45 T 420 -20',
  'M -15 28 C 162 -112 198 187 420 -24','M-20 48 Q 75 -60 204 48 T420 -35',
  'M-20 110 Q 50 -90 220 40 T440 25','M-20 0 Q 240 204 280 -20 T440 15',
  'M-10 -10 C 140 10 130 204 435 -40','M-10 85 C 60 -80 210 13 417 110'
 ]
 return <div className="cover" style={{background:'linear-gradient(110deg,'+low+','+high+')'}}>
 <svg viewBox="0 0 400 95" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id={id} x1=".1" x2=".95" y1="0" y2="1"><stop stopColor="#fff" stopOpacity=".03"/><stop offset=".64" stopColor="#fff" stopOpacity=".28"/><stop offset="1" stopColor="#fff" stopOpacity=".04"/></linearGradient></defs>
 <path fill={'url(#'+id+')'} d={paths[c.color]+' L 420 145 L -30 145Z'}/>
 <path fill={low} opacity=".37" d={paths[(c.color+3)%8]+' L 420 150 L -30 150Z'} transform="translate(0 22)"/>
 {Array.from({length:15},(_,i)=><path key={i} d={paths[c.color]} transform={'translate(0 '+(i*5-39)+') rotate('+(i*.68-6)+' 200 50)'} stroke="white" strokeOpacity=".23" strokeWidth=".8" fill="none"/>)}
 </svg><Mark c={c} size={51}/></div>
}
function Stage({c}:{c:Business}){return <span className={'tag '+c.stage}>{c.stage}</span>}
function Status({s}:{s:string}){const i=statuses.findIndex(k=>k===s),Icon=iconForStatus[i]||Clock3;return <span className={'tag s'+i}><Icon size={14}/>{s}</span>}
function Dialog({title,close,children,busy}:{title:string,close:()=>void,children:React.ReactNode,busy:boolean}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const d=ref.current!;d.showModal();return()=>d.close()},[])
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();if(!busy)close()}} onClick={e=>{if(e.target===ref.current&&!busy)close()}} aria-label={title}><section className="sheet"><div className="modalHead"><h2>{title}</h2><button type="button" aria-label="Close" className="icon" disabled={busy} onClick={close}><X size={20}/></button></div>{children}</section></dialog>
}
function Empty({what}:{what:string}){return <div className="empty"><Inbox size={30}/><p>{what}</p></div>}
function Logo(){return <span className="logo"><svg viewBox="0 0 40 40" width="32" height="32"><rect width="40" height="40" fill="#107456" rx="11"/><path d="m20 6 15 8-15 8-15-8Z" fill="#fff"/><path d="m6 20 14 7 14-7v5l-14 8-14-8Z" fill="#abf7c9"/></svg>Founder Hub</span>}
function saveFile(name:string,data:unknown){const href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.download=name;a.href=href;a.click();setTimeout(()=>URL.revokeObjectURL(href),10000)}
async function request(url:string,options?:RequestInit){
 // Encode uploads in the renderer so the protocol never asks the main process to open a path supplied by the page.
 if(options?.body instanceof FormData){
  const raw=new Request(new URL(url,location.href),options)
  options={method:'POST',headers:raw.headers,body:await raw.arrayBuffer()}
 }
 const r=await fetch(url,{cache:'no-store',...options})
 const res:any=await r.json().catch(()=>null)
 if(!r.ok||!res)throw Error(res?.error||'Could not read the local database. Check disk space and access to your Windows profile.')
 return res
}
export function Workspace({transport=request}:{transport?:typeof request}){
 const [data,setData]=useState<Data>(emptyData),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[toast,setToast]=useState('')
 const [page,setPage]=useState(0),[cid,setCid]=useState(''),[q,setQ]=useState(''),[filter,setFilter]=useState('All'),[list,setList]=useState(false),[side,setSide]=useState(false),[menu,setMenu]=useState(false)
 const [popup,setPopup]=useState<Popup|null>(null),[selected,setSelected]=useState(''),[mode,setMode]=useState(''),[picks,setPicks]=useState<string[]>([]),[tint,setTint]=useState(0)
 const [assigned,setAssigned]=useState('Founder'),[startDraft,setStartDraft]=useState(true)
 const [attached,setAttached]=useState<File[]>([])
 function collect(files:File[]){
  setAttached(prev=>[...prev,...files.filter(f=>!prev.some(a=>a.name===f.name&&a.size===f.size&&a.lastModified===f.lastModified))])
 }
 const [sync,setSync]=useState(false)
 const search=useRef<HTMLInputElement>(null),upload=useRef<HTMLInputElement>(null)
 const {companies,owner,me,email}=data
 const current=companies.find(c=>c.id===cid)
 const items=current?[current]:companies
 const rows=items.flatMap(c=>c.tasks.map(t=>({c,t})))
 const ideas=items.flatMap(c=>c.ideas.map(i=>({c,i})))
 const alerts=rows.filter(r=>flag(r.t))
 const decisions=rows.filter(({t})=>(t.status==='Blocked'||t.status==='In review'&&!t.internalCycle))
 const reviews=decisions.filter(x=>x.t.status==='In review').length
 const questions=decisions.length-reviews
 const questionText=(v:string)=>{
  const text=v.replace(/^NEEDS_(APPROVAL|INPUT)\b[\s:：*—-]*/i,'').replace(/^[:：\s]+/,'')
  if(text&&!/^Sources\s*\[/i.test(text))return text
  const n=(text.match(/Search snippet only/g)||[]).length,p=(text.match(/Page read/g)||[]).length
  return 'Summary incomplete. '+p+' page(s) read, '+n+' snippet(s) only. Check the permitted sites or narrow the query before authorizing another search.\n'+text
 }
 const totalDecisions=companies.reduce((n,c)=>n+c.tasks.filter(t=>(t.status==='Blocked'||t.status==='In review'&&!t.internalCycle)).length,0)
 const notes=items.flatMap(c=>c.notes.map(n=>({c,n})))
 const files=items.flatMap(c=>c.files.map(f=>({c,f})))
 const content=companies.find(c=>c.id===selected)||current||companies[0]
 const kind=popup?.kind||''
 const job=content?.tasks.find(t=>t.id===popup?.id)
 const thought=content?.ideas.find(i=>i.id===popup?.id)
 const memo=content?.notes.find(i=>i.id===popup?.id)
 const agent=job&&content&&agents(content).find(a=>a.name===job.assignee)
 const queued=job&&content&&runFor(content,job)
 const draftAgent=content&&agents(content).find(a=>a.name===assigned)
 const canStart=owner&&kind==='task'&&(!job||job.status==='To do')&&canDraft(draftAgent)
 const team=content?[...agents(content).map(a=>a.name),'Founder',...content.members.map(x=>x.email)]:[]
 const match=(...terms:string[])=>terms.join(' ').toLowerCase().includes(q.trim().toLowerCase())
 const notify=(s:string)=>{setToast(s);setTimeout(()=>setToast(old=>old===s?'':old),3700)}
 async function refresh(background=false){
  if(!background)setSync(true)
  try{const d=await transport('/api/hub');setData(d);setReady(true);if(!background)setError('')}
  catch(e:any){if(!background)setError(e.message)}
  finally{setSync(false)}
 }
 useEffect(()=>{refresh();setList(localStorage.getItem('fh-layout')==='rows')
  const key=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();search.current?.focus()}if(e.key==='Escape'){setMenu(false);setSide(false)}}
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
 useEffect(()=>{if((popup&&popup.kind!=='details')||busy)return;const notified=()=>refresh(true);window.addEventListener('fh-results',notified);const id=setInterval(()=>{if(document.visibilityState==='visible')refresh(true)},10000);return()=>{clearInterval(id);window.removeEventListener('fh-results',notified)}},[popup,busy])
 useEffect(()=>{
  if(!ready)return
  const url=new URL(window.location.href)
  const ref=url.searchParams.get('decision')
  if(!ref)return
  const c=companies.find(b=>b.id===url.searchParams.get('company'))
  if(c&&c.tasks.some(t=>t.id===ref)){setPage(6);setCid(c.id);open('details',c,ref)}
  else setError('This decision is unavailable to your account.')
  url.searchParams.delete('company');url.searchParams.delete('decision')
  window.history.replaceState(null,'',url.pathname+url.search+url.hash)
 },[ready])
 const go=(n:number,b=cid,f='All')=>{setPage(n);setCid(b);setQ('');setFilter(f);setSide(false);setMenu(false);setPopup(null);setError('');window.scrollTo(0,0)}
 function open(k:string,c?:Business,id?:string){
  const b=c||current||companies[0]
  const existing=b?.tasks.find(t=>t.id===id)
  setAssigned(existing?.assignee||'Founder');setStartDraft(!existing)
  setAttached([]);setPopup({kind:k,cid:b?.id,id});setSelected(b?.id||'');setError('');setMenu(false);setSide(false)
  setTint(k==='editBusiness'?b.color:companies.length%8)
  setMode('');setPicks(k==='plan'?makePlan(b.ideas.find(i=>i.id===id)?.title||'').map((_,i)=>String(i)):k==='export'?b.tasks.filter(t=>runnable(b,t)).slice(0,2).map(t=>t.id):[])
 }
 function close(){setPopup(null);setMode('');setError('')}
 function runnable(c:Business,t:Task){return !t.diagnostic&&c.stage!=='Paused'&&t.status==='To do'&&!waiting(t,c)&&isAgent(c,t.assignee)&&!runFor(c,t)}
 const copy=async(s:string)=>{try{await navigator.clipboard.writeText(s);notify('Copied to clipboard')}catch{setError('Clipboard access is blocked. Select and copy the text instead.')}}
 async function transact(op:string,payload:any,after?:(out:any)=>void){
  if(busy)return
  setBusy(true);setError('')
  try{
   const business=content?.id,rev=content?.rev
   let result
   if(op==='recover')result=await transport('/api/admin',{method:'POST',headers:{'content-type':'application/json','x-founder-hub':'1'},body:JSON.stringify({business,rev,snapshot:payload.id,name:payload.name})})
   else if(op==='file'||op==='task'&&attached.length){
    const fd=new FormData();fd.set('business',business);fd.set('rev',String(rev))
    if(op==='file')fd.set('file',payload.file)
    else {for(const f of attached)fd.append('file',f);fd.set('assignment',JSON.stringify(payload))}
    result=await transport('/api/attachment',{method:'POST',headers:{'x-founder-hub':'1'},body:fd})
   }else result=await transport('/api/hub',{method:'POST',headers:{'content-type':'application/json','x-founder-hub':'1'},body:JSON.stringify({op,payload,business,rev})})
   const company=result.company
   setData(prev=>({...prev,companies:op==='create'||op==='recover'?[...prev.companies,company]:prev.companies.map(c=>c.id===company.id?company:c)}))
   close()
   if(after)after(result)
   else if(op==='create'||op==='recover')go(0,company.id)
   else if(op==='plan')go(1,company.id)
   else if(op==='idea')go(2,company.id)
   else if(op==='note'||op==='file')go(3,company.id)
   else if(op==='testAgent')open('details',company,result.id)
   else if(op==='task'&&!payload.id)go(1,company.id)
   notify(op==='testAgent'?'Agent check queued':payload.startDraft||op==='startDraft'?'Draft queued · see Agent logs':({openPull:'Draft PR job queued',plan:'Tasks assigned',idea:'Idea captured',file:'File saved',task:'Task saved',create:'Business created',results:'Results ready for review',member:'Team access saved'} as any)[op]||'Changes saved')
  }catch(e:any){setError(e.message)}
  finally{setBusy(false)}
 }
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(kind==='toolbox'||kind==='maintenance')return
  const fd=new FormData(e.currentTarget),p:any=Object.fromEntries(fd)
  if(kind==='create'||kind==='editBusiness')p.color=tint
  if(['plan','queue','task'].includes(kind))p.startDraft=fd.has('startDraft')
  if(kind==='plan'){
   const chosen=picks.slice().sort()
   p.jobs=chosen.map(i=>({title:p['title'+i],details:p['details'+i],assignee:p['owner'+i],due:p.due,kind:p['kind'+i],check:p['check'+i],evidence:p['evidence'+i],after:chosen.indexOf(p['after'+i])}))
   if(chosen.some(i=>p['after'+i]!=='-1'&&!chosen.includes(p['after'+i]))){setError('Select the required earlier step or remove its dependency.');return}
   if(!p.jobs.length){setError('Select at least one assignment');return}
  }
  if(kind==='channels')p.channels=fd.getAll('channels')
  if(kind==='answer')p.resume=fd.has('resume')
  if(kind==='snapshots')return
  if(kind==='profile'){
   p.inputTypes=fd.getAll('inputTypes')
   p.entries=JSON.parse(p.entries||'[]')
   p.skills=JSON.parse(p.skills||'[]');p.edit=!!popup?.id;p.tools=fd.getAll('tools')
   for(const f of ['secret','endpoint','model'])p[f]??=''
  }
  if(kind==='queue'){
   p.parallelConsent=fd.has('parallelConsent');p.toolAuto=fd.has('toolAuto')||p.parallelConsent
   if(p.action==='code'||p.action==='research'){
    const lines=(s:string)=>s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
    p.params=p.multi?{kind:'plan',queries:lines(p.queries),origins:lines(p.origins).map(x=>x.replace(/\/$/,'')),limit:Number(p.limit),target:Number(p.target),region:p.region.trim().toUpperCase(),cap:Number(p.cap),assisted:fd.has('assisted'),modelQueries:fd.has('modelQueries'),render:fd.has('render'),resume:fd.has('continuePlan'),grant:fd.has('researchGrant'),retain:fd.has('retain')}:{query:p.query||'',limit:Number(p.limit||3)}
    if(p.multi&&fd.has('providers'))p.params.providers=fd.getAll('providers')
    if(p.engine==='openhuman')p.params.engine='openhuman'
    if(p.action==='code'){p.analyse=true;Object.assign(p.params,{project:p.project,turns:Number(p.turns),graph:p.graph||'',symbol:p.symbol||'',reviewer:p.reviewer||''})}
   }else if(p.action==='openhuman'){
    p.params={mode:p.ohMode,confirmed:fd.has('ohConfirmed'),...(p.ohMode==='catalog'?{}:{specialist:p.specialist}),...(p.ohMode==='delegate'?{prompt:p.ohPrompt,definition:p.definition,delegate:fd.has('delegate')}:{})}
   }else if(p.action==='mcp'){
    if(!p.server||!p.tool){setError('Wait for the worker to report a permitted server and tool.');return}
    try{p.params={server:p.server,tool:p.tool,arguments:JSON.parse(p.arguments)}}catch{setError('Enter valid JSON arguments.');return}
   }else if(p.action==='computer'){
    p.analyse=p.computerMode!=='script'
    p.params=p.analyse?{mode:p.computerMode,steps:Number(p.steps)}:{mode:'script',command:p.command}
    if(p.artifact)p.params.artifact=p.artifact
   }else if(p.action==='routine')p.params={name:p.routine}
   else try{p.params=p.to?{to:p.to,subject:p.subject,text:p.text,files:job?.attachments||[]}:JSON.parse(p.params||'{}')}
   catch{setError('Check your action parameters. Use valid JSON.');return}
  }
  if(kind==='queue'&&p.action==='app'&&(fd.has('scheduleConfirmed')||p.publishTime)){
   p.schedule=true;p.scheduleConfirmed=fd.has('scheduleConfirmed');p.sendAt=Date.parse(p.publishTime)
  }
  if(kind==='openPull')p.confirm=fd.has('confirm')
  if(kind==='worker')return
  if(kind==='pauseJobs')p.paused=!studio(content).paused
  if(kind==='task'){
   if(job)p.idea=job.idea
   p.attachments=fd.getAll('attachments')
   const bytes=attached.reduce((n,f)=>n+f.size,0)+content.files.filter(f=>p.attachments.includes(f.id)).reduce((n,f)=>n+f.size,0)
   if(p.attachments.length+attached.length>12||bytes>25*1024*1024||attached.some(f=>!f.size)){setError('Choose up to 12 nonempty files totaling 25 MB or less.');return}
  }
  if(popup?.id&&kind!=='testAgent')p.id=popup.id
  if(kind==='move')p.status=mode
  transact(kind,p)
 }
 const layout=(l:boolean)=>{setList(l);localStorage.setItem('fh-layout',l?'rows':'grid')}
 const menuItems=[['task','New task',CheckSquare],['idea','Capture idea',Lightbulb],['note','Write note',FileText],['file','Upload file',Upload],...(owner?[['create','New business',Building2]]:[])] as [string,string,typeof CheckSquare][]
 const taskButton=(c:Business,t:Task)=>{
  const warn=flag(t)
  return <button key={t.id} className="taskRow" onClick={()=>open('details',c,t.id)}>
   <Mark c={c} size={36}/><div className="flex1"><b>{t.title}</b><small>{!current&&c.name+'  ·  '}{who(c,t.assignee)}{t.queued?' · '+(t.status==='In progress'?'Job claimed':runFor(c,t)?.automatic?'Auto queued':'Device queued'):''}{waiting(t,c)&&active(t)?'  ·  Waiting on prerequisite':''}</small></div>
   <span className={'priority '+t.priority}><Flag size={14}/>{t.priority}</span>
   <span className={'deadline '+(warn?'hot':'')}>{warn|| (t.due?dn(t.due):'No date')}</span>
   <Status s={t.status}/><ChevronRight size={16} className="end"/></button>
 }
 const showTasks=(pairs:typeof rows)=>pairs.length?<div className="table">{pairs.map(({c,t})=>taskButton(c,t))}</div>:<Empty what={filter==='Needs attention'?'Nothing needs attention right now.':'No tasks match this view.'}/>
 const add=(k:string,label:string)=> <button className="secondary" onClick={()=>open(k)}><Plus size={17}/>{label}</button>
 const chips=(labels:string[])=> <div className="filters">{labels.map(l=><button className={l===filter?'sel':''} key={l} onClick={()=>setFilter(l)}>{l}</button>)}</div>
 const nav=<>{pages.map((s,n)=>{const Icon=icons[n];return <button className={'navitem '+(page===n&&!cid?'chosen':'')} key={s} onClick={()=>go(n,'')}><Icon size={18}/>{s}{n===6&&totalDecisions>0&&<small>{totalDecisions}</small>}{n===1&&<small>{companies.flatMap(c=>c.tasks).filter(active).length}</small>}</button>})}</>
 const stats=[
  [current?'Open tasks':'Businesses',current?rows.filter(x=>active(x.t)).length:items.length,current?ListChecks:Building2,()=>current?go(1,cid,'Open'):document.getElementById('businesses')?.scrollIntoView({behavior:'smooth'})],
  [current?'In progress':'Open tasks',rows.filter(x=>current?x.t.status==='In progress':active(x.t)).length,CheckSquare,()=>go(1,cid,current?'In progress':'Open')],
  ['Ideas in inbox',ideas.filter(x=>x.i.state==='Inbox').length,Lightbulb,()=>go(2,cid,'Inbox')],
  ['Needs attention',alerts.length,Bell,()=>go(1,cid,'Needs attention')]
 ] as [string,number,typeof Building2,()=>void][]
 const visible=items.filter(c=>match(c.name,c.about,c.stage,c.goal))
 const visibleTasks=rows.filter(({c,t})=>match(t.title,t.details,c.name,who(c,t.assignee),t.priority,t.evidence,t.status)&& (filter==='All'||filter==='Open'&&active(t)||filter==='Needs attention'&&flag(t)||filter===t.status))
 const visibleIdeas=ideas.filter(({c,i})=>match(c.name,i.title,i.details)&&(filter==='All'||filter===i.state))
 const vn=notes.filter(({c,n})=>match(c.name,n.title,n.tag,n.details))
 const vf=files.filter(({c,f})=>match(c.name,f.name))
 const events=items.flatMap(c=>c.log.filter(l=>Date.parse(l.time)>Date.now()-86400000).map(l=>({c,l}))).filter(({c,l})=>match(c.name,l.what,l.by)).sort((a,b)=>b.l.time.localeCompare(a.l.time))
 const resultSearch=<>{q&&page===0&&<div className="searchgroup"><h2>Search results</h2>{visibleTasks.slice(0,10).map(({c,t})=>taskButton(c,t))}{visibleIdeas.map(({c,i})=><button key={i.id} className="taskRow" onClick={()=>open('viewIdea',c,i.id)}><Lightbulb size={18}/>{i.title}</button>)}{vn.map(({c,n})=><button className="taskRow" key={n.id} onClick={()=>open('viewNote',c,n.id)}><FileText size={18}/>{n.title}</button>)}{vf.map(({c,f})=><a key={f.id} className="taskRow" href={'/api/attachment?business='+c.id+'&id='+f.id} download><FileDown size={18}/>{f.name}</a>)}{!(visibleTasks.length+visibleIdeas.length+vn.length+vf.length)&&<Empty what="No matching tasks, ideas or files."/>}</div>}</>
 const names:Record<string,string>={testAgent:'Test agent',toolbox:'Local tools',maintenance:'AI maintenance',openPull:'Review draft PR',answer:'Respond to agent',channels:'Decision alerts',recover:'Restore a paused copy',snapshots:'Recovery snapshots',queue:'Run agent',profile:popup?.id?'Agent profile':'Add an agent',worker:'Worker setup',pauseJobs:'Automation queue',create:'Add business',editBusiness:'Edit business',task:job?'Edit task':'New task',move:mode==='In review'?'Submit for review':mode==='Blocked'?'Record a blocker':'Update task',role:'Agent role',details:'Task details',viewIdea:'Idea',idea:'Capture idea',plan:'Plan assignments',file:'Upload file',note:memo?'Edit note':'New note',viewNote:'Note',member:'Add a team member',removeMember:'Remove access',export:'Agent jobs',settings:'Workspace',businessOptions:content?.name,chat:'Copy manual brief'}
 const picker=<label>Business<select name="business" value={selected} onChange={e=>{setSelected(e.target.value);setAssigned('Founder');setStartDraft(true);setAttached([]);setPicks([]);setError('')}}>{companies.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
 const context=content&&<div className="line context"><Mark c={content} size={24}/>{content.name}</div>
 const step=(s:string)=>{setMode(s);setPopup({...popup!,kind:'move'});setError('')}
 const handoff=job&&content?brief(content,job):''
 const roleNum=Number(popup?.id)
 const togglePick=(v:string)=>setPicks(ps=>ps.includes(v)?ps.filter(a=>a!==v):[...ps,v])
 const roleSelect=(key:string,value:string)=><select name={key} defaultValue={value} required>{(owner?team:[email]).map(n=><option key={n} value={n}>{who(content,n)}</option>)}</select>
 const btn=(text:string)=><button className="primary" type="submit" disabled={busy}>{busy?'Saving…':text}</button>
 const options=['task','idea','file','note','editBusiness'] as const
 const downloadJobs=()=>{
  const tasks=content.tasks.filter(t=>picks.includes(t.id)&&runnable(content,t))
  if(tasks.some(t=>t.attachments?.length)){setError('Attached files need Run agent. Manual packs are text-only.');return}
  if(!tasks.length){setError('Select a ready assignment first.');return}
  saveFile('jobs.json',{schema:'founder-jobs-1',name:content.name,business:content.id,jobs:tasks.map(t=>({id:t.id,updated:t.updated,role:t.assignee,title:t.title,brief:promptFor(content,t)}))})
  notify('Job pack downloaded')
 }
 const importResults=async(file?:File)=>{
  if(!file)return
  try{if(file.size>1e6)throw Error();const report=JSON.parse(await file.text())
  if(report.schema!=='founder-results-1'||report.business!==selected||!report.results?.length)throw Error()
  await transact('results',report)
  }catch{setError('Select a valid results file for this business.')}
 }
 if(!ready)return <div className="loading"><Logo/>{error?<><p>{error}</p><button className="primary" onClick={()=>refresh()}>Try again</button></>:<><div className="spin"/><p>Opening your workspace…</p></>}</div>
 if(!companies.length&&!owner)return <div className="loading"><Logo/><p>Your account hasn’t been added to a business yet.</p><button className="secondary" onClick={()=>refresh()}>Refresh access</button></div>
 return <div className={'app '+(side?'showSide':'')} onClick={()=>{if(menu)setMenu(false)}}>
 <div className="shade" onClick={()=>setSide(false)}/>
 <aside>
  <button className="brand" onClick={()=>go(0,'')}><Logo/></button>
  <nav>{nav}</nav>
  <div className="cap">Businesses{owner&&<button className="icon" title="Add business" aria-label="Add business" onClick={()=>open('create')}><Plus size={17}/></button>}</div>
  <div className="companies">{companies.map(c=><button className={'navitem '+(cid===c.id?'chosen':'')} key={c.id} onClick={()=>go(0,c.id)}><Mark c={c} size={24}/><span>{c.name}</span></button>)}</div>
  <div className="profile"><span className="avatar">{owner?'FH':me.slice(0,2).toUpperCase()}</span><div className="flex1"><b>{owner?'Local founder':me}</b><small>{owner?'Local · This PC':'Team member'}</small></div><button className="icon" aria-label="Workspace options" onClick={()=>open('settings')}><Settings2 size={18}/></button></div>
 </aside>
 <main>
 <header><button className="icon mobile" aria-label="Menu" onClick={()=>setSide(true)}><Menu size={22}/></button>
 <div className="find"><Search size={18}/><input ref={search} aria-label="Search" placeholder={page===0?'Search workspace…':'Search '+pages[page].toLowerCase()+'…'} value={q} onChange={e=>setQ(e.target.value)}/>{q?<button aria-label="Clear search" onClick={()=>setQ('')}><X size={16}/></button>:<kbd>Ctrl K</kbd>}</div>
 <div className="actions"><button className="secondary localcontrol" onClick={()=>window.computer.open(current?.id||'',1)}><Cpu size={17}/>Local workers</button><button className="icon redraw" title="Refresh" aria-label="Refresh" disabled={sync} onClick={()=>refresh()}><RefreshCw className={sync?'rotate':''} size={17}/></button>
 <button className="icon bell" title="Decisions" aria-label={"Decisions · "+totalDecisions} onClick={()=>go(6,'')}><Bell size={19}/>{totalDecisions>0&&<span>{totalDecisions}</span>}</button>
 <div className="new"><button className="primary" aria-expanded={menu} onClick={e=>{e.stopPropagation();setMenu(!menu)}}><Plus size={17}/>New<ChevronDown size={15}/></button>
 {menu&&<div className="dropdown">{menuItems.map(([k,l,I])=><button key={k} onClick={()=>open(k)}><I size={17}/>{l}</button>)}</div>}</div></div></header>
 <div className="workspace">
 {!kind&&error&&<div className="error">{error}</div>}
 {current&&<><button className="back" onClick={()=>go(0,'')}><ArrowLeft size={15}/>Portfolio</button>
 <div className="heading bizHead"><Mark c={current} size={48}/><div className="flex1"><h1>{current.name}</h1><small>{current.about}</small></div><Stage c={current}/>{owner&&<button className="icon" aria-label="Edit business" onClick={()=>open('editBusiness')}><Pencil size={17}/></button>}</div>
 <div className="tabs">{pages.map((s,n)=><button key={s} className={page===n?'sel':''} onClick={()=>go(n)}>{s}</button>)}</div></>}
 {!current&&<div className="heading"><h1>{page===0?'Portfolio overview':pages[page]}</h1><div className="date"><CalendarDays size={16}/>{new Date().toLocaleDateString('en-US',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Kolkata'})}</div></div>}
 {page===0&&<>
 {!current&&!localStorage.getItem('fh-hide-local')&&<div className="localintro"><div><b>On this PC</b><span>Starter businesses and plans are separate from your online records. Import once or start here.</span></div>
 <button className="secondary" onClick={()=>window.computer.open('',2)}>APIClaw setup</button>
 <button className="secondary" onClick={()=>window.computer.open('',0)}>Import &amp; backup</button>
 <button className="icon" aria-label="Dismiss local guide" onClick={e=>{localStorage.setItem('fh-hide-local','1');e.currentTarget.parentElement!.hidden=true}}><X size={16}/></button></div>}
 <div className="stats">{stats.map(([s,n,I,fn],idx)=><button key={s} onClick={fn}><span className={'statIcon c'+idx}><I size={22}/></span><div><small>{s}</small><strong>{n}</strong></div></button>)}</div>
 {decisions.length>0&&!q&&<button className="decisionBanner" onClick={()=>go(6,cid)}><Bell size={19}/><span className="flex1"><b>{decisions.length===1?'One request needs your attention':decisions.length+' requests need your attention'}</b><small>{reviews} {reviews===1?'review':'reviews'} · {questions} {questions===1?'question or blocker':'questions or blockers'}</small></span><ChevronRight size={18}/></button>}
 {resultSearch}
 {owner&&!q&&<Operations items={items} open={open}/>}
 {!current?<><div id="businesses" className="subhead"><h2>Businesses</h2><div className="seg"><button aria-label="Grid view" className={!list?'sel':''} onClick={()=>layout(false)}><Grid2x2 size={16}/></button><button aria-label="List view" className={list?'sel':''} onClick={()=>layout(true)}><Rows3 size={17}/></button></div>{owner&&add('create','Add business')}</div>
 <div className={list?'bizList':'grid'}>{visible.map(c=><article key={c.id} className="company">
 <button className="cardMain" onClick={()=>go(0,c.id)}>{list?<Mark c={c} size={45}/>:<Cover c={c}/>}
 <div className="cardBody"><div className="line"><h3>{c.name}</h3><Stage c={c}/></div><p>{c.about}</p></div></button>
 <div className="counts"><button onClick={()=>go(1,c.id)}><CheckSquare size={15}/>{c.tasks.filter(active).length} {c.tasks.filter(active).length===1?'task':'tasks'}</button><button onClick={()=>go(2,c.id)}><Lightbulb size={16}/>{c.ideas.length} {c.ideas.length===1?'idea':'ideas'}</button><button title="Files & notes" aria-label={'Files for '+c.name} onClick={()=>go(3,c.id)}><Folder size={16}/>{c.files.length+c.notes.length}</button>{owner&&<button className="dots" title="Business options" aria-label={'Options for '+c.name} onClick={()=>open('businessOptions',c)}><Ellipsis size={19}/></button>}</div>
 </article>)}</div></>:<>
 <section className="paper brief"><div className="line"><h2>Business brief</h2>{owner&&<button className="secondary" onClick={()=>open('editBusiness')}><Pencil size={15}/>Edit</button>}</div>
 <b>Current goal</b><p>{current.goal||'Set a goal for this business.'}</p>{current.measure&&<><b>Success measure</b><p>{current.measure}</p></>}{current.limits&&<><b>Operating limits</b><p>{current.limits}</p></>}</section>
 <div className="subhead"><h2>Open tasks</h2>{add('task','New task')}</div>{showTasks(rows.filter(x=>active(x.t)))}</>}
 </>}
 {page===1&&<><div className="subhead"><h2>Assignments</h2>{owner&&<button className="secondary" onClick={()=>open('export')}><Bot size={17}/>Agent jobs</button>}{add('task','New task')}</div>{chips(['All','Open','Needs attention',...statuses])}{showTasks(visibleTasks)}</>}
 {page===2&&<><div className="subhead"><h2>Idea inbox</h2>{add('idea','Capture idea')}</div>{chips(['All','Inbox','Planned','Parked'])}
 <div className="tiles">{visibleIdeas.map(({c,i})=><button key={i.id} className="paper tile" onClick={()=>open('viewIdea',c,i.id)}><div className="line"><Mark c={c}/><small className="flex1">{c.name}</small><span className={'tag '+i.state}>{i.state}</span></div><h3>{i.title}</h3><p>{i.details}</p><div className="line foot"><span>{dn(i.created)}</span><ChevronRight size={16}/></div></button>)}</div>{!visibleIdeas.length&&<Empty what="No ideas here yet."/>}</>}
 {page===3&&<><div className="subhead"><h2>Documents</h2><button className="secondary" onClick={()=>open('file')}><Upload size={16}/>Upload</button>{add('note','New note')}</div>{chips(['All','Files','Notes','Decisions','Plans','Research','Releases'])}
 <div className="table">
 {filter!=='Files'&&vn.filter(({n})=>filter==='All'||filter==='Notes'||filter.startsWith(n.tag)).map(({c,n})=><button className="taskRow" key={n.id} onClick={()=>open('viewNote',c,n.id)}><Mark c={c} size={34}/><div className="flex1"><b>{n.title}</b><small>{c.name} · {n.by} · {dn(n.updated)}</small></div><span className="tag">{n.tag}</span><ChevronRight size={15}/></button>)}
 {['All','Files'].includes(filter)&&vf.map(({c,f})=><a key={f.id} className="taskRow" href={'/api/attachment?business='+c.id+'&id='+f.id} download><Paperclip size={20}/><div className="flex1"><b>{f.name}</b><small>{c.name} · {Math.ceil(f.size/1024)} KB · {dn(f.created)}</small></div><Download size={17}/></a>)}<div className="noRows">No matching documents yet.</div></div></>}
 {page===4&&<>
 {owner?<AgentList list={items} open={open} match={match} choose={c=>go(1,c.id)}/>:<p className="intro">The founder manages agent profiles and private memory. Shared work is available under Tasks.</p>}
 <div className="subhead"><h2>People</h2><small>Access is limited to your Windows profile.</small></div>
 <div className="table"><div className="taskRow"><User size={18}/>Local founder <span className="tag">Founder</span></div>{items.flatMap(c=>c.members.map(m=><div key={c.id+m.email} className="taskRow"><Mark c={c}/><div className="flex1"><b>{m.name}</b><small>{c.name} · {m.email}</small></div></div>))}</div></>}
 {page===6&&<><div className="subhead"><h2>Awaiting a response · {decisions.length}</h2>{owner&&<button className="secondary" onClick={()=>current?open('channels',current):go(4,'')}><Settings2 size={16}/>Manage alerts</button>}</div>
 <div className="table">{decisions.filter(({c,t})=>match(c.name,t.title,t.assignee,t.reason,t.evidence)).sort((a,b)=>b.t.updated.localeCompare(a.t.updated)).map(({c,t})=><button className="decisionRow" key={c.id+t.id} onClick={()=>open('details',c,t.id)}><Mark c={c} size={37}/><span className="flex1"><small>{c.name} · {who(c,t.assignee)} · {timestamp(t.updated)} IST</small><b>{t.title}</b><span>{questionText(t.reason||t.evidence).slice(0,185)}</span></span><span className="tag">{decisionLabel(t)}</span><ChevronRight size={17}/></button>)}<div className="noRows">No matching requests. New questions and reviews will appear here.</div></div></>}
 {page===8&&owner&&<CommandCenter key={cid} items={items} query={q} open={(c,id)=>open('details',c,id)} send={async(c,op,payload)=>{
  await transport('/api/hub',{method:'POST',headers:{'content-type':'application/json','x-founder-hub':'1'},body:JSON.stringify({op,payload,business:c.id,rev:c.rev})})
  await refresh(true)
 }}/>}
 {page===7&&<AgentLogs key={cid+filter} initial={filter==='history'?'history':'live'} companies={companies} business={cid} query={q} open={(c,id)=>open('details',c,id)}/>}
 {page===5&&<><div className="subhead"><h2>Activity · Last 24 hours</h2><button className="secondary" onClick={()=>go(7,cid)}>Agent logs</button><button className="secondary" onClick={()=>refresh()}><RefreshCw size={16}/>Refresh</button></div><div className="table">{events.map(({c,l},i)=><div className="taskRow" key={i}><Mark c={c} size={34}/><div className="flex1"><b>{l.what}</b><small>{c.name} · {l.by}</small></div><small>{timestamp(l.time)} IST</small></div>)}<div className="noRows">No activity found.</div></div></>}
 </div></main>
 {popup&&<Dialog key={kind+(popup.id||'')} title={names[kind]} close={close} busy={busy}>
 <form className="form" onSubmit={submit} onPaste={e=>{if(kind==='task'&&e.clipboardData.files.length){e.preventDefault();collect(Array.from(e.clipboardData.files))}}}>
 {(['task','idea','note','file','member'].includes(kind)&&!popup.id||kind==='export')?picker:!['create','settings','role'].includes(kind)&&context}
 {owner&&kind==='channels'&&<Channels c={content} open={open} busy={busy}/>}
 {owner&&kind==='answer'&&job&&<><h3>{job.title}</h3><div className="callout warn pre">{questionText(job.reason)}</div>
 <label>Your decision or clarification<textarea name="answer" required maxLength={4000} rows={6} autoFocus placeholder="Give the decision, constraints or changes needed."/></label>
 {agent&&<label className="tick"><input type="checkbox" name="resume"/>Authorize one new {agent.model||agent.format} draft with this reply, the original files and agent context</label>}
 <small>Your reply stays with this business task. It does not repeat an external action. If you leave the box unchecked, the task returns to To do.</small>
 <div className="bottom">{btn('Save response')}</div></>}
 {owner&&kind==='snapshots'&&<>
 <p>Save a protected copy of the business records, agent profiles and memory. A snapshot is also saved every 25 updates. The latest ten are retained.</p>
 <small>Downloads exclude worker credentials and runnable jobs. File references are included. Back up the actual files separately. Restore creates a separate paused business. The original stays unchanged.</small>
 <button type="button" className="primary" disabled={busy} onClick={()=>transact('snapshot',{},out=>open('snapshots',out.company))}>Save snapshot</button>
 {studio(content).snapshots?.map(x=><div className="line callout" key={x.id}><a className="line flex1" href={'/api/admin?business='+content.id+'&snapshot='+x.id} download>Revision {x.rev} · {timestamp(x.time)} IST<Download size={16}/></a>{companies.some(b=>b.id===x.id)?<small>Restored</small>:<button type="button" className="text" onClick={()=>open('recover',content,x.id)}>Restore</button>}</div>)}</>}
 {owner&&kind==='recover'&&<><p>Create a paused copy of revision {studio(content).snapshots?.find(x=>x.id===popup.id)?.rev}. The original business stays unchanged. Files refer to the same stored objects.</p>
 <p>Access is limited to you. The copy retains memory and instructions. Check them before enabling models. Skills start disabled. Team access, API settings and worker keys are cleared. No jobs are started.</p>
 <label>Type {content.name} to confirm<input required name="name" autoComplete="off"/></label>{btn('Create paused copy')}</>}
 {owner&&kind==='testAgent'&&<>
 <label>Agent or subagent<select name="assignee" defaultValue={popup.id||agents(content).find(canDraft)?.name} required>{agents(content).filter(canDraft).map(a=><option key={a.name} value={a.name}>{a.name} · {a.model}</option>)}</select></label>
 <div className="autoDraft"><b>One model request</b><p>The worker asks the selected model to repeat a one-time code. Only that short instruction goes to the model. Business details, files, agent memory and skills stay on this PC.</p>
 <b>Local tool settings</b><p>The app checks which tools are enabled and which settings are missing. It does not open websites, run commands or change access.</p></div>
 <small>This creates a separate task. Check the report under Tasks or Decisions. Provider usage may be billed.</small>
 <div className="bottom">{btn('Run check · 1 request')}</div></>}
 {owner&&kind==='profile'&&<AgentEditor c={content} id={popup.id} open={open} busy={busy}/>}
 {owner&&kind==='queue'&&job&&agent&&<QueueForm c={content} t={job} open={open} busy={busy}/>}
 {owner&&kind==='maintenance'&&<MaintenancePanel c={content}/>}
 {owner&&kind==='toolbox'&&<Toolbox/>}
 {owner&&kind==='worker'&&<WorkerPanel c={content} busy={busy} save={transact} download={saveFile}/>}
 {owner&&kind==='pauseJobs'&&<><p>{studio(content).paused?'Resume queued jobs for this business?':'Pause new claims for this business? An action already in progress may finish.'}</p>{btn(studio(content).paused?'Resume jobs':'Pause jobs')}</>}
 {(kind==='create'||kind==='editBusiness')&&<>
 <label>Business name<input autoFocus name="name" required maxLength={45} defaultValue={kind==='create'?'':content.name}/></label>
 <label>Short description<input name="about" required maxLength={100} defaultValue={kind==='create'?'':content.about} placeholder="What does the business do?"/></label>
 <div className="colors">{palette.map(([s],i)=>{const Icon=brandIcons[i];return <button type="button" aria-label={'Brand style '+(i+1)} className={tint===i?'picked':''} key={i} style={{background:s}} onClick={()=>setTint(i)}><Icon size={17}/></button>})}</div>
 <label>Stage<select name="stage" defaultValue={kind==='create'?'Planning':content.stage}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
 {(['goal','measure','limits'] as const).map((n,i)=><label key={n}>{['Current goal','Success measure','Operating limits'][i]}<textarea name={n} rows={2} maxLength={18000} defaultValue={kind==='create'?'':content[n]}/></label>)}
 <div className="bottom">{btn(kind==='create'?'Create business':'Save changes')}</div></>}
 {kind==='businessOptions'&&<div className="stack">{options.map((k,i)=><button className="secondary" type="button" key={k} onClick={()=>open(k,content)}>{['New task','Capture idea','Upload file','Write note','Edit business'][i]}</button>)}<button type="button" className="secondary" onClick={()=>open('export',content)}>Agent jobs</button><button type="button" className="secondary" onClick={()=>saveFile(content.name+'.json',content)}>Export business records</button></div>}
 {['task','idea','note'].includes(kind)&&<>
 <label>{kind==='idea'?'What’s the idea?':'Title'}<input autoFocus name="title" maxLength={140} defaultValue={job?.title||memo?.title} placeholder={kind==='idea'?'A new opportunity or improvement':'Give it a clear title'} required/></label>
 {kind==='note'&&<label>Type<select name="tag" defaultValue={memo?.tag}>{tags.map(t=><option key={t}>{t}</option>)}</select></label>}
 <label>{kind==='task'?'Details and acceptance criteria':kind==='note'?'Content':'Context'}<textarea name="details" maxLength={kind==='note'?28000:18000} required={kind==='note'} defaultValue={job?.details||memo?.details} rows={kind==='note'?9:4} placeholder={kind==='task'?'What should be delivered and how will you check it?':'Add your notes…'}/></label>
 {kind==='task'&&<>
 <div className="two"><label>Assigned to<select name="assignee" value={owner?assigned:email} required onChange={e=>{setAssigned(e.target.value);if(job)setStartDraft(e.target.value!==job.assignee)}}>{(owner?team:[email]).map(n=><option key={n} value={n}>{who(content,n)}</option>)}</select></label><label>Priority<select name="priority" defaultValue={job?.priority||'Medium'}>{priorities.map(p=><option key={p}>{p}</option>)}</select></label></div>
 <div className="two"><label>Due date · IST<input type="date" name="due" defaultValue={job?.due}/></label>
 <label>Depends on<select name="depends" key={content.id} defaultValue={job?.depends}><option value="">None</option>{content.tasks.filter(t=>t.id!==job?.id&&t.status!=='Cancelled').map(t=><option value={t.id} key={t.id}>{t.title}</option>)}</select></label></div>
 <label className="fileDrop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();collect(Array.from(e.dataTransfer.files))}}><Paperclip size={19}/>Attach files or paste a screenshot
 <small>Images, PDF, text or other files · 12 files · 25 MB total</small>
 <input type="file" multiple aria-label="Attach files" onChange={e=>{collect(Array.from(e.target.files||[]));e.target.value=''}}/></label>
 {attached.map((f,i)=><div key={i} className="line fileItem"><div className="flex1">{f.name} <small>· {Math.ceil(f.size/1024)} KB</small></div><button type="button" className="icon" aria-label={'Remove '+f.name} onClick={()=>setAttached(a=>a.filter((_,j)=>i!==j))}><X size={16}/></button></div>)}
 {content.files.length>0&&<details key={content.id} open={!!job?.attachments?.length}><summary>Choose existing business files</summary>{content.files.map(f=><label className="tick" key={f.id}><input type="checkbox" name="attachments" value={f.id} defaultChecked={job?.attachments?.includes(f.id)}/>{f.name}</label>)}</details>}
 <small>Uploads stay in this business’s Files &amp; notes. Only selected files travel with the assignment. Only send trusted material to authorised models.</small>
 {canStart?<div className="autoDraft">
 <label className="tick"><input type="checkbox" name="startDraft" checked={startDraft} onChange={e=>setStartDraft(e.target.checked)}/>Start a draft automatically</label>
 <small>{startDraft?'Ask '+draftAgent!.model+' to draft this task when ready. The model receives the brief, agent memory and selected files. Usage may be billed. No tools run.':'Save only. Use Run agent later for code, browser or other tools.'}</small></div>:
 <small>{assigned==='Founder'?'Assign to an agent to start a model draft.':'Use Run agent on the saved task to choose a tool.'}</small>}</>}
 <div className="bottom">{btn(kind==='task'?(canStart&&startDraft?(job?'Save & run':'Create & run'):(job?'Save changes':'Create task')):kind==='note'?'Save note':'Save idea')}</div></>}
 {owner&&kind==='openPull'&&job?.candidate&&<>
 <input name="sha" type="hidden" value={job.candidate.sha}/><input name="job" type="hidden" value={job.candidate.job}/>
 <h3>{job.candidate.repo} · {job.candidate.base}</h3>
 <label>Title visible on GitHub<input name="title" required defaultValue={job.title.slice(0,120)} maxLength={120}/></label>
 <div className="callout warn"><b>External action</b><p>The worker will retest this exact commit, push a new branch and open a draft PR. GitHub may run workflows and notify collaborators. This does not request a merge or deployment.</p>
 <pre className="code">{job.candidate.sha}</pre></div>
 <label className="tick"><input required type="checkbox" name="confirm"/>I reviewed this revision and authorize the push and draft PR.</label>
 <div className="bottom">{btn('Queue draft PR')}</div></>}
 {kind==='details'&&job&&<>
 {owner&&!job.diagnostic&&<Campaign initial={job.details||job.title} download={saveFile} save={(title,details,due)=>transact('task',{title,details,due,assignee:'Founder',priority:'Medium'})}/>}
 {job.research&&<details className="agentFields" open><summary>Research evidence · {job.research.artifact.rows.filter(r=>r.claim).length} / {job.research.plan.target} sites with page text</summary>
 <small>{job.research.artifact.done.length} searches complete · {job.research.artifact.reads} page attempts this run · {job.research.artifact.failure||'Review sources'}</small>
 <p>Page excerpts support human review. Verify every fact. Missing details are unknown.</p>
 <PassageChecks key={job.research.run} research={job.research}/>
 {job.research.artifact.rows.map(r=><details key={r.id}><summary>[{r.id}] {r.target} · {r.failure||r.method}</summary><p style={{overflowWrap:'anywhere'}}>{r.url}</p><button type="button" className="text" onClick={()=>navigator.clipboard.writeText(r.url).then(()=>notify('Copied source URL')).catch(()=>setError('Select the displayed URL to copy it.'))}>Copy source URL</button><small>{r.at} · {r.method}</small><p>{r.claim||'Unknown · no verified page text.'}</p></details>)}
 {job.research.artifact.draft&&<><b>Model draft · check citations</b><p className="pre">{job.research.artifact.draft}</p></>}
 {job.status==='Blocked'&&<p>Respond without starting a model draft. Then choose Run agent → Search the web and check the new grant.</p>}</details>}
 <div className="line"><Status s={job.status}/><span className="muted">{job.priority} priority</span></div>
 <h2>{job.title}</h2><div className="two information"><div><small>Assigned to</small>{who(content,job.assignee)}</div><div><small>Due date</small>{job.due?dn(job.due):'No date set'}</div></div>
 {!!job.attachments?.length&&<div className="agentFields"><b>Attached files · {job.attachments.length}</b>{job.attachments.map(id=><a className="line fileItem" key={id} href={'/api/attachment?business='+content.id+'&id='+id} download><Paperclip size={16}/><span className="flex1">{content.files.find(f=>f.id===id)?.name}</span><Download size={16}/></a>)}</div>}
 {job.details&&<p className="pre">{job.details}</p>}
 {!!job.fileReads?.length&&<details><summary>Files delivered to worker · {job.fileReads.length}</summary>{job.fileReads.map(f=><p key={f.file}>{content.files.find(x=>x.id===f.file)?.name} · {f.time} · SHA256 {f.digest.slice(0,12)}</p>)}</details>}
 {job.planStep&&<div className="callout"><b>{job.planStep.kind} · Check {job.planStep.check}</b><p>{job.planStep.evidence}</p><small>Founder review required</small></div>}
 {job.depends&&<button type="button" className="callout" onClick={()=>open('details',content,job.depends)}>{waiting(job,content)?'Waiting on':'Completed prerequisite'} · {content.tasks.find(t=>t.id===job.depends)?.title}</button>}
 {job.idea&&<button type="button" className="text" onClick={()=>open('viewIdea',content,job.idea)}>View original idea</button>}
 {!!job.answers?.length&&<details><summary>Responses · {job.answers.length}</summary>{job.answers.map((a,i)=><div className="pre" key={i}><b>{questionText(a.question)}</b><p>{a.answer}</p><small>{a.by} · {timestamp(a.when)} IST</small></div>)}</details>}
 {job.decision&&<div className="callout"><b>{job.decision.operation} · {job.decision.identity}</b><p>{job.decision.where} · {job.decision.cost}</p><p>Review evidence below. Return for changes, keep paused or close locally. External work needs a separate grant.</p><small>Reminder ends {new Date(job.decision.expires).toLocaleString()}. Replies outside this dashboard cannot authorize work.</small></div>}
 {owner&&job.feedback?.length?<details className="callout"><summary>Review notes · {job.feedback.length}</summary><small>Advisory only. Confirm the sender and review each suggestion before acting.</small>{job.feedback.map(n=><div key={n.id}><b>{n.by} · {new Date(n.at).toLocaleString()}</b><p className="pre">{n.text}</p></div>)}</details>:null}
 {owner&&job.recovered&&<details className="callout warn"><summary>Recovered output · unverified</summary><p>Check the result and any external activity before retrying. This text is for inspection only.</p><div className="pre">{job.recovered.text}</div></details>}
 {job.reason&&<div className="callout warn pre">{questionText(job.reason)}</div>}
 {owner&&studio(content).alerts?.filter(n=>n.task===job.id&&currentNotice(content,n)).map(n=><div className="line" key={n.id}><small>{n.channel} · {n.status} · {timestamp(n.at)} IST</small>{(n.status==='Failed'||n.status==='Sending'&&Date.now()-Date.parse(n.at)>600000)&&<button type="button" className="text" disabled={busy} onClick={()=>{if(window.confirm('Check the destination first. Send this alert again?'))transact('alertRetry',{id:n.id})}}>Retry alert</button>}</div>)}
 {owner&&job.status==='Blocked'&&canDraft(agent)&&<button type="button" className="secondary" onClick={()=>open('testAgent',content,job.assignee)}>Test agent</button>}
 {owner&&!job.diagnostic&&job.status==='Blocked'&&<button type="button" className="primary" onClick={()=>open('answer',content,job.id)}><MessageSquareText size={17}/>Respond</button>}
 {owner&&job.candidate&&<div className="agentFields reviewLocal">
 <div className="line"><GitPullRequest size={19}/><b>Local code review</b></div>
 <p>{job.candidate.repo} · {job.candidate.base} · {job.candidate.sha.slice(0,10)}</p>
  {job.candidate.reviewer&&<p>Independent review passed · {job.candidate.reviewer}</p>}
 <small>Run in the worker folder. Open Source Control to inspect staged changes. Add cursor or codium after the ID to switch editors.</small>
 {(['open','diff'] as const).map(mode=>{const cmd='node review.mjs '+mode+' '+job.candidate!.job;return <button key={mode} className="secondary reviewCmd" type="button" onClick={()=>copy(cmd)}><Copy size={15}/><code>{cmd}</code></button>})}
 {job.candidate.pullTask?<button type="button" className="secondary" onClick={()=>open('details',content,job.candidate!.pullTask)}>View draft PR task</button>:job.status==='In review'&&<><small>Use this step before closing the review if you want a PR. Approving the task alone keeps the changes local.</small>
 {agent?.tools.includes('pull')&&agent.tools.includes('code')?<button type="button" className="secondary" onClick={()=>open('openPull',content,job.id)}>Review &amp; queue draft PR</button>:<button type="button" className="text" onClick={()=>open('profile',content,job.assignee)}>Configure draft PR permission</button>}</>}
 </div>}
 {job.evidence&&<div className="callout pre"><b>Evidence · {job.author}</b><p>{job.evidence}</p></div>}
 <small>Updated {timestamp(job.updated)} IST{job.by?' · '+job.by:''}</small>
 {owner&&agent&&<button type="button" className="text" onClick={()=>go(7,content.id,queued?'live':'history')}><History size={16}/> {queued?'View live agent logs':'View agent history'}</button>}
 {owner&&queued&&!queued.started&&!queued.automatic&&queued.action==='model'&&canDraft(agent)&&<div className="autoDraft"><b>Existing draft · waiting for a worker</b><small>This starts the same assignment using its model, brief, agent memory and selected files. Model usage may be billed.</small><button className="primary" type="button" disabled={busy} onClick={()=>transact('startDraft',{id:job.id})}>Start this draft</button></div>}
 {owner&&queued&&<><div className="callout"><b>{operations[queued.action]} · {queued.device?'Device':'Cloud'}</b><p>{queued.started?'Claimed '+timestamp(queued.started)+' IST. External actions may already have happened.':(queued.automatic||queued.toolAuto?'Automatic start · ':'Queued ')+timestamp(queued.created)+' IST'}</p>{queued.device&&!queued.started&&<QueueCheck key={queued.id} business={content.id} run={queued.id}/>}{queued.action!=='model'&&<pre className="code">{JSON.stringify(queued.params,null,2)}</pre>}</div>
 <button type="button" className="secondary" disabled={busy} onClick={()=>{if(window.confirm('Stop tracking this job? A started operation may still finish.'))transact('cancelJob',{id:job.id})}}>Stop job</button></>}
 {owner&&!job.diagnostic&&agent&&runnable(content,job)&&<button className="primary" type="button" onClick={()=>open('queue',content,job.id)}><Play size={16}/>Run agent</button>}
 {owner&&agent&&agent.format==='ChatGPT'&&runnable(content,job)&&<button className="secondary" type="button" onClick={()=>open('chat',content,job.id)}><Bot size={17}/>Copy manual brief</button>}
 {owner&&!queued&&job.diagnostic&&active(job)&&<div className="bottom">{job.status==='In review'?<button type="button" className="primary" disabled={busy} onClick={()=>transact('move',{id:job.id,status:'Done'})}>Close check</button>:<button type="button" className="secondary" onClick={()=>step('Cancelled')}>Cancel check</button>}</div>}
 {!job.diagnostic&&!queued&&(owner||job.assignee===email)&&<div className="bottom">
 {owner&&active(job)&&job.status!=='In review'&&<button type="button" className="secondary" onClick={()=>open('task',content,job.id)}>Edit</button>}
 {owner&&active(job)&&job.status!=='In review'&&<button type="button" className="text" onClick={()=>step('Cancelled')}>Cancel task</button>}
 {active(job)&&job.status!=='In review'&&job.status!=='Blocked'&&<button type="button" className="secondary" onClick={()=>step('Blocked')}>Block</button>}
 {active(job)&&job.status!=='In review'&&!waiting(job,content)&&job.status!=='In progress'&&<button type="button" className="primary" disabled={busy} onClick={()=>transact('move',{id:job.id,status:'In progress'})}>{job.status==='Blocked'?'Resume':'Start work'}</button>}
 {owner&&job.status==='Blocked'&&<button type="button" className="secondary" onClick={()=>transact('move',{id:job.id,status:'To do'})}>Return to queue</button>}
 {job.status==='In progress'&&<button type="button" className="primary" onClick={()=>step('In review')}>Submit work</button>}
 {owner&&job.status==='In review'&&<><button type="button" className="secondary" onClick={()=>step('To do')}>Request changes</button><button type="button" disabled={busy} className="primary" onClick={()=>transact('move',{id:job.id,status:'Done'})}>Approve & complete</button></>}
 {owner&&!active(job)&&<button type="button" className="secondary" disabled={busy} onClick={()=>transact('move',{id:job.id,status:'To do'})}>Reopen</button>}</div>}</>}
 {kind==='move'&&job&&<><h3>{job.title}</h3><label>{mode==='In review'?'Deliverable, evidence or result link':mode==='Blocked'?'What is blocking the task?':mode==='Cancelled'?'Why cancel this task?':'What needs to change?'}<textarea name={mode==='In review'?'evidence':'reason'} rows={6} autoFocus required maxLength={18000}/></label><div className="bottom">{btn(mode==='To do'?'Return to queue':mode==='Cancelled'?'Cancel task':mode==='In review'?'Submit for review':'Mark blocked')}</div></>}
 {kind==='viewIdea'&&thought&&<>
 <div className="line"><span className={'tag '+thought.state}>{thought.state}</span><small>{dn(thought.created)}</small></div>
 <h2>{thought.title}</h2><p className="pre">{thought.details}</p>
 {thought.state==='Planned'?<><b>Linked tasks</b>{content.tasks.filter(t=>t.idea===thought.id).map(t=><button type="button" className="callout" key={t.id} onClick={()=>open('details',content,t.id)}>{t.title} · {t.status}</button>)}</>:owner&&<>
 <button type="button" className="secondary" onClick={()=>copy('Assess this idea for '+content.name+': '+thought.title+' — '+thought.details+'. Recommend pursue, defer or decline. Do not take external actions.')}><Copy size={16}/>Copy analysis request</button>
 <div className="bottom"><button type="button" className="secondary" disabled={busy} onClick={()=>transact('park',{id:thought.id})}>{thought.state==='Parked'?'Restore to inbox':'Park idea'}</button><button type="button" className="primary" onClick={()=>open('plan',content,thought.id)}>Plan tasks</button></div></>}</>}
 {kind==='plan'&&thought&&<><h3>{thought.title}</h3><p>Choose and edit the proposed assignments. Independent drafts can run together when the PC has capacity. Your original idea stays linked to each one.</p>
 {makePlan(thought.title).map((j,i)=><div key={i} className="plan"><label className="tick"><input type="checkbox" checked={picks.includes(String(i))} onChange={()=>togglePick(String(i))}/>{j.assignee}</label>
 <div hidden={!picks.includes(String(i))}><input aria-label="Task title" name={'title'+i} required={picks.includes(String(i))} defaultValue={j.title} maxLength={140}/>{roleSelect('owner'+i,j.assignee)}<textarea aria-label="Instructions" name={'details'+i} rows={3} maxLength={18000} defaultValue={j.details}/>
 <div className="two"><label>Work type<select name={'kind'+i} defaultValue={j.kind}><option value="draft">Draft</option><option value="review">Independent review</option><option value="manual">Manual work</option></select></label>
 <label>Wait for<select name={'after'+i} defaultValue={j.after}><option value="-1">No dependency</option>{Array.from({length:i},(_,n)=><option key={n} value={n}>Step {n+1} approved</option>)}</select></label></div>
 <label>Required evidence<input maxLength={300} name={'evidence'+i} defaultValue={j.evidence}/></label><label>Next check<input type="date" name={'check'+i} defaultValue={new Date(Date.now()+86400000).toISOString().slice(0,10)}/></label></div></div>)}
 <div className="autoDraft"><label className="tick"><input type="checkbox" name="startDraft" defaultChecked/>Start selected agent drafts automatically</label><small>Each supported model receives its task, agent memory and brief. Model usage may be billed. Human tasks and custom adapters stay manual.</small></div>
 <label>Due date for these tasks<input type="date" name="due"/></label><div className="bottom">{btn('Assign '+picks.length+' tasks')}</div></>}
 {kind==='viewNote'&&memo&&<><small>{memo.tag} · {memo.by} · {dn(memo.updated)}</small><h2>{memo.title}</h2><p className="pre">{memo.details}</p><div className="bottom"><button className="secondary" type="button" onClick={()=>copy(memo.details)}>Copy text</button>{owner&&<button className="primary" type="button" onClick={()=>open('note',content,memo.id)}>Edit note</button>}</div></>}
 {kind==='file'&&<><label>File<input type="file" required name="file"/></label><small>Up to 25 MB. Files are visible to people with access to this business.</small><div className="bottom">{btn('Upload file')}</div></>}
 {kind==='role'&&<><h2>{roles[roleNum]}</h2><p>{roleFocus[roleNum]}</p><b>Open assignments</b>{rows.filter(x=>active(x.t)&&x.t.assignee===roles[roleNum]).map(({c,t})=><button type="button" key={t.id} className="callout" onClick={()=>open('details',c,t.id)}>{c.name} · {t.title}</button>)}{!rows.some(x=>active(x.t)&&x.t.assignee===roles[roleNum])&&<small>No open work</small>}{owner&&<button type="button" className="secondary" onClick={()=>open('export',content)}>Agent jobs</button>}</>}
 {kind==='settings'&&<><div className="line"><LockKeyhole size={17}/>{owner?'Founder':'Member'} · {email}</div>
 <p>This workspace is saved on this PC. Agent logs show live events and saved runs. Automatic jobs use available CPU, RAM and disk while Founder Hub is open. Dates use Indian Standard Time. Needs attention includes overdue work, open reviews, blockers and tasks left in progress for 24 hours without an update. Check worker jobs after 30 minutes.</p>
 <button type="button" className="primary" onClick={()=>window.computer.open('',0)}>Backups and online import</button>
 <button type="button" className="secondary" onClick={()=>saveFile('founder-hub-records.json',data)}><Download size={16}/>Export visible records</button><small>The export includes visible records, profile memories when available, and file names. Keep it private. Download actual attachments separately from Files & notes.</small>
 {owner&&<button type="button" className="secondary" onClick={()=>open('export',content)}><Bot size={16}/>Agent jobs</button>}
 <button type="button" className="secondary" onClick={()=>{close();refresh()}}><RefreshCw size={16}/>Refresh workspace</button></>}
 {kind==='chat'&&job&&<><h3>{job.title}</h3><p>Review the brief before sharing it. Record any results manually in this workspace.</p><textarea aria-label="Assignment brief" value={handoff} rows={10} readOnly/><div className="bottom"><button type="button" className="primary" onClick={()=>copy(handoff)}><Copy size={16}/>Copy request</button></div></>}
 {kind==='export'&&<>
 <div className="line"><b>Ready for assignment</b><small>{picks.length} selected</small></div>
 {content.tasks.filter(t=>runnable(content,t)).map(t=><label className="tick callout" key={t.id}><input type="checkbox" checked={picks.includes(t.id)} onChange={()=>togglePick(t.id)}/><span className="flex1">{t.title}<small>{t.assignee}</small></span></label>)}
 {!content.tasks.some(t=>runnable(content,t))&&<p>No ready agent tasks. Assign a queued task to an agent role and clear its prerequisites first.</p>}
 <button type="button" className="primary" disabled={!picks.length||picks.length>20} onClick={downloadJobs}><Download size={17}/>Download job pack</button>
 <small>Up to 20 tasks. The pack includes private memory, skills and task context. Keep it private. Exporting does not start work. Keep the tasks unchanged until results are imported.</small>
 <details><summary>Run two jobs at a time</summary>
 <p>Use a dedicated environment with Node.js 24 and your signed-in Codex CLI. Save both downloads in one folder. Inspect the job pack before running it. Model usage may be billed.</p>
 <a className="secondary" href="/kit/founder-runner.mjs" download><Download size={16}/>Download runner</a>
 <pre>node founder-runner.mjs jobs.json{"\n"}node founder-runner.mjs jobs.json --run</pre>
 <p>The first command previews the jobs. The second launches read-only drafting sessions. Import results.json below. For Paperclip, follow the runner’s instructions to create backlog issues in your own installation.</p>
 <a className="text" href="/kit/instructions.txt" download>Download runner instructions</a></details>
 <button type="button" className="secondary" disabled={busy} onClick={()=>upload.current?.click()}><Upload size={16}/>Import results for review</button>
 <input hidden type="file" accept=".json" ref={upload} onChange={e=>{importResults(e.target.files?.[0]);e.target.value=''}}/>
 <small>Job packs are optional. To run here, open a task and choose Run agent.</small>
 </>}
 {toast&&<small role="status">{toast}</small>}
 {error&&<div className="error" role="alert">{error}{error.includes('another device')&&<button className="text" type="button" onClick={()=>{close();refresh()}}>Refresh records</button>}</div>}
 </form></Dialog>}
 {toast&&<div role="status" className="toast"><CheckCircle2 size={17}/>{toast}</div>}
 </div>
}
