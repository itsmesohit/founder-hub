import {brave} from './research.mjs'
const keys={brave:'FH_KEY_SEARCH',serper:'FH_KEY_SERPER',tavily:'FH_KEY_TAVILY',reach:'FH_KEY_REACH'}
export async function discover(plan,query,n,region,verify,request=fetch){
 const want=plan.providers
 if(!want?.length||want.length>5||new Set(want).size!==want.length||!want.every(p=>p==='searxng'||Object.hasOwn(keys,p)))throw Error('Invalid providers')
 const preferred=/seo|keyword|rank|site:/i.test(query)?'serper':/study|research|report|market|statistics/i.test(query)?'tavily':'brave'
 const order=[...new Set(['searxng',preferred,...want])].filter(k=>want.includes(k))
 const pages=new Map()
 let ok=0
 for(const name of order){
  if(pages.size>=n)break
  await verify()
  let rows
  try{
   const key=process.env[keys[name]]
   if(name!=='searxng'&&!key)continue
   if(name==='brave')rows=await brave(query,n,region,request)
   else{
    const local=name==='searxng',reach=name==='reach'
    const url=local?'http://127.0.0.1:8080/search?'+new URLSearchParams({q:query,format:'json',safesearch:'1'}):
     reach?'http://127.0.0.1:8866/search':name==='serper'?'https://google.serper.dev/search':'https://api.tavily.com/search'
    const data=name==='serper'?{q:query,num:n,...region==='ALL'?{}:{gl:region.toLowerCase()}}:reach?{query,limit:n}:{query,max_results:n,search_depth:'basic',include_answer:false}
    const headers={'Content-Type':'application/json',...(name==='serper'?{'X-API-KEY':key}:{Authorization:'Bearer '+key})}
    const res=await request(url,{redirect:'error',signal:AbortSignal.timeout(18000),...local?{}:{method:'POST',headers,body:JSON.stringify(data)}})
    if(!res.ok)continue
    const result=await res.json()
    rows=name==='serper'?result.organic:result.results
   }
   if(!Array.isArray(rows))continue
   ok++
   for(const r of rows.slice(0,n)){
    const url=r?.link||r?.url
    if(typeof url==='string'&&url.startsWith('https://')&&!pages.has(url))pages.set(url,{url,provider:name})
   }
  }catch{/* Only a specific provider selected for this plan may receive the next attempt. */}
 }
 if(!ok)throw Error('No approved search provider responded')
 return [...pages.values()].sort((a,b)=>Number(plan.origins.includes(origin(b.url)))-Number(plan.origins.includes(origin(a.url)))).slice(0,n)
}
function origin(s){try{return new URL(s).origin}catch{return ''}}
export function quality(v,p){
 const pages=v.rows.filter(r=>r.claim),terms=new Map(),sentences=new Map()
 for(const r of pages){
  for(const term of new Set(r.claim.toLowerCase().match(/[\p{L}]{5,}/gu)||[]))terms.set(term,(terms.get(term)||0)+1)
  for(const part of r.claim.toLowerCase().split(/[.!?\n]/)){
   const s=part.replace(/\s+/g,' ').trim()
   if(s.length<35)continue
   const ids=sentences.get(s)||new Set()
   ids.add(r.target);sentences.set(s,ids)
  }
 }
 const facts=[...sentences].filter(([,ids])=>ids.size>1)
 const score=Math.floor(60*Math.min(1,pages.length/p.target)+20*pages.length/Math.max(1,v.rows.length)+20*Number(facts.length>0))
 const label=[...terms].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([t,n])=>t+' ('+n+')').join(', ')
 return 'Evidence coverage '+score+'/100 · '+facts.length+' repeated passages across hosts. Repetition does not establish truth. Top terms by page count: '+(label||'none')+'. '+facts.slice(0,3).map(([s,h])=>s.slice(0,140)+' ['+[...h].join(', ')+']').join('\n')
}

