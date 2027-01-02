import {z} from 'zod'
const url=z.string().max(580).refine(raw=>{
 try{
  const u=new URL(raw)
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&u.hostname.includes('.')&&!/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)&&u.href===raw
 }catch{return false}
})
const origin=z.string().max(255).refine(v=>url.safeParse(v+'/').success&&new URL(v).origin===v)
const statements=z.array(z.string().trim().min(1).max(300).regex(/^[^\x00-\x1f\x7f]+$/)).min(1).max(8)
export const planSchema=z.object({
 kind:z.literal('plan'),providers:z.array(z.enum(['brave','tavily','serper','searxng','reach'])).min(1).max(5).optional(),engine:z.literal('openhuman').optional(),queries:statements,origins:z.array(origin).min(1).max(24),
 target:z.number().int().min(1).max(20),region:z.string().regex(/^(ALL|[A-Z]{2})$/),
 limit:z.number().int().min(1).max(5),cap:z.number().int().min(1).max(24),
 render:z.boolean(),assisted:z.boolean(),modelQueries:z.boolean(),retain:z.literal(true),grant:z.literal(true),resume:z.boolean()
}).strict().refine(p=>!p.providers||!p.engine&&new Set(p.providers).size===p.providers.length,'Select unique providers or OpenHuman').refine(p=>!p.assisted||p.modelQueries,'Review and authorize the exact suggested queries first')
 .refine(p=>new Set(p.queries.map(x=>x.toLowerCase())).size===p.queries.length&&new Set(p.origins).size===p.origins.length,'Remove duplicate queries and origins')
const ref=z.number().int().min(1).max(40)
const query=z.number().int().min(0).max(7)
const signals=z.object({
 canonical:z.enum(['Missing','Invalid','Self','Different']),robots:z.enum(['Noindex','No noindex observed']),
 sitemap:z.enum(['Not declared','Same origin','Check URL']),headings:z.number().int().min(0).max(1000),
 title:z.boolean(),refresh:z.boolean()
}).strict()
const row=z.object({seo:signals.optional(),id:ref,provider:z.enum(['brave','tavily','serper','searxng','reach']).optional(),url,target:z.string().max(255),query,at:z.string().datetime(),method:z.enum(['HTTPS','Blood Browser','Chromium','Rendered offline','Snippet']),failure:z.enum(['','policy','timeout','page','redirect','limit','dynamic','budget','pending']),claim:z.string().max(400)}).strict()
export const artifactSchema=z.object({rows:z.array(row).max(40),done:z.array(query).max(8),reads:z.number().int().min(0).max(24),failure:z.enum(['','policy','provider','model','budget','no-results','partial','timeout']),draftSites:z.number().int().min(1).max(20).optional(),draft:z.string().max(48000)}).strict()
export type Plan=z.infer<typeof planSchema>
export type Artifact=z.infer<typeof artifactSchema>
export type ResearchState={plan:Plan,artifact:Artifact,agent:string,run:string}
export const canContinue=(p:Plan,old:ResearchState,agent:string)=>old.agent===agent&&JSON.stringify(old.plan.providers)===JSON.stringify(p.providers)&&p.engine===old.plan.engine&&p.region===old.plan.region&&p.limit===old.plan.limit&&p.target===old.plan.target&&old.plan.queries.every((q,i)=>q===p.queries[i])&&old.plan.origins.every(o=>p.origins.includes(o))
export function checkArtifact(input:unknown,plan:Plan,old?:Artifact){
 const v=artifactSchema.parse(input)
 const valid=v.rows.every((x,i)=>{
  const u=new URL(x.url)
  if(x.seo&&(x.failure||!['Chromium','Rendered offline'].includes(x.method)))return false
  return (!x.provider||plan.providers?.includes(x.provider))&&x.id===i+1&&v.done.includes(x.query)&&x.target===u.hostname.replace(/^www\./,'')&&
    (x.failure?!x.claim:x.method!=='Snippet'&&!!x.claim.trim()&&plan.origins.includes(u.origin)&&(x.method!=='Rendered offline'||plan.render))
 })
 if((v.draft?v.draftSites!==v.rows.filter(x=>x.claim).length:v.draftSites!==undefined)||!valid||v.rows.length>v.done.length*plan.limit||v.done.some(i=>i>=plan.queries.length)||new Set(v.done).size!==v.done.length||new Set(v.rows.map(r=>r.url)).size!==v.rows.length||
 new Set(v.rows.filter(r=>r.claim).map(r=>r.target)).size!==v.rows.filter(r=>r.claim).length||
 v.reads>plan.cap||old&&(!old.done.every(n=>v.done.includes(n))||!old.rows.every((r,i)=>r.url===v.rows[i]?.url&&(!r.claim||JSON.stringify(v.rows[i])===JSON.stringify(r)))))throw Error('Research scope mismatch')
 return v
}

