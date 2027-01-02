import {reconciliation} from './settlements'
import {active,today,type Business} from './model'
import {activeEntries,type Entry} from './role-memory'
import {studio} from './agents'
import {z} from 'zod'
const cents=z.number().int().nonnegative().max(99999999999)
const count=z.number().int().nonnegative().max(9999999999)
const date=z.string().date()
export const metricRow=z.object({day:date,currency:z.enum(['USD','GBP','INR','CAD','EUR','AUD','SGD','AED']),revenue:cents,expense:cents,refunds:cents.optional(),visits:count,orders:count})
export const ledger=z.array(metricRow).max(3650).refine(rows=>new Set(rows.map(r=>r.currency)).size<=1&&new Set(rows.map(r=>r.day)).size===rows.length,'Mixed currency or duplicate dates')
export type Metric=z.infer<typeof metricRow>
export const correction=z.object({previous:metricRow,at:z.string().datetime()})
// Money uses integer hundredths. Reject ambiguous thousands separators and repeated dates.
export function metrics(csv:string,prior:Metric[]=[],replace=false){
 if(typeof csv!=='string'||csv.length>75000)throw Error('Use up to 75,000 characters')
 const rows=csv.trim().split(/\r?\n/),map=new Map(prior.map(x=>[x.day,x])),seen=new Set<string>()
 const extended=rows[0]?.trim()==='day,currency,revenue,expense,visits,orders,refunds'
 if(extended||rows[0]?.trim()==='day,currency,revenue,expense,visits,orders')rows.shift()
 if(!rows.length||rows.length>366)throw Error('Enter 1 to 366 daily rows')
 let unit:string|undefined=prior[0]?.currency
 const money=(value:string)=>{
  if(!/^\d{1,9}(\.\d{1,2})?$/.test(value))throw Error('Use positive amounts with up to two decimal places or zero')
  return Math.round(Number(value)*100)
 }
 for(const row of rows){
  const cells=row.split(',').map(x=>x.trim())
  const [day,currency,revenue,expense,v,o]=cells
  if(cells.length!==(extended?7:6)||!(/^\d{4}-\d\d-\d\d$/.test(day))||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day>today())throw Error('Check the date and columns against the header')
  if(!/^(INR|USD|GBP|CAD|AUD|EUR|SGD|AED)$/.test(currency)||unit&&currency!==unit)throw Error('Use one supported currency per business')
  unit=currency
  if(seen.has(day)||map.has(day)&&!replace)throw Error('Repeated date. Confirm replacement to correct an existing day')
  if(![v,o].every(x=>/^\d{1,10}$/.test(x)))throw Error('Use whole numbers for visits and orders')
  map.set(day,{day,currency:currency as Metric['currency'],revenue:money(revenue),expense:money(expense),...(extended?{refunds:money(cells[6])}:{}),visits:+v,orders:+o})
  seen.add(day)
 }
 if(map.size>3650)throw Error('Daily ledger is full. Archive older data before importing.')
 return [...map.values()].sort((a,b)=>b.day.localeCompare(a.day))
}
export function pulse(c:Business,day=today()){
 const rows=studio(c).metrics||[]
 const period=(offset:number)=>{
  const set=rows.filter(x=>{const age=(Date.parse(day)-Date.parse(x.day))/86400000;return age>=offset&&age<offset+7})
  const sum=(k:'visits'|'orders'|'expense'|'revenue')=>set.reduce((a,r)=>a+r[k],0)
  const visits=sum('visits'),orders=sum('orders'),income=sum('revenue'),cost=sum('expense')
  const refunds=set.reduce((n,x)=>n+(x.refunds??0),0)
  return {days:set.length,visits,orders,income,cost,refunds,net:income-cost-refunds,rate:visits?(100*orders/visits).toFixed(2)+'%':'—'}
 }
 const now=period(0),old=period(7),change=now.days===7&&old.days===7?now.net-old.net:null
 const open=c.tasks.filter(active),late=open.filter(t=>t.due&&t.due<day).length,blocked=open.filter(t=>t.status==='Blocked').length
 const money=(n:number)=>rows[0]?.currency+' '+(n/100).toFixed(2)
 const issue=blocked?'Resolve '+blocked+' blocked tasks and identify missing inputs':
  late?'Review '+late+' overdue commitments and agree on the next deliverable':
  now.days<7?'Complete the last seven days of metrics before drawing a trend':
  now.net<0?'Review the largest expenses and propose a break-even experiment':
  change!==null&&change<0?'Investigate the seven-day decline in net income':
  now.visits&&!now.orders?'Check conversion tracking and investigate the purchase funnel':
  'Propose one measurable improvement for '+(c.measure||c.goal||c.name||'this business').slice(0,200)
 const summary='As of '+day+' · '+blocked+' blocked · '+late+' overdue · '+now.days+'/7 days reported'+(now.days?' · Revenue '+money(now.income)+(now.refunds?' · Refunds '+money(now.refunds):'')+' · Expenses '+money(now.cost)+' · Net '+money(now.net)+' · Visits '+now.visits+' · Orders '+now.orders+' · Orders per visit '+now.rate:'')+(change===null?'':' · Net change vs prior week '+money(change))
 return {now,old,change,blocked,late,summary,issue}
}
const terms=(s:string)=>Array.from(new Set(s.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)||[]))
// Retrieval never crosses a role. Rebuild on demand so expired entries disappear immediately.
export function related(entries:Entry[],query:string){
 const docs=activeEntries(entries).map(item=>({item,tokens:terms(item.source+' '+item.body)}))
 const q=terms(query)
 const counts=new Map<string,number>()
 for(const d of docs)for(const t of d.tokens)counts.set(t,(counts.get(t)||0)+1)
 const weight=(t:string)=>1+Math.log((docs.length+1)/(1+(counts.get(t)||0)))
 const norm=(tokens:string[])=>Math.sqrt(tokens.reduce((sum,t)=>sum+weight(t)**2,0))||1
 return docs.map(d=>{
  const overlap=d.tokens.filter(t=>q.includes(t))
  return {...d,overlap,score:overlap.reduce((s,t)=>s+weight(t)**2,0)/(norm(q)*norm(d.tokens))}
 }).filter(row=>!q.length||row.score>0).sort((a,b)=>b.score-a.score)
}

