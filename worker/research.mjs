// No search query is generated from a model prompt or repository contents.
import {searchOpenHuman} from './openhuman.mjs'
import {canonical,readApproved} from './public-page.mjs'
export class ResearchError extends Error {}
function requireThat(ok,message){if(!ok)throw new ResearchError(message)}
const clean=(s,n)=>String(s||'').replace(/[\x00-\x1f\x7f\s]+/g,' ').trim().slice(0,n)
export async function research(job,policy,{verify,read,request=fetch,blood}){
 const {query,limit}=job.params
 const role=policy.agents.find(a=>a.name===job.agent)
 requireThat(job.business===policy.business&&role?.tools.includes('research')&&['research','code'].includes(job.action),'Search is not enabled for this role.')
 requireThat(typeof query==='string'&&query.trim()&&query.length<=300&&Number.isInteger(limit)&&limit>=1&&limit<=5,'Use an explicit search query and 1–5 results.')
 await verify()
 const results=job.params.engine==='openhuman'?await searchOpenHuman(job,policy,verify,query,limit):await brave(query,limit,'ALL',request)
 const items=[],seen=new Set()
 for(const result of results){
  const href=canonical(result.url),u=href?new URL(href):null
  if(!u||seen.has(u.href))continue
  seen.add(u.href)
  items.push({title:clean(result.title,150),url:u.href,snippet:clean(result.description,500)})
  if(items.length>=limit)break
 }
 requireThat(items.length,'No HTTPS search results. Refine your query.')
 const pages=items.filter(i=>policy.researchOrigins?.includes(new URL(i.url).origin))
 if(pages.length){
  if(read){
   if(blood&&policy.bloodImage)for(const x of pages){
    await verify()
    try{x.extract=clean(await blood(x.url,policy.bloodImage),3200);if(x.extract)x.engine='Blood Browser'}catch{}
   }
   const remaining=pages.filter(p=>!p.extract)
   if(remaining.length)await read(remaining,verify)
  }
  else for(const page of pages){
   await verify()
   try{
    const hit=await readApproved(page,policy.researchOrigins,{bloodImage:policy.bloodImage},verify)
    page.extract=clean(hit.extract,3200)
    page.engine=hit.engine
   }catch(e){page.failure=e.stage||'page'}
  }
 }
 const count=items.filter(x=>x.extract).length
 const sources=(job.params.engine==='openhuman'?'OpenHuman · SearXNG\n':'')+items.map((x,i)=>'['+(i+1)+'] '+x.title+' · '+(x.extract?'Page read · '+(x.engine||'Chromium'):'Search snippet only')+'\n'+x.url).join('\n')
 return {pages:count,snippets:items.length-count,sources,context:JSON.stringify(items),report:sources+'\n\n'+items.map((x,i)=>'['+(i+1)+'] '+(x.extract||x.snippet).slice(0,1100)).join('\n\n')}
}

export async function brave(query,limit,region='ALL',request=fetch){
 const token=process.env.FH_KEY_SEARCH
 requireThat(token,'Set FH_KEY_SEARCH for Brave Search on this worker.')

 let results
 try{
  const url='https://api.search.brave.com/res/v1/web/search?'+new URLSearchParams({q:query,...(region==='ALL'?{}:{country:region}),count:String(limit),text_decorations:'false'})
  const res=await request(url,{redirect:'error',headers:{accept:'application/json','X-Subscription-Token':token},signal:AbortSignal.timeout(15000)})
  if(res.status===429)throw Object.assign(new ResearchError('Search quota reached.'),{status:429})
  requireThat(res.ok,'Search returned HTTP '+res.status+'. Check the search subscription and quota.')
  results=(await res.json()).web?.results||[]
 }catch(e){if(e instanceof ResearchError)throw e;throw new ResearchError('Search unavailable. Check worker connectivity and provider settings.')}
 return Array.isArray(results)?results:[]
}