// Compare only inspected text. Matching numeric templates are review hints,
// never a decision that either source is right.
export function sourceReview(rows:Artifact['rows'],previous:Artifact['rows']=[]){
 const pages=rows.filter(r=>r.method!=='Snippet'&&!r.failure&&r.claim.trim())
 const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()
 const template=(s:string)=>s.replace(/\b\d+(?:[.,]\d+)?\b/g,'#')
 return pages.map(row=>{
  const text=normalize(row.claim),pattern=template(text)
  const same=pages.filter(other=>other.id!==row.id&&normalize(other.claim)===text)
  const conflicts=pages.filter(other=>pattern.includes('#')&&normalize(other.claim)!==text&&template(normalize(other.claim))===pattern)
  const prior=previous.find(x=>x.url===row.url&&x.claim&&!x.failure&&x.method!=='Snippet')
  return {row,duplicates:same.map(r=>r.id),possibleConflicts:conflicts.map(r=>r.id),
   change:!prior?'New source':normalize(prior.claim)===text?'Unchanged':'Changed passage',prior:prior?.claim}
 })
}

// The only factual part of a checked finding is the exact passage.
// A model may classify why to investigate it, never append a factual assertion.
export const reviewTopics=['Acquisition','Engagement','Retention','Monetization','Accessibility','Usability','Discovery','Needs more evidence'] as const
const note=z.string().trim().min(8).max(280)
const briefSchema=z.object({
 findings:z.array(z.object({id:ref,quote:z.string().min(1).max(400),interpretation:note}).strict()).min(1).max(20),
 proposal:z.object({ids:z.array(ref).min(1).max(20),test:note,metric:note,stop:note}).strict(),
 unknowns:z.array(note).min(1).max(6)
}).strict()
export function supportedBrief(raw:string,rows:Artifact['rows'],historical=false){
 try{
  const brief=briefSchema.parse(JSON.parse(raw))
  if(!historical&&brief.findings.some(f=>!reviewTopics.some(topic=>topic===f.interpretation)))return null
  const inspected=rows.filter(r=>r.claim&&!r.failure&&r.method!=='Snippet')
  if(brief.findings.length!==inspected.length||inspected.some((r,i)=>{
   const f=brief.findings[i]
   return r.id!==f.id||f.quote.trim()!==f.quote||f.quote.length<Math.min(24,r.claim.trim().length)||!r.claim.includes(f.quote)
  }))return null
  const ids=brief.proposal.ids
  if(new Set(ids).size!==ids.length||!ids.every(id=>inspected.some(r=>r.id===id)))return null
  return brief
 }catch{return null}
}

export function intentGroups(plan:Plan,rows:Artifact['rows']){
 const groups=new Map<string,{region:string,intent:string,queries:string[],ids:number[]}>()
 for(const [i,query] of plan.queries.entries()){
  const intent=/\b(buy|order|price|pricing|subscribe|download)\b/i.test(query)?'Transaction':
   /\b(vs|versus|best|compare|alternative|review)\b/i.test(query)?'Comparison':
   /\b(what|why|learn|how|guide|tutorial|rules)\b/i.test(query)?'Information':'Unclassified'
  const group=groups.get(intent)||{region:plan.region,intent,queries:[],ids:[]}
  group.queries.push(query)
  group.ids.push(...rows.filter(r=>r.query===i&&!!r.claim&&!r.failure&&r.method!=='Snippet').map(r=>r.id))
  groups.set(intent,group)
 }
 return [...groups.values()]
}