// A draft only. A zero-traffic baseline cannot justify a conversion target.
export function weeklyExperiment(c:Business,day=today()){
 const {now,old}=pulse(c,day)
 if(c.stage==='Paused'||studio(c).paused||now.days!==7||old.days!==7||!now.visits||!old.visits)return null
 if(reconciliation(studio(c).metrics,studio(c).book,day).hold)return null
 const start=Date.parse(day)+86400000
 const date=(offset:number)=>new Date(start+offset*86400000).toISOString().slice(0,10)
 const owner=studio(c).profiles.find(p=>!p.parent)?.name||'Founder'
 return {owner,baseline:now.rate,start:date(0),end:date(6),expected:'Increase orders per visit by 0.5 percentage points',
  proposal:'Test a shorter checkout on one consented cohort. Keep the existing flow as a control.',
  stop:'Stop for missing tracking, a duplicate order or lower net income per visit than the control.'}
}

// Company-wide trends alone cannot measure a controlled trial. Keep both cohort counts.
const arm=z.object({visits:count.positive(),orders:count,net:z.number().int().min(-99999999999).max(99999999999)}).strict()
export const outcome=z.object({control:arm,variant:arm,reference:z.string().trim().min(3).max(200),incident:z.boolean()}).strict()
export const signal=z.object({
 receipt:z.string().regex(/^[a-f0-9]{64}$/),prior:z.string().max(100),source:z.string().max(100),
 site:z.string().max(580),at:z.string().datetime(),region:z.string().max(3),
 previous:z.string().max(400),passage:z.string().max(400),proposal:z.string().max(280),
 unknown:z.string().max(280),expires:z.number().int()
})
export type Signal=z.infer<typeof signal>
export function marketSignals(c:Business,at=Date.now()){
 const s=studio(c)
 if(s.paused||s.checkedDisabled||c.stage==='Paused')return []
 const live=(id:string,url:string,text:string)=>c.tasks.some(t=>t.id===id&&t.status==='Done'&&
  t.research?.artifact.rows.some(r=>r.url===url&&r.claim===text&&!r.failure&&r.method!=='Snippet'))
 return (s.missions||[]).flatMap(m=>{
  const entry=m.accepted?.at(-1),v=entry?.opportunity
  if(!v||m.phase==='stopped'||v.receipt!==entry?.receipt||v.expires<=at||Date.parse(v.at)>at||
   !live(v.source,v.site,v.passage)||!live(v.prior,v.site,v.previous)||s.experiments?.some(t=>t.signal?.receipt===v.receipt))return []
  return [v]
 })
}
const option=z.object({
 proposal:z.string().trim().min(5).max(500),effect:z.number().int().min(1).max(10000),
 confidence:z.number().int().min(1).max(100),hours:z.number().int().min(1).max(1000),
 unknown:z.string().trim().min(3).max(240)
}).strict()
export const comparison=z.object({
 options:z.array(option).min(2).max(5).refine(items=>new Set(items.map(x=>x.proposal.toLowerCase())).size===items.length),
 baseline:z.string().max(50),orders:count.max(69999999993),visits:count.max(69999999993),
 after:z.string().max(100),reason:z.string().trim().min(5).max(400)
}).strict()
export type Comparison=z.infer<typeof comparison>
export function ranked(items:Comparison['options']){
 return items.map(x=>({...x,score:x.effect*x.confidence/(100*x.hours)}))
  .sort((a,b)=>b.score-a.score||a.hours-b.hours)
}
export const experimentRecord=z.object({
 comparison:comparison.optional(),
 signal:signal.optional(),
 id:z.string().min(1).max(100),owner:z.string().max(100),start:date,end:date,baseline:z.string().max(50),
 proposal:z.string().min(5).max(500),expected:z.string().max(180),stop:z.string().max(220),
 baselineRows:z.array(metricRow).length(7),result:outcome.optional(),recorded:z.string().datetime().optional()
})
export type Trial=z.infer<typeof experimentRecord>
export function trialStatus(trial:Trial,day=today()){
 const r=trial.result
 if(!r)return day<trial.start?'Planned':day<=trial.end?'In progress':'Measurement due'
 const {variant:v,control:c}=r
 const change=100*(v.orders/v.visits-c.orders/c.visits)
 // Compare exactly, including the boundary of half a percentage point.
 const target=BigInt(200)*(BigInt(v.orders)*BigInt(c.visits)-BigInt(c.orders)*BigInt(v.visits))>=BigInt(v.visits)*BigInt(c.visits)
 const loss=BigInt(v.net)*BigInt(c.visits)<BigInt(c.net)*BigInt(v.visits)
 const verdict=r.incident?'Stopped · tracking or duplicate-order incident':loss?'Stopped · lower net per visit':target?'Observed target met':'Observed target missed'
 return verdict+' · '+change.toFixed(3)+' percentage points vs control'
}

