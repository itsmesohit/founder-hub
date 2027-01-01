// A separate operator test. No access to business profiles or APIClaw.
// Without a matching manual grant this CLI only prints the public test plan.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {canonical} from '../worker/public-page.mjs'
export const questions={
 discovery:['daily browser word games','word puzzles with guest mode','word search puzzle maker','crossword daily playlist games','multiplayer word grids'],
 help:['Wordshake subscription benefits','Arkadium subscription help','Puzzmo membership games','Waffle puzzle support membership','online word game save statistics help'],
 docs:['Playwright route fulfill API','Node SQLite DatabaseSync','Git worktree add documentation','SearXNG search API format','Electron safeStorage reference'],
 region:['US daily crossword puzzles','UK English spelling browser games','Canadian word games online','Australian newspaper word games','India English word quiz online']
}
const providers=['brave','searxng','tavily','serper']
export function preview(provider,price){
 if(!providers.includes(provider)||typeof price!=='number'||!Number.isFinite(price)||price<0)throw Error('Supply a known provider and confirmed per-query ceiling in USD, including zero for confirmed free usage.')
 const scope={provider,queries:Object.entries(questions).flatMap(([category,items])=>items.map(query=>({category,query}))),maxCalls:20,top:5,unitCeilingUSD:price,capUSD:20*price,retain:'Public result URLs for review only',searx:'http://127.0.0.1:8080/search'}
 return {...scope,grant:createHash('sha256').update(JSON.stringify(scope)).digest('hex')}
}
export async function benchmark(provider,price,grant,{request=fetch,key=k=>process.env[k],time=Date.now,wait=ms=>new Promise(r=>setTimeout(r,ms)),commit=()=>{}}={}){
 const p=preview(provider,price)
 if(p.grant!==grant)throw Error('Review the exact 20-question preview and issue a grant')
 const token=provider==='searxng'?'':key(({brave:'FH_KEY_SEARCH',tavily:'FH_KEY_TAVILY',serper:'FH_KEY_SERPER'})[provider])
 if(provider!=='searxng'&&!token)throw Error('Missing dedicated search credential')
 const out={provider,grant,started:new Date(time()).toISOString(),rows:[]}
 for(const [i,item] of p.queries.entries()){
  if(i)await wait(1100)
  const start=time()
  const {query:q}=item
  const opts={method:'GET',redirect:'error',credentials:'omit',headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000)}
  let url
  if(provider==='brave'){
   url='https://api.search.brave.com/res/v1/web/search?'+new URLSearchParams({q,count:'5'})
   opts.headers['X-Subscription-Token']=token
  }else if(provider==='searxng'){
   url=p.searx+'?'+new URLSearchParams({q,format:'json'})
  }else{
   const tav=provider==='tavily'
   url=tav?'https://api.tavily.com/search':'https://google.serper.dev/search'
   opts.method='POST'
   opts.headers['Content-Type']='application/json'
   if(tav)opts.headers.Authorization='Bearer '+token
   else opts.headers['X-API-KEY']=token
   opts.body=JSON.stringify(tav?{query:q,search_depth:'basic',max_results:5,include_answer:false,include_raw_content:false}:{q,num:5})
  }
  const row={...item,urls:[],ms:0,failed:false,supportedBy:null,unsupported:null,interventions:null,costUSD:null}
  try{
   const res=await request(url,opts)
   if(!res.ok)throw Error()
   const obj=await res.json()
   const items=provider==='brave'?obj.web?.results:provider==='serper'?obj.organic:obj.results
   if(!Array.isArray(items))throw Error()
   row.urls=Array.from(new Set(items.slice(0,5).map(r=>canonical(provider==='serper'?r.link:r.url)).filter(url=>url&&(!token||!url.includes(token)))))
  }catch{row.failed=true}
  row.ms=time()-start
  out.rows.push(row)
  await commit(out)
  if(row.failed)break
 }
 return out
}
export function grade(report,price){
 const p=preview(report.provider,price)
 if(p.grant!==report.grant||report.rows.length!==20)throw Error('Incomplete benchmark')
 const result={supported:0,unsupported:0,interventions:0,ms:0,usd:0,failures:0}
 for(const [i,r] of report.rows.entries()){
  if(r.query!==p.queries[i].query||r.category!==p.queries[i].category||r.urls.length>5||r.urls.some(url=>canonical(url)!==url))throw Error('Query or evidence mismatch')
  if(r.supportedBy!==false&&(!r.urls.includes(r.supportedBy)||!r.review?.trim()))throw Error('Confirm a directly supporting top-five URL and record the reason, or use false')
  if(![r.interventions,r.unsupported,r.ms].every(n=>Number.isSafeInteger(n)&&n>=0)||!Number.isFinite(r.costUSD)||r.costUSD<0||r.costUSD>price)throw Error('Missing reviewer scores or cost exceeds the ceiling')
  if(r.supportedBy)result.supported++
  result.unsupported+=r.unsupported
  result.interventions+=r.interventions
  result.ms+=r.ms
  result.usd+=r.costUSD
  result.failures+=Number(r.failed)
 }
 return {...result,hitRate:result.supported/20,usdPerSupported:result.supported?result.usd/result.supported:null}
}
export function compare(base,candidate){
 if(base.provider!=='brave'||candidate.provider!=='searxng'||!(Math.abs(Date.parse(base.started)-Date.parse(candidate.started))<86400000))throw Error('Compare the same routes within one day')
 const a=grade(base,base.price),b=grade(candidate,candidate.price)
 return {baseline:a,candidate:b,reviewCandidate:!!a.supported&&!!b.supported&&b.supported>=a.supported-1&&!b.unsupported&&!b.failures&&!b.interventions,activeRoute:'brave'}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [name,price,grant,output]=process.argv.slice(2)
 const load=f=>JSON.parse(readFileSync(f,'utf8'))
 if(name==='compare')console.log(compare(load(price),load(grant)))
 else if(!grant)console.log(JSON.stringify(preview(name,Number(price)),null,2))
 else{
  if(!output||!/^bench-[a-zA-Z0-9-]+\.json$/.test(output))throw Error('Use a fresh bench-NAME.json filename')
  const p=preview(name,Number(price))
  if(p.grant!==grant)throw Error('Preview mismatch')
  writeFileSync(output,'{}',{flag:'wx',mode:0o600})
  await benchmark(name,Number(price),grant,{commit:out=>writeFileSync(output,JSON.stringify({...out,price:Number(price)},null,2),{flush:true})})
 }
}