// Only show exact source sentences as leads. Category tags are search aids,
// not claims that a feature is available, effective or missing.
export function comparisonSheet(plan:Plan,rows:Artifact['rows']){
 const checked=sourceReview(rows)
 const sites=checked.map(({row,duplicates,possibleConflicts})=>{
  const sentences=row.claim.match(/[^.!?。！？]+[.!?。！？]*/gu)?.map(x=>x.trim()).filter(Boolean)||[]
  const select=(rx:RegExp)=>sentences.find(line=>rx.test(line))||''
  return {row,duplicates,possibleConflicts,
   play:select(/\b(puzzles?|games?|crosswords?|play|quizzes|quiz|daily|multiplayer|wordle)\b/i),
   price:select(/\b(pricing|prices?|free|paid|subscriptions?|subscribe|premium|ads?|membership)\b|[$₹€£]/i),
   experience:select(/\b(sign[- ]?in|log[- ]?in|guest|accessibility|offline|mobile|streaks?|leaderboards?|scores?|hints?|share|save)\b/i)}
 })
 const count=new Set(sites.map(s=>s.row.target)).size
 return {sites,count,missing:Math.max(0,plan.target-count),groups:intentGroups(plan,rows)}
}

// A check matches stored passages only. It cannot make a network request or
// certify the truth of a publisher's statement.
export function tracePassages(plan:Plan,rows:Artifact['rows'],draft:string){
 const valid=rows.filter(r=>r.method!=='Snippet'&&!r.failure&&r.claim.trim()&&plan.origins.includes(new URL(r.url).origin))
 const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()
 const numbers=(s:string)=>s.replace(/\d+(?:[,.]\d+)*/g,'#')
 const lines=draft.slice(0,48000).split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
 const checks=lines.slice(0,80).map(line=>{
  const cites=Array.from(new Set(Array.from(line.matchAll(/\[(\d{1,3})\]/g),m=>Number(m[1]))))
  const phrase=norm(line.replace(/\[\d{1,3}\]/g,'').replace(/^[-*•]\s*/,'').replace(/^[“"]|[”"]\s*$/g,''))
  const exact=valid.filter(r=>phrase.length>=16&&norm(r.claim).includes(phrase)).map(r=>r.id)
  const pattern=numbers(phrase)
  const conflicts=valid.filter(r=>phrase.length>=16&&/\d/.test(phrase)&&!exact.includes(r.id)&&numbers(norm(r.claim)).includes(pattern)).map(r=>r.id)
  const missing=cites.filter(id=>!exact.includes(id))
  return {line,cites,exact,conflicts,missing,status:conflicts.length?'Check figures':missing.length?'Citation mismatch':!exact.length?'No matching excerpt':!cites.length?'Add a citation':'Text matched'}
 })
 const gaps=plan.queries.filter((_,i)=>!valid.some(r=>r.query===i))
 const issues=valid.flatMap(r=>{
  const seo=r.seo
  if(!seo)return []
  const fixes=[!seo.title&&'Add a page title',!seo.headings&&'Review missing headings',seo.canonical!=='Self'&&'Check canonical URL',seo.robots==='Noindex'&&'Confirm indexing intent',seo.refresh&&'Review refresh redirect',seo.sitemap==='Check URL'&&'Inspect sitemap location'].filter(Boolean)
  return fixes.length?[{id:r.id,target:r.target,fixes}]:[]
 })
 return {checks,gaps,issues,omitted:Math.max(0,lines.length-checks.length),matched:checks.filter(x=>x.status==='Text matched').length}
}