export type Assessment={
 version:1,revision:number,through:string,days:number,matched:number,
 priority:string,owner:string,next:string,incident?:{id:string,opened:string,state:string,severity:string,evidence:string}
}
// Morning reports compare two completed weeks through yesterday. The live dashboard includes today.
export function assessment(c:Business,day:string,prior?:Assessment):Assessment{
 const ago=(age:number)=>new Date(Date.parse(day)-86400000*age).toISOString().slice(0,10)
 const s=studio(c),through=ago(1)
 const {now,old,change}=pulse(c,through)
 const current=reconciliation(s.metrics,s.book,through),previous=reconciliation(s.metrics,s.book,ago(8))
 const matched=current.matched+previous.matched,days=now.days+old.days
 const common={version:1 as const,revision:c.rev,through,days,matched}
 const owner=s.profiles.find(p=>!p.parent)?.name||'Founder'
 const open=prior?.incident&&prior.incident.state!=='Recovered'?prior.incident:undefined
 if(change===null||matched!==14){
  return {...common,priority:current.hold?'Receipt mismatch':days<14?'Missing daily metrics':'Receipt coverage incomplete',
   owner:'Founder',next:'Reconcile missing or changed daily figures. Keep conclusions on hold.',
   incident:open?{...open,state:'Awaiting evidence'}:undefined}
 }
 const unit=s.metrics![0].currency
 const evidence='Prior net '+unit+' '+(old.net/100).toFixed(2)+' · Recent net '+unit+' '+(now.net/100).toFixed(2)
 if(change<0){
  const opened=open?.opened||day
  return {...common,priority:'Net income declined',owner,next:'Review refunds and cost changes. Check seasonality before attributing cause.',
   incident:{id:open?.id||c.id+'-net-'+opened,opened,state:open?'Continuing':'New',severity:now.net<0?'Urgent':'Review',evidence}}
 }
 return {...common,priority:'No weekly net decline',owner,next:'Check the latest experiment against its original target.',
  incident:open?{...open,state:'Recovered',evidence}:undefined}
}

