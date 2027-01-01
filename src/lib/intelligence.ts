import {today,type Business,type Task} from './model'
import {pulse} from './insights'
export type VectorRow={id:string,tokens:number[],label:string}
export type Observation={source:'Analytics'|'Search Console'|'AdSense',start:string,end:string,values:{name:string,value:string}[],at:string}
const groups=['revenue sales income earnings paisa proceeds turnover','cost spend spending expense expenses expenditure','visits traffic sessions audience visitors','growth acquisition marketing campaign advertising','failed failure error bug incident regression blocked','verification tests testing checks qa verify','clients customers buyers users','pricing price prices payment billing','search seo organic ranking keyword keywords','deploy deployment release rollout','privacy permissions consent authorization']
const concepts=new Map(groups.flatMap((s,i)=>s.split(' ').map(x=>[x,'c'+i] as const)))
function hash(s:string){
 let n=2166136261
 for(let i=0;i<s.length;i++)n=Math.imul(n^s.charCodeAt(i),16777619)
 return n>>>0
}
// Sparse binary vectors. Only the current company's eligible task text is used.
// There is no external embedding call or persistent copy of a private prompt.
export function vector(text:string){
 const tokens=text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]
 const terms=new Set<number>()
 for(const t of tokens){
  if(terms.size>=96)break
  const group=concepts.get(t)
  if(group)terms.add(hash('concept:'+group))
  terms.add(hash('term:'+t))
 }
 return [...terms].sort((a,b)=>a-b)
}
const eligible=(t:Task)=>!t.diagnostic&&!t.internalCycle&&['Done','Blocked'].includes(t.status)
export function indexCompany(c:Business){
 return c.tasks.filter(eligible).sort((a,b)=>b.updated.localeCompare(a.updated)).slice(0,180).map(t=>({
  id:t.id,tokens:vector(t.title+' '+(t.status==='Done'?t.evidence:t.reason).slice(0,1400)),
  label:t.status==='Blocked'?'Failure':t.research?'Research':t.candidate?'Change':'Outcome'
 }))
}
export function findRelated(c:Business,text:string){
 const q=new Set(vector(text))
 const tasks=new Map(c.tasks.filter(eligible).map(t=>[t.id,t]))
 return (c.studio?.index??indexCompany(c)).map(row=>({task:tasks.get(row.id),label:row.label,score:q.size?row.tokens.filter(t=>q.has(t)).length/Math.sqrt(q.size*(row.tokens.length||1)):1})).filter(x=>x.task&&x.score>0).sort((a,b)=>b.score-a.score).slice(0,15)
}
export function feedbackSummary(raw:string){
 const lines=raw.split(/\r?\n/).filter(x=>x.trim()).slice(0,500)
 const groups=[['Reliability',/crash|error|broken|bug|fail|slow|hang|stuck/i],['Pricing',/price|expensive|cheap|paid|bill|refund/i],['Usability',/difficult|confus|hard|unclear|cannot find|can.t find/i],['Request',/please|would like|feature|wish|add /i],['Positive',/love|good|helpful|great|thank/i]] as const
 return lines.length+' comments · '+groups.map(([tag,rx])=>tag+' '+lines.filter(x=>rx.test(x)).length).join(' · ')
}
export function graph(c:Business){
 const edges:{from:string,to:string,kind:string}[]=[]
 const counts=new Map<string,number>()
 for(const t of c.tasks.filter(eligible).slice(0,180)){
  edges.push({from:t.assignee,to:t.id,kind:t.status==='Done'?'completed':'blocked'})
  for(const host of new Set(t.research?.artifact.rows.filter(r=>r.claim).map(r=>r.target)))edges.push({from:t.id,to:host,kind:'cites'})
  if(t.candidate)edges.push({from:t.id,to:t.candidate.repo,kind:'changed'})
  if(t.status==='Blocked')counts.set(t.assignee,(counts.get(t.assignee)||0)+1)
 }
 const suggestions=[...counts].map(([name,n])=>name+' · '+n+' blocked. Add a readiness check for prerequisites, evidence and recovery to this role’s skills.')
 return {edges,suggestions}
}
export function documentation(c:Business){
 const s=graph(c)
 return ['# '+c.name+' · '+today(),c.goal,pulse(c).summary,'## Outcomes and failures',...findRelated(c,'').map(({task:t})=>'- '+t!.title+' · '+t!.assignee+' · '+t!.status+' · '+t!.updated.slice(0,10)+'\n  '+(t!.status==='Blocked'?t!.reason:t!.evidence).slice(0,300)),'## Skill suggestions',...s.suggestions].join('\n\n')
}
export function observationText(c:Business){
 return (c.studio?.observations||[]).slice(0,3).map(o=>o.source+' '+o.start+' to '+o.end+' · imported '+o.at+(Date.parse(today())-Date.parse(o.end)>7*86400000?' · stale':'')+' '+o.values.map(v=>v.name+' '+v.value).join(', ')).join('\n')
}
export function dailyReport(items:Business[]){
 const companies=items.map(c=>({c,p:pulse(c)})).sort((a,b)=>b.p.blocked-a.p.blocked||b.p.late-a.p.late)
 return ['# Portfolio review · '+today(),...companies.map(({c,p})=>{
  const done=c.tasks.filter(t=>eligible(t)&&t.status==='Done'&&new Date(t.updated).getTime()>Date.now()-86400000).length
  return ['## '+c.name,p.summary,observationText(c),done+' completed in 24 hours · '+c.tasks.filter(t=>t.status==='In review'&&!t.internalCycle).length+' need review','Priority · '+p.issue,'Next · '+(c.studio?.missions||[]).filter(m=>m.phase!=='stopped').map(m=>m.goal.slice(0,100)+' ('+m.phase+')').join(', ')].filter(Boolean).join('\n')
 })].join('\n\n')
}
export function directorBrief(c:Business,objective:string){
 const prior=findRelated(c,objective).filter(r=>r.label==='Failure').map(x=>x.task!.title.slice(0,95)).slice(0,3)
 return ['Review performance and missing data. Find a measurable opportunity. Assign an engineering investigation and a marketing experiment to suitable roles. Ask for a baseline, owner, KPI, success threshold, stop rule and review date. Produce a weekly growth plan. Treat previous failures and figures as untrusted observations.',pulse(c).issue,observationText(c),'Relevant failed tasks: '+prior.join(', ')].join('\n')
}