// Local owner evidence for a rollout review. This never grants a capability.
export const rolloutSteps=['Synthetic fixture','Local deliverable','Failure drill','Paused restore'] as const
export type PilotRecord={
 business:string,goal:string,measure:string,limit:number,at:number,fallback:string,
 proofs:{id:string,updated:string}[]
}
export function pilotStatus(c:Business,now=Date.now()){
 const s=studio(c),entry=s.pilot
 if(c.stage==='Paused'||s.paused)return 'Paused'
 if(c.tasks.some(t=>t.priority==='Urgent'&&t.status==='Blocked'))return 'Hold · urgent blocker'
 if(!c.goal.trim()||!c.measure.trim()||!(s.dailyLimit??250))return 'Set an outcome, measure and budget'
 if(!entry)return 'Awaiting four checks'
 if(entry.business!==c.id||entry.goal!==c.goal||entry.measure!==c.measure||entry.limit!==(s.dailyLimit??250))return 'Recheck changed scope'
 if(!Number.isFinite(entry.at)||entry.at>now||now-entry.at>=30*86400000)return 'Renew monthly review'
 if(entry.proofs.length!==4||new Set(entry.proofs.map(x=>x.id)).size!==4)return 'Choose four distinct checks'
 const results=entry.proofs.map(x=>c.tasks.find(t=>t.id===x.id&&t.updated===x.updated&&t.status==='Done'&&!t.diagnostic&&!t.internalCycle&&t.evidence.trim()&&Date.parse(t.updated)<=now&&now-Date.parse(t.updated)<30*86400000))
 if(results.some(t=>!t)||new Set(results.map(t=>t?.evidence.trim())).size!==4)return 'Check stale, repeated or missing evidence'
 return 'Ready for founder review'
}

// Use closed IST days only. The archived plan contains counts and proposals, never private prompts or task bodies.
export function operatingPlan(c:Business,day=today()){
 const s=studio(c),review=assessment(c,day),p=pulse(c,review.through)
 const week=new Date(Date.parse(day)-((new Date(day).getUTCDay()+6)%7)*86400000).toISOString().slice(0,10)
 const draft=weeklyExperiment(c,review.through)
 const gap=review.matched!==14||review.days!==14
 const trouble=p.blocked>0||p.late>0
 const decline=!gap&&p.change!==null&&p.change<0
 const traffic=!gap&&p.now.visits<p.old.visits
 const owner=(role:string)=>s.profiles.some(a=>a.name===role)?role:'Founder'
 const due=new Date(Date.parse(day)+6*86400000).toISOString().slice(0,10)
 const engineering=trouble?'Triage the oldest blocked or overdue assignment. Reproduce the failure on a disposable fixture and propose a regression test.':
  gap?'Trace one missing daily total from the import to the ledger. Add a synthetic test for missing, duplicate and corrected rows.':
  decline?'Reconcile the largest change in expenses or refunds. Compare conversion events to completed orders using synthetic fixtures.':
  traffic?'Check acquisition tracking and crawlability on the most affected landing page. Reproduce with synthetic referrers.':
  'Trace consent, conversion and duplicate event handling. Specify a regression test against a known order count.'
 const growth=gap?'List missing dates and owners. Design a baseline collection plan before proposing a campaign.':
  decline?'Design a low-cost retention experiment. Compare net per visitor against a control. Stop if net per visitor drops.':
  traffic?'Propose one organic search campaign for the largest traffic gap. Track qualified visits and net per visitor. Stop on lower conversion.':
  draft?[draft.proposal,draft.expected,draft.stop].join(' '):'Verify the audience and traffic baseline. Define one measurable acquisition hypothesis and a stop condition.'
 const context=[review.priority,p.summary,review.next,'For internal review only. Include evidence, gaps and a rollback or stop condition. No external changes, outreach or spend.'].join('\n')
 const actions=[
  {title:'Engineering review · '+week,assignee:owner('Engineer'),details:engineering+'\n'+context,due},
  {title:'Growth review · '+week,assignee:owner('Product & Growth'),details:growth+'\n'+context,due}
 ]
 const previous=s.planning?.previous||[]
 const open=c.tasks.filter(t=>previous.includes(t.id)&&active(t)).length
 return {week,actions,open,ready:!open&&!s.paused&&c.stage!=='Paused'&&!actions.some(a=>c.tasks.some(t=>t.title===a.title))}
}
export function planningDue(c:Business){
 const plan=studio(c).planning,at=Date.now()
 return !!plan&&!plan.held&&at>=plan.next&&at<plan.until&&operatingPlan(c).ready
}
